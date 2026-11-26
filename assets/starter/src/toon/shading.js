// CEL TOON 3D — the shading half of the look (from Rot Squad, without its comic extras):
// hard-banded cel shading with a painted shadow colour, a crisp rim light, ink outlines that
// sit outside every shape, and an optional depth-edge pass for inner lines. No textures, no
// palette of its own: use any colours.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Outline colour. A very dark, slightly warm or cool colour reads more "drawn" than pure black. */
export const INK = "#1b1722";

/** Shared look settings: change once, every material follows. */
export const shared = {
  rim: { value: new THREE.Color("#ffffff") },
  rimStrength: { value: 0.22 },
  /** The colour shadows are painted toward (cel animation paints shadows as a cooler colour, not grey). */
  shadowTint: { value: new THREE.Color("#5b6bb5") },
  shadowStrength: { value: 0.55 },
};

let gradient = null;
/** Three hard light bands (shadow / mid / lit). Nearest filtering keeps the steps sharp. */
export function gradientMap() {
  if (gradient) return gradient;
  gradient = new THREE.DataTexture(new Uint8Array([92, 168, 255]), 3, 1, THREE.RedFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

/**
 * Cel material: banded lighting, the shadow band painted toward shared.shadowTint, a hard rim
 * light on silhouettes, optional self-lit parts (vertex attribute aGlow 0..1) and a hit flash
 * (material.userData.flash.value 0..1). Needs vertex colours + aGlow: Kit parts have both,
 * anything else goes through toonReady() or toonify().
 */
export function celMaterial(opts = {}) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap(), ...opts });
  m.userData.flash = { value: 0 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = shared.rim;
    shader.uniforms.uRimStrength = shared.rimStrength;
    shader.uniforms.uShadowTint = shared.shadowTint;
    shader.uniforms.uShadowStrength = shared.shadowStrength;
    shader.uniforms.uFlash = m.userData.flash;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aGlow;\nvarying float vGlow;")
      .replace("#include <color_vertex>", "#include <color_vertex>\nvGlow = aGlow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRim, uShadowTint;\nuniform float uRimStrength, uShadowStrength, uFlash;\nvarying float vGlow;")
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        {
          // how lit this pixel is relative to its own colour (the bands come from the gradient map)
          float ctBase = max(dot(diffuseColor.rgb, vec3(0.3333)), 0.003);
          float ctShade = dot(outgoingLight, vec3(0.3333)) / ctBase;
          // paint the shadow band toward a cool colour, with a hard edge like an ink-and-paint cel
          float ctShadow = 1.0 - smoothstep(0.55, 0.6, ctShade);
          outgoingLight = mix(outgoingLight, outgoingLight * uShadowTint * 1.7, ctShadow * uShadowStrength);
          // hard rim light: a thin bright edge on the silhouette, stepped, not a soft fresnel
          vec3 ctV = normalize(vViewPosition);
          float ctRim = 1.0 - clamp(dot(normal, ctV), 0.0, 1.0);
          outgoingLight += uRim * step(0.66, ctRim) * uRimStrength * (0.35 + ctBase);
          outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.25, clamp(vGlow, 0.0, 1.0));
          outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);
        }
        #include <opaque_fragment>`,
      );
  };
  return m;
}

/** Back-face hull material for Kit-built ink outlines. */
export const inkMaterial = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
export const sharedCel = celMaterial();

// ------------------------------------------------------------------ Kit: low-poly parts + outlines
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

function prep(geo, matrix, color, glow, bone, jitter, withColor, flat = false) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute("uv");
  g.applyMatrix4(matrix);
  if (flat && withColor) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (withColor) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const col = new Float32Array(n * 3);
    _c.set(color);
    for (let i = 0; i < n; i += 3) {
      const j = jitter ? 1 + (Math.random() - 0.5) * jitter : 1; // tiny per-face variation so flat areas don't look plastic
      for (let k = 0; k < 3 && i + k < n; k++) col.set([_c.r * j, _c.g * j, _c.b * j], (i + k) * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aGlow", new THREE.BufferAttribute(new Float32Array(n).fill(glow || 0), 1));
  } else g.deleteAttribute("normal");
  if (bone !== undefined && bone !== null) {
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      si[i * 4] = bone;
      sw[i * 4] = 1;
    }
    g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
  }
  return g;
}

