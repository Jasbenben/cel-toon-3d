// CEL TOON 3D — starter scene: cel shading + outlines on a few props and characters, posed on
// twos. Replace the demo world and cast with your game; keep the renderer/light/pass setup.
import * as THREE from "three";
import { Kit, makeSky, applyLight, EdgePass, Quality, toonify } from "./toon/shading.js";
import { LOOKS, makeHumanoid, poseHumanoid, flash } from "./toon/rig.js";

// ------------------------------------------------------------------ renderer, camera, lights
const canvas = document.getElementById("world");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: location.hash.includes("test") });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping; // keep the bands flat; filmic tone mapping smears them
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // crisp-edged cast shadows, like painted ones
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.08, 600);
const sky = makeSky();
scene.add(sky);
const hemi = new THREE.HemisphereLight("#ffffff", "#444444", 2);
const sun = new THREE.DirectionalLight("#ffffff", 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.035;
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 });
scene.add(hemi, sun, sun.target);
scene.fog = new THREE.FogExp2("#cfe6f5", 0.008);
const setLight = (name) => applyLight(name, { sky, hemi, sun, scene });
setLight("day");

const edges = new EdgePass(renderer);
let pixelRatio = 1, useEdges = true;
const quality = new Quality((lvl) => {
  useEdges = lvl >= 1;
  renderer.shadowMap.enabled = sun.castShadow = lvl >= 2;
  pixelRatio = Math.min(devicePixelRatio || 1, lvl >= 2 ? 1.5 : lvl === 1 ? 1.25 : 1);
  resize();
});
function resize() {
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  edges.setSize(innerWidth, innerHeight, pixelRatio);
}
addEventListener("resize", resize);
resize();

// ------------------------------------------------------------------ demo world (Kit: low-poly parts + outlines)
function buildWorld() {
  const k = new Kit({ ink: 0.045, jitter: 0.05 });
  k.cyl(22, 22, 0.4, "#86b06a", { y: -0.2, sides: 28, ink: 0.08 });
  k.cyl(3.6, 3.6, 0.42, "#c8b48e", { y: -0.19, sides: 18, ink: 0 }); // dirt patch
  // a cottage: box, 4-sided roof, door, windows
  k.box(5, 3.2, 4.2, "#e6dccb", { x: -6, y: 1.6, z: -8, ry: 0.3, flat: true });
  k.cone(4, 2.2, "#b0583e", { x: -6, y: 4.3, z: -8, ry: 0.3 + Math.PI / 4, sides: 4, sx: 1.05, flat: true });
  k.box(1.1, 1.9, 0.12, "#6b4a33", { x: -6.62, y: 0.95, z: -5.99, ry: 0.3 });
  k.box(0.9, 0.8, 0.1, "#9cc3d6", { x: -4.9, y: 2.0, z: -6.33, ry: 0.3 });
  // trees, rocks, a fence
  for (const [x, z, s] of [[7, -7, 1.1], [10, 2, 0.9], [-11, 3, 1.2], [3, -12, 1]]) {
    k.cyl(0.28 * s, 0.38 * s, 2.2 * s, "#7a5a3e", { x, y: 1.1 * s, z, sides: 6 });
    k.ball(1.5 * s, "#4f7f3f", { x, y: 2.9 * s, z, detail: 1 });
    k.ball(1.05 * s, "#6a9a4a", { x: x + 0.5, y: 3.8 * s, z: z - 0.3, detail: 1 });
  }
  for (const [x, z, r] of [[4, 4, 0.6], [-4.5, 5, 0.45], [5.5, -2, 0.8]]) k.ball(r, "#9a968c", { x, y: r * 0.5, z, detail: 0, sy: 0.7 });
  for (let i = 0; i < 9; i++) k.box(0.14, 1, 0.12, "#a88a62", { x: 2 + i * 0.6, y: 0.5, z: -5, rz: (Math.random() - 0.5) * 0.12 });
  k.box(5.2, 0.12, 0.08, "#a88a62", { x: 4.4, y: 0.75, z: -5 });
  return k.mesh();
}
scene.add(buildWorld());
// Any model can take the look: a plain three.js mesh (standing in for a loaded GLTF) run
// through toonify() gets cel shading and an outline shell.
const statue = new THREE.Mesh(new THREE.TorusKnotGeometry(0.7, 0.24, 96, 12), new THREE.MeshStandardMaterial({ color: "#c9a24a" }));
statue.position.set(6, 2.1, 4);
scene.add(toonify(statue, { ink: 0.035 }));

