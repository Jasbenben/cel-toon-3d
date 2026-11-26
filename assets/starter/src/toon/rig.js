// CEL TOON 3D — the movement half of the look: poses held "on twos" (12 pose updates a second
// while positions move at full frame rate), on a 9-bone rig. Includes an example chunky
// humanoid built from Kit parts (each part rigidly attached to one bone, so no weight
// painting); swap in any model, the posing is what carries the style.
import * as THREE from "three";
import { Kit, INK, celMaterial, inkMaterial } from "./shading.js";

const WHITE = "#f6f3ee";

export const POSE_FPS = 12;
// bone indices
export const B = { root: 0, hips: 1, torso: 2, head: 3, armL: 4, armR: 5, legL: 6, legR: 7, extra: 8 };

/**
 * Joint positions [parent, x, y, z] for a ~1.9-unit-tall character facing -z. `o` overrides the
 * proportions for monsters and bosses: hip and shoulder heights, neck, shoulder width (sw) and
 * leg spacing (lw), all in units before scaling by `s`.
 */
export function rigDef(s = 1, o = {}) {
  const hip = (o.hip ?? 0.72) * s, sh = (o.shoulder ?? 1.2) * s, neck = (o.neck ?? 1.27) * s, sw = (o.sw ?? 0.33) * s, lw = (o.lw ?? 0.14) * s;
  return [
    [-1, 0, 0, 0],
    [0, 0, hip, 0],
    [1, 0, hip + 0.06 * s, 0],
    [2, 0, neck, 0],
    [2, -sw, sh, 0],
    [2, sw, sh, 0],
    [1, -lw, hip, 0],
    [1, lw, hip, 0],
    [2, 0, sh - 0.02 * s, 0.17 * s], // "extra": cape, tail, backpack, wings…
  ];
}
function makeBones(def) {
  const bones = def.map(() => new THREE.Bone());
  def.forEach(([parent, x, y, z], i) => {
    const b = bones[i];
    if (parent < 0) b.position.set(x, y, z);
    else {
      const p = def[parent];
      b.position.set(x - p[1], y - p[2], z - p[3]);
      bones[parent].add(b);
    }
  });
  return bones;
}
/** Turns Kit output into a SkinnedMesh + ink hull sharing one skeleton. */
export function assemble(geo, def = rigDef(), material = celMaterial()) {
  const bones = makeBones(def);
  const group = new THREE.Group();
  const mesh = new THREE.SkinnedMesh(geo.body, material);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  if (geo.hull) {
    const hull = new THREE.SkinnedMesh(geo.hull, inkMaterial);
    hull.bind(skeleton, mesh.bindMatrix);
    hull.frustumCulled = false;
    mesh.add(hull);
  }
  return { group, mesh, bones, skeleton, material, poseClock: -1, phase: Math.random(), walk: 0 };
}

// ------------------------------------------------------------------ the humanoid
/**
 * A look: colours plus a few style switches. Everything is optional.
 * { skin, top, bottom, shoes, hair, accent,
 *   build: "regular" | "big" | "small",
 *   eyes: "round" | "anime" | "visor", iris (anime eye colour),   hairStyle: "short" | "spiky" | "bun" | "long" | "none",
 *   hat: "none" | "cap" | "beanie" | "crown" | "ears" | "horns" | "headband",
 *   extra: "none" | "cape" | "tail" | "backpack" }
 */
// Example looks in everyday colours. The style doesn't depend on the palette: use your own.
export const LOOKS = {
  hero: { skin: "#e8b896", top: "#3f6fb5", bottom: "#3b3f4a", shoes: "#c9c2b6", hair: "#4a3324", accent: "#b5473f", hairStyle: "short", hat: "cap" },
  anime: { skin: "#f3d6c0", top: "#f2efe8", bottom: "#2f3a5a", shoes: "#5a4636", hair: "#2a2a3a", accent: "#8a2f3a", iris: "#4a6fa5", eyes: "anime", hairStyle: "spiky", extra: "cape" },
  bruiser: { skin: "#a8724e", top: "#6b7f4a", bottom: "#4a4038", shoes: "#2e2a28", hair: "#2a1d16", accent: "#d9d2c3", build: "big", hat: "headband" },
  bot: { skin: "#a9b1bd", top: "#d98a3a", bottom: "#4a4f5a", shoes: "#3a3f48", hair: "#a9b1bd", accent: "#7fd3e0", eyes: "visor", hairStyle: "none", hat: "ears" },
};