/**
 * Accumulates low-poly parts (vertex colours, optional rig bone, and an outline hull of constant
 * thickness around each part) and merges them: one body + one outline per model.
 * Part options: x y z, rx ry rz, sx sy sz, ink (outline width, 0 = none), glow (0..1), bone,
 * jitter, flat (faceted shading).
 */
export class Kit {
  constructor({ ink = 0.04, jitter = 0.04, bone = null } = {}) {
    Object.assign(this, { ink, jitter, bone, body: [], hull: [] });
  }
  _add(geo, hullGeo, color, o) {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, "YXZ");
    _q.setFromEuler(_e);
    _m.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx || 1, o.sy || 1, o.sz || 1));
    const bone = o.bone !== undefined ? o.bone : this.bone;
    this.body.push(prep(geo, _m, color, o.glow, bone, o.jitter ?? this.jitter, true, o.flat));
    if (hullGeo) this.hull.push(prep(hullGeo, _m, null, 0, bone, 0, false));
    return this;
  }
  inkOf(o) {
    return o.ink !== undefined ? o.ink : o.glow ? 0 : this.ink;
  }
  box(w, h, d, color, o = {}) {
    const t = this.inkOf(o);
    return this._add(new THREE.BoxGeometry(w, h, d), t > 0 && new THREE.BoxGeometry(w + 2 * t, h + 2 * t, d + 2 * t), color, o);
  }
  /** Box sitting on y (its bottom), centred on x/z. */
  block(x, y, z, w, h, d, color, o = {}) {
    return this.box(w, h, d, color, { ...o, x, y: y + h / 2, z });
  }
  cyl(rTop, rBot, h, color, o = {}) {
    const t = this.inkOf(o), n = o.sides || 8;
    return this._add(new THREE.CylinderGeometry(rTop, rBot, h, n, 1, false, o.theta || 0), t > 0 && new THREE.CylinderGeometry(rTop + (rTop > 0 ? t : 0), rBot + t, h + 2 * t, n, 1, false, o.theta || 0), color, o);
  }
  cone(r, h, color, o = {}) {
    return this.cyl(0, r, h, color, o);
  }
  ball(r, color, o = {}) {
    const t = this.inkOf(o), d = o.detail ?? 1;
    return this._add(new THREE.IcosahedronGeometry(r, d), t > 0 && new THREE.IcosahedronGeometry(r + t, d), color, o);
  }
  torus(r, tube, color, o = {}) {
    const t = this.inkOf(o), arc = o.arc || Math.PI * 2;
    return this._add(new THREE.TorusGeometry(r, tube, o.rs || 6, o.ts || 12, arc), t > 0 && new THREE.TorusGeometry(r, tube + t, o.rs || 6, o.ts || 12, arc), color, o);
  }
  build() {
    const body = this.body.length ? mergeGeometries(this.body) : null;
    const hull = this.hull.length ? mergeGeometries(this.hull) : null;
    for (const g of [...this.body, ...this.hull]) g.dispose();
    this.body = [];
    this.hull = [];
    body?.computeBoundingSphere();
    hull?.computeBoundingSphere();
    return { body, hull };
  }
  /** Static model (body + outline) as a Group. */
  mesh({ material = sharedCel, shadows = true } = {}) {
    const { body, hull } = this.build();
    const group = new THREE.Group();
    if (body) {
      const m = new THREE.Mesh(body, material);
      m.castShadow = shadows;
      m.receiveShadow = true;
      group.add(m);
    }
    if (hull) group.add(new THREE.Mesh(hull, inkMaterial));
    return group;
  }
}