// ------------------------------------------------------------------ characters
const cast = [
  { look: LOOKS.hero, x: -2.4, z: 1, emote: "wave" },
  { look: LOOKS.anime, x: 0, z: 0, emote: "dance" },
  { look: LOOKS.bruiser, x: 2.6, z: 1.2, emote: "cheer" },
  { look: LOOKS.bot, walker: true },
].map((c) => {
  const a = makeHumanoid(c.look);
  a.group.position.set(c.x || 0, 0, c.z || 0);
  a.group.rotation.y = Math.PI; // models face -z; turn them toward the camera
  scene.add(a.group);
  return { ...c, a, jumpT: -1, vy: 0 };
});

// tap a character: it flashes and jumps (the pose switches to "airborne" while in the air)
const ray = new THREE.Raycaster();
function tapAt(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  const hit = ray.intersectObjects(cast.map((c) => c.a.mesh), false)[0];
  const c = hit && cast.find((q) => q.a.mesh === hit.object);
  if (!c || c.vy) return;
  flash(c.a, 1);
  c.vy = 6;
}
canvas.addEventListener("pointerdown", (e) => tapAt(e.clientX, e.clientY));
for (const b of document.querySelectorAll("[data-light]")) b.addEventListener("click", () => setLight(b.dataset.light));

// ------------------------------------------------------------------ loop
let last = performance.now(), frames = 0, shot = null;
function tick(time) {
  requestAnimationFrame(tick);
  const now = performance.now(), dt = Math.min((time - last) / 1000, 0.1);
  last = time;
  frames++;
  quality.frame(dt * 1000, now);
  for (const c of cast) {
    // positions and physics move every frame…
    if (c.vy || c.a.group.position.y > 0) {
      c.vy -= 18 * dt;
      c.a.group.position.y = Math.max(0, c.a.group.position.y + c.vy * dt);
      if (c.a.group.position.y === 0 && c.vy < 0) c.vy = 0;
    }
    if (c.walker) {
      const t = (now / 1000) * 0.45;
      c.a.group.position.x = Math.cos(t) * 5.5;
      c.a.group.position.z = Math.sin(t) * 5.5;
      c.a.group.rotation.y = Math.PI - t; // face along the path
    }
    // …but poses only change 12 times a second (inside poseHumanoid)
    const airborne = c.a.group.position.y > 0.01;
    poseHumanoid(c.a, now, c.walker ? { speed: 2.5, airborne } : { emote: airborne ? null : c.emote, emoteT: now / 1000, airborne });
    const f = c.a.material.userData.flash;
    if (f.value > 0) f.value = Math.max(0, f.value - dt * 8);
  }
  const o = (now / 1000) * 0.08 + 0.3;
  if (shot) camera.position.set(...shot[0]);
  else camera.position.set(Math.sin(o) * 7.2, 2.9, Math.cos(o) * 7.2);
  camera.lookAt(...(shot ? shot[1] : [0, 1.15, 0]));
  sky.position.copy(camera.position);
  renderer.clear();
  if (useEdges) edges.render(scene, camera);
  else renderer.render(scene, camera);
}
requestAnimationFrame(tick);
// hooks for screenshots and tests
window.demo = { get frames() { return frames; }, actors: cast.map((c) => c.a), setLight, tapAt, quality: (l) => quality.set(l), shot: (pos, look) => (shot = pos ? [pos, look] : null) };