function eyes(k, look, y, z) {
  const H = B.head;
  if (look.eyes === "visor") {
    k.box(0.5, 0.12, 0.06, look.accent, { y, z: z - 0.01, bone: H, glow: 1, ink: 0.018 });
    return;
  }
  const anime = look.eyes === "anime";
  const r = anime ? 0.088 : 0.082, ex = anime ? 0.115 : 0.11;
  for (const s of [-1, 1]) {
    // white, iris, pupil and the big catch-light that sells the anime read
    k.ball(r, WHITE, { x: s * ex, y, z, detail: 1, bone: H, ink: 0.018, sy: anime ? 1.45 : 1.25 });
    if (anime) k.ball(r * 0.68, look.iris || "#3b82f6", { x: s * ex, y: y - 0.01, z: z - r * 0.5, detail: 1, bone: H, ink: 0, sy: 1.5 });
    k.ball(r * 0.48, INK, { x: s * ex, y: y - 0.01, z: z - r * (anime ? 0.78 : 0.74), detail: 0, bone: H, ink: 0, sy: anime ? 1.4 : 1 });
    k.ball(r * (anime ? 0.24 : 0.16), WHITE, { x: s * ex + 0.018, y: y + r * 0.35, z: z - r * 1.05, detail: 0, bone: H, ink: 0 });
    // brows
    k.box(0.11, 0.026, 0.03, look.hair, { x: s * 0.12, y: y + 0.14, z: z - 0.002, rz: s * 0.18, bone: H, ink: 0 });
  }
}
function hairAndHat(k, look) {
  const H = B.head, c = look.hair;
  switch (look.hairStyle || "short") {
    case "short":
      k.ball(0.315, c, { y: 1.68, z: 0.03, bone: H, detail: 1, sy: 0.72 });
      break;
    case "spiky":
      k.ball(0.312, c, { y: 1.67, z: 0.03, bone: H, detail: 1, sy: 0.74 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 6 - 0.5) * 2.4;
        k.cone(0.09, 0.34, c, { x: Math.sin(a) * 0.22, y: 1.86 + Math.cos(a) * 0.06, z: 0.06 + Math.abs(a) * 0.03, rz: -a * 0.55, rx: 0.35, bone: H, sides: 4 });
      }
      k.cone(0.07, 0.22, c, { x: -0.12, y: 1.8, z: -0.24, rx: -1.9, rz: 0.4, bone: H, sides: 4 }); // fringe spikes
      k.cone(0.07, 0.22, c, { x: 0.1, y: 1.8, z: -0.24, rx: -1.9, rz: -0.5, bone: H, sides: 4 });
      break;
    case "bun":
      k.ball(0.315, c, { y: 1.68, z: 0.03, bone: H, detail: 1, sy: 0.72 });
      k.ball(0.14, c, { y: 1.95, z: 0.08, bone: H, detail: 1 });
      break;
    case "long":
      k.ball(0.32, c, { y: 1.68, z: 0.04, bone: H, detail: 1, sy: 0.75 });
      k.box(0.58, 0.5, 0.18, c, { y: 1.45, z: 0.2, bone: H });
      break;
  }
  switch (look.hat || "none") {
    case "cap":
      k.ball(0.32, look.accent, { y: 1.74, z: 0.02, bone: H, detail: 1, sy: 0.55 });
      k.box(0.34, 0.035, 0.24, look.accent, { y: 1.72, z: -0.32, bone: H, rx: -0.12 });
      break;
    case "beanie":
      k.ball(0.33, look.accent, { y: 1.76, bone: H, detail: 1, sy: 0.6 });
      k.ball(0.07, WHITE, { y: 2.0, bone: H, detail: 0 });
      break;
    case "crown":
      k.cyl(0.2, 0.2, 0.16, "#e0b44a", { y: 1.97, bone: H, sides: 6 });
      break;
    case "ears":
      for (const s of [-1, 1]) k.cone(0.11, 0.24, look.accent, { x: s * 0.2, y: 1.9, rz: -s * 0.35, bone: H, sides: 3 });
      break;
    case "horns":
      for (const s of [-1, 1]) k.cone(0.07, 0.26, WHITE, { x: s * 0.2, y: 1.92, rz: -s * 0.55, bone: H, sides: 5 });
      break;
    case "headband":
      k.cyl(0.31, 0.31, 0.07, look.accent, { y: 1.74, bone: H, sides: 10 });
      break;
  }
}