/** Adds the vertex attributes celMaterial needs to any geometry. */
export function toonReady(geo, color = "#ffffff", glow = 0) {
  const n = geo.attributes.position.count;
  if (!geo.attributes.color) {
    _c.set(color);
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([_c.r, _c.g, _c.b], i * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  }
  if (!geo.attributes.aGlow) geo.setAttribute("aGlow", new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
  return geo;
}

// ------------------------------------------------------------------ imported models (GLTF etc.)
/** Outline shell for any mesh (skinned or not): back faces pushed out along the normals. */
export function inkShellMaterial(thickness = 0.03, color = INK) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.userData.ink = { value: thickness };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uInk = m.userData.ink;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uInk;").replace(
      "#include <project_vertex>",
      `#ifdef USE_SKINNING
        transformed += normalize(objectNormal) * uInk;
      #else
        transformed += normalize(normal) * uInk;
      #endif
      #include <project_vertex>`,
    );
  };
  return m;
}
/**
 * Gives an imported model the look: cel material on every mesh (keeping its colour and texture)
 * plus an outline shell that follows the same skeleton. ink ≈ 2% of the model's height.
 */
export function toonify(root, { ink = 0.03 } = {}) {
  const meshes = [];
  root.traverse((o) => o.isMesh && !o.userData.inkShell && meshes.push(o));
  for (const mesh of meshes) {
    const old = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    toonReady(mesh.geometry);
    const m = celMaterial({ color: old?.color?.clone?.() ?? new THREE.Color("#ffffff"), map: old?.map ?? null });
    if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
    mesh.material = m;
    mesh.castShadow = mesh.receiveShadow = true;
    if (ink > 0) {
      const shell = inkShellMaterial(ink);
      const hull = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, shell) : new THREE.Mesh(mesh.geometry, shell);
      if (mesh.isSkinnedMesh) hull.bind(mesh.skeleton, mesh.bindMatrix);
      hull.userData.inkShell = true;
      hull.frustumCulled = false;
      mesh.add(hull);
    }
  }
  return root;
}