/** Kit geometry for a chunky humanoid (big head, big hands, chunky shoes, flat-shaded torso). */
export function humanoidGeometry(look = LOOKS.hero) {
  const L = { ...LOOKS.hero, eyes: "round", hairStyle: "short", hat: "none", extra: "none", build: "regular", ...look };
  const k = new Kit({ ink: 0.034, jitter: 0.025 });
  const big = L.build === "big", small = L.build === "small";
  const bulk = big ? 1.36 : small ? 1.05 : 1.18;
  // chunky shoes + legs
  for (const [bone, x] of [[B.legL, -0.14], [B.legR, 0.14]]) {
    k.cyl(0.11, 0.095, 0.56, L.bottom, { x, y: 0.44, bone, sides: 6 });
    k.box(0.27, 0.17, 0.41, L.shoes, { x, y: 0.085, z: -0.06, bone, flat: true });
    k.box(0.28, 0.045, 0.42, WHITE, { x, y: 0.02, z: -0.06, bone, ink: 0 });
  }
  // hips and a tapered 4-sided torso (flat-shaded, PS2-era chunk)
  k.cyl(0.29, 0.27, 0.22, L.bottom, { y: 0.76, bone: B.hips, sides: 4, ry: Math.PI / 4, sx: 1.22, sz: 0.78, flat: true });
  k.cyl(0.37, 0.29, 0.53, L.top, { y: 1.03, bone: B.torso, sides: 4, ry: Math.PI / 4, sx: bulk, sz: 0.74, flat: true });
  k.cyl(0.13, 0.15, 0.08, L.skin, { y: 1.31, bone: B.torso, sides: 8 });
  // arms with big round hands
  for (const [bone, s] of [[B.armL, -1], [B.armR, 1]]) {
    const r = big ? 0.115 : 0.085;
    k.cyl(r, r * 0.92, 0.27, L.top, { x: s * 0.38, y: 1.13, bone, sides: 6 });
    k.cyl(r * 0.9, r * 0.82, 0.24, L.skin, { x: s * 0.385, y: 0.89, bone, sides: 6 });
    k.ball(0.13, L.skin, { x: s * 0.4, y: 0.7, bone, detail: 1 });
  }
  // head: big, round, expressive
  k.ball(0.3, L.skin, { y: 1.6, bone: B.head, detail: 1, sy: 0.98 });
  eyes(k, L, 1.63, -0.255);
  k.ball(0.045, L.skin, { y: 1.555, z: -0.3, bone: B.head, detail: 0, ink: 0.012 });
  k.torus(0.06, 0.016, "#3b1f4a", { y: 1.5, z: -0.275, rz: Math.PI, arc: Math.PI, ts: 8, rs: 3, bone: B.head, ink: 0 });
  hairAndHat(k, L);
  // the extra bone: cape / tail / backpack hang off the upper back
  if (L.extra === "cape") k.box(0.6, 0.85, 0.04, L.accent, { y: 0.83, z: 0.19, bone: B.extra });
  if (L.extra === "tail") k.cone(0.08, 0.6, L.hair, { y: 0.75, z: 0.35, rx: 1.2, bone: B.extra, sides: 5 });
  if (L.extra === "backpack") k.box(0.42, 0.45, 0.22, L.accent, { y: 1.02, z: 0.28, bone: B.extra });
  return k.build();
}
/** A ready-to-pose character. Add `actor.group` to the scene and call poseHumanoid every frame. */
export function makeHumanoid(look = LOOKS.hero) {
  return assemble(humanoidGeometry(look));
}

// ------------------------------------------------------------------ posing (held on twos)
const setRot = (b, x = 0, y = 0, z = 0) => b.rotation.set(x, y, z);
const ease = (x) => x * x * (3 - 2 * x);
/**
 * Pose a humanoid. st = { speed (units/s), airborne, down, emote: "dance"|"cheer"|"wave"|"sad"|"bonk", emoteT (s) }
 * Rotations only change POSE_FPS times a second; that stepped timing is what makes 3D read as
 * hand-drawn. Move the group (position/yaw) every frame as usual.
 */
export function poseHumanoid(a, now, st = {}) {
  const tick = Math.floor(now / (1000 / POSE_FPS) + a.phase * 0.5);
  if (tick === a.poseClock && !st.force) return;
  a.poseClock = tick;
  const t = tick / POSE_FPS, b = a.bones, root = b[B.root];
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  for (const i of [B.hips, B.torso, B.head, B.armL, B.armR, B.legL, B.legR]) setRot(b[i]);
  // Models face -z: a NEGATIVE x turn swings the extra (cape) out behind the back.
  setRot(b[B.extra], -0.1 - Math.sin(t * 1.7) * 0.03);
  const sp = st.speed || 0;
  if (st.down) {
    root.rotation.x = -1.35;
    root.position.set(0, 0.32, 0.55);
    const c = Math.sin(t * 6) * (sp > 0.2 ? 0.6 : 0.15);
    setRot(b[B.armL], 2.6 + c, 0, -0.2);
    setRot(b[B.armR], 2.4 - c * 0.5, 0, 0.25);
    setRot(b[B.head], 0.9);
    return;
  }
  if (st.airborne) {
    setRot(b[B.legL], 0.9, 0, -0.1);
    setRot(b[B.legR], -0.3, 0, 0.1);
    setRot(b[B.armL], 0.4, 0, -1.2);
    setRot(b[B.armR], 0.4, 0, 1.2);
    setRot(b[B.torso], -0.1);
    setRot(b[B.extra], -0.8);
    return;
  }
  const et = st.emoteT ?? t;
  if (st.emote && sp < 0.5) {
    switch (st.emote) {
      case "dance": {
        const k = Math.sin(et * 8);
        root.position.y = Math.abs(k) * 0.12;
        setRot(b[B.hips], 0, k * 0.25, k * 0.1);
        setRot(b[B.torso], 0, -k * 0.3, -k * 0.15);
        setRot(b[B.armL], 2.6 + k * 0.4, 0, -0.5);
        setRot(b[B.armR], 2.6 - k * 0.4, 0, 0.5);
        setRot(b[B.legL], k > 0 ? 0.5 : 0, 0, -0.1);
        setRot(b[B.legR], k < 0 ? 0.5 : 0, 0, 0.1);
        setRot(b[B.head], 0, k * 0.3, k * 0.2);
        setRot(b[B.extra], -0.3 - Math.abs(k) * 0.3, 0, -k * 0.12);
        return;
      }
      case "cheer": {
        const k = Math.min(1, et * 5);
        setRot(b[B.armL], 0, 0, -2.3 * k);
        setRot(b[B.armR], 0, 0, 2.3 * k);
        setRot(b[B.torso], 0.12 * k);
        setRot(b[B.head], 0.25 * k);
        root.position.y = Math.abs(Math.sin(et * 5)) * 0.05;
        return;
      }
      case "wave": {
        setRot(b[B.armR], 0, 0, 2.6 + Math.sin(et * 10) * 0.35);
        setRot(b[B.head], 0, -0.2, 0.1);
        return;
      }
      case "sad": {
        setRot(b[B.armR], 2.35, 0, 0.55);
        setRot(b[B.armL], 0.1, 0, 0.35);
        setRot(b[B.torso], -0.25, 0, 0.1);
        setRot(b[B.head], -0.35, 0, 0.15);
        return;
      }
      case "bonk": {
        const ph = (et * 2.2) % 1;
        const up = ph < 0.55 ? ease(ph / 0.55) : 1 - ease((ph - 0.55) / 0.45);
        setRot(b[B.armR], 0.5 + up * 2.6, 0, 0.2);
        setRot(b[B.torso], 0.2 * up - 0.25 * (1 - up));
        return;
      }
    }
  }
  // idle → walk → run, blended by speed
  const run = Math.min(1, sp / 4.5), sprint = Math.max(0, Math.min(1, (sp - 5) / 1.5));
  a.walk = t * (4 + sp * 1.5);
  const ph = a.walk;
  const sw = Math.sin(ph) * (0.25 + run * 0.65 + sprint * 0.3) * (sp > 0.2 ? 1 : 0);
  setRot(b[B.legL], sw);
  setRot(b[B.legR], -sw);
  root.position.y = Math.abs(Math.cos(ph)) * 0.06 * run;
  setRot(b[B.torso], -0.08 * run - 0.25 * sprint, Math.sin(ph) * 0.08 * run, 0);
  setRot(b[B.extra], -0.1 - run * 0.75 - Math.sin(t * 9) * 0.12 * run);
  const idle = Math.sin(t * 2.2) * 0.06 * (1 - run);
  setRot(b[B.armL], -sw * 0.9 + idle, 0, -0.12 - run * 0.1);
  setRot(b[B.armR], sw * 0.9 - idle, 0, 0.12 + run * 0.1);
  setRot(b[B.head], Math.sin(t * 1.3) * 0.05, Math.sin(t * 0.7) * 0.15 * (1 - run), 0);
  if (sp < 0.3) root.position.y = Math.sin(t * 2.2) * 0.012;
}

/** Hit flash: the whole character goes white for a frame or two (decay `actor.material.userData.flash.value`). */
export function flash(a, v = 1) {
  a.material.userData.flash.value = v;
}