// ------------------------------------------------------------------ sky and light
/** A plain three-stop gradient sky with a soft sun disc. Colours come from the light preset. */
export function makeSky() {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uBottom: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0.5, 0.5, -0.7).normalize() },
    uSun: { value: new THREE.Color("#fff6dc") },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `uniform vec3 uTop, uHorizon, uBottom, uSunDir, uSun; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = d.y > 0.0 ? mix(uHorizon, uTop, smoothstep(0.0, 0.6, d.y)) : mix(uHorizon, uBottom, smoothstep(0.0, -0.3, d.y));
        float s = dot(d, uSunDir);
        col = mix(col, uSun, smoothstep(0.9965, 0.998, s)); // crisp disc, cel-style
        gl_FragColor = linearToOutputTexel(vec4(col, 1.0));
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.uniforms = uniforms;
  return mesh;
}

/**
 * Light moods. The look relies on a strong hemisphere light (most of the fill, tinted sky/ground)
 * plus one shadow-casting sun, fog in the horizon colour, and a matching shadow paint colour.
 */
export const LIGHT_PRESETS = {
  day: { top: "#4f8fe0", horizon: "#cfe6f5", bottom: "#8aa37a", hemiSky: "#dcecff", hemiGround: "#7a8c5a", hemi: 2.0, sun: "#fff6e6", sunI: 3.0, dir: [0.5, 1, 0.35], fog: "#cfe6f5", fogD: 0.008, rim: "#ffffff", rimS: 0.2, shadow: "#5b6bb5" },
  golden: { top: "#5a6fb0", horizon: "#f4c48a", bottom: "#7a6a5a", hemiSky: "#ffd9b0", hemiGround: "#6a5a7a", hemi: 1.7, sun: "#ffc27a", sunI: 2.8, dir: [0.8, 0.45, -0.4], fog: "#e9c39a", fogD: 0.01, rim: "#ffd59a", rimS: 0.26, shadow: "#6a5aa0" },
  night: { top: "#0e1630", horizon: "#2a3a5c", bottom: "#141a24", hemiSky: "#7b8fd0", hemiGround: "#2a3040", hemi: 1.4, sun: "#b8c8ff", sunI: 1.6, dir: [-0.4, 1, 0.3], fog: "#1c2640", fogD: 0.016, rim: "#9fc0ff", rimS: 0.3, shadow: "#3a4a8a" },
};
export function applyLight(name, { sky, hemi, sun, scene }) {
  const L = LIGHT_PRESETS[name];
  if (sky) {
    const u = sky.userData.uniforms;
    u.uTop.value.set(L.top);
    u.uHorizon.value.set(L.horizon);
    u.uBottom.value.set(L.bottom);
    u.uSun.value.set(L.sun);
    u.uSunDir.value.set(...L.dir).normalize();
  }
  hemi.color.set(L.hemiSky);
  hemi.groundColor.set(L.hemiGround);
  hemi.intensity = L.hemi;
  sun.color.set(L.sun);
  sun.intensity = L.sunI;
  sun.position.set(...L.dir).normalize().multiplyScalar(40);
  if (scene.fog) {
    scene.fog.color.set(L.fog);
    scene.fog.density = L.fogD;
  }
  shared.rim.value.set(L.rim);
  shared.rimStrength.value = L.rimS;
  shared.shadowTint.value.set(L.shadow);
}

// ------------------------------------------------------------------ inner lines
/**
 * Optional full-screen pass that draws ink where depth jumps (creases, overlaps, far
 * silhouettes the hulls are too thin for). Only lines: no colour changes.
 */
export class EdgePass {
  constructor(renderer, { strength = 0.85, color = INK } = {}) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4) });
    this.uniforms = {
      tColor: { value: this.target.texture },
      tDepth: { value: this.target.depthTexture },
      uRes: { value: new THREE.Vector2(4, 4) },
      uNear: { value: 0.05 },
      uFar: { value: 600 },
      uPx: { value: 1 },
      uStrength: { value: strength },
      uInk: { value: new THREE.Color(color) },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `#include <packing>
        uniform sampler2D tColor, tDepth; uniform vec2 uRes; uniform float uNear, uFar, uPx, uStrength; uniform vec3 uInk; varying vec2 vUv;
        float viewZ(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
        void main() {
          vec2 px = uPx / uRes;
          float z0 = viewZ(vUv), i0 = 1.0 / z0;
          float il = 1.0 / viewZ(vUv - vec2(px.x, 0.0)), ir = 1.0 / viewZ(vUv + vec2(px.x, 0.0));
          float iu = 1.0 / viewZ(vUv + vec2(0.0, px.y)), id = 1.0 / viewZ(vUv - vec2(0.0, px.y));
          float lap = abs(il + ir + iu + id - 4.0 * i0) / i0;
          float edge = smoothstep(0.035, 0.09, lap) * (1.0 - smoothstep(45.0, 110.0, z0));
          vec3 col = texture2D(tColor, vUv).rgb;
          gl_FragColor = linearToOutputTexel(vec4(mix(col, uInk, edge * uStrength), 1.0));
        }`,
    });
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  setSize(w, h, pr) {
    this.target.setSize(Math.max(1, Math.floor(w * pr)), Math.max(1, Math.floor(h * pr)));
    this.uniforms.uRes.value.set(Math.floor(w * pr), Math.floor(h * pr));
    this.uniforms.uPx.value = Math.max(1, pr * 0.9);
  }
  render(scene, camera) {
    const r = this.renderer;
    this.uniforms.uNear.value = camera.near;
    this.uniforms.uFar.value = camera.far;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.clear();
    r.render(this.scene, this.camera);
  }
}

// ------------------------------------------------------------------ quality
/** 2 = edge pass + shadows, 1 = edge pass only, 0 = direct render. Steps down when frames are slow. */
export class Quality {
  constructor(apply, { fixed = null } = {}) {
    Object.assign(this, { apply, level: fixed ?? 2, fixed: fixed !== null, samples: [], lastChange: 0 });
    this.apply(this.level);
  }
  set(level) {
    this.level = Math.max(0, Math.min(2, level));
    this.samples.length = 0;
    this.apply(this.level);
  }
  frame(dtMs, now) {
    if (this.fixed || document.hidden) return;
    this.samples.push(dtMs);
    if (this.samples.length < 150) return;
    const median = this.samples.slice().sort((a, b) => a - b)[this.samples.length >> 1];
    this.samples.length = 0;
    if (median > 23 && this.level > 0 && now - this.lastChange > 3000) {
      this.lastChange = now;
      this.set(this.level - 1);
    }
  }
}
