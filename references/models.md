# Models reference

## Contents
1. Kit API
2. The rig
3. Part recipes
4. Enemies and bosses (how Rot Squad did it)
5. Imported models

## 1. Kit API (`shading.js`)

```js
const k = new Kit({ ink: 0.045, jitter: 0.04, bone: null });
k.box(w, h, d, color, o);              // centred box
k.block(x, y, z, w, h, d, color, o);   // box sitting on y
k.cyl(rTop, rBot, h, color, o);        // o.sides (8 default; 4–8 looks right)
k.cone(r, h, color, o);
k.ball(r, color, o);                   // o.detail 0 chunky · 1 round · 2 big smooth bellies
k.torus(r, tube, color, o);            // o.arc for half-rings (smiles, handles)
k.mesh();                              // → Group, a static model
k.build();                             // → { body, hull } for the rig
```

Part options `o`: `x y z`, `rx ry rz` (YXZ), `sx sy sz`, `ink` (outline width, 0 = none),
`glow` (0..1 self-lit), `bone`, `jitter`, `flat`. Build a whole model in one Kit; it merges
into one body draw call and one outline draw call.

## 2. The rig (`rig.js`)

Bones `B`: root 0, hips 1, torso 2, head 3, armL 4, armR 5, legL 6, legR 7, extra 8 (cape,
tail, wings, backpack). `rigDef(scale, { hip, shoulder, neck, sw, lw })` places the joints:
hip/shoulder/neck heights, shoulder half-width, leg spacing.

Each part hangs rigidly off one bone (`o.bone`), with no weight painting. Joints are the pivots,
so build each limb hanging down from its joint position.

```js
const k = new Kit({ ink: 0.034, jitter: 0.025 });
k.cyl(0.11, 0.095, 0.56, trousers, { x: -0.14, y: 0.44, bone: B.legL, sides: 6 });
k.ball(0.3, skin, { y: 1.6, bone: B.head });
const actor = assemble(k.build(), rigDef(1));   // { group, mesh, bones, material, … }
poseHumanoid(actor, performance.now(), { speed });
```

`assemble` gives each actor its own material, so hit flashes stay on that actor.

## 3. Part recipes (the chunky example humanoid)

These suit the style but aren't required; any proportions work.

- **Head**: ball r 0.3 on a ~1.9 body (large heads read well at a distance and in stepped motion).
- **Eyes (round)**: white ball r 0.082, `sy 1.25`; pupil r×0.5 pushed forward, `ink 0`; tiny
  white catch-light up and to one side. **Anime**: taller white (`sy 1.45`), coloured iris
  (r×0.68, `sy 1.5`), bigger catch-light. **Visor**: one box across the face.
- **Mouth**: a half torus (`arc: π, rz: π`) for a smile. Nose: a small skin ball with thin outline.
- **Hands**: balls r 0.13, bigger than the forearm. Fingers aren't needed.
- **Feet**: a flat box shoe (0.27 × 0.17 × 0.41) with a light sole strip (`ink 0`), pushed forward.
- **Torso**: a 4-sided cylinder rotated 45°, wider at the top, `flat: true`.
- **Hair**: a squashed ball cap pushed back. Spiky = 4-sided cones fanned out plus two fringe spikes;
  bun = an extra ball; long = a box down the back.
- **Props**: boxes for crates; a 6-sided trunk plus 2–3 overlapping balls in two greens for trees;
  thin boxes with small random tilts for fences; a box plus a 4-sided cone roof for houses. Tilt
  things slightly, since perfectly square looks like CAD.

## 4. Enemies and bosses (Rot Squad)

- **Shambler**: `rigDef(1, { hip: 0.8, shoulder: 1.32, neck: 1.38, sw: 0.3, lw: 0.13 })`, boxy
  limbs, long arms (0.72), mismatched legs, a torn hem (a row of rotated little boxes), a slightly tall
  head (`sy 1.08`), wonky eyes (one ×1.35), random hats. Outline 0.04.
- **Runner**: shorter rig (`hip 0.74, shoulder 1.14`) and a slimmer build.
- **Boss**: `rigDef(1, { hip: 1.0, shoulder: 2.05, neck: 2.2, sw: 1.0, lw: 0.42 })`, outline 0.06,
  a huge `detail: 2` belly ball, a belt torus, a cape on `B.extra`, a small head. Scale the group
  1.3× for presence.
- Variety: small lists of colours and hats indexed by a variant number, so one builder gives many looks.

## 5. Imported models

`toonify(gltf.scene, { ink })`:
- Replaces each mesh's material with `celMaterial`, keeping its colour and texture map.
- Adds the `color`/`aGlow` attributes the shader needs.
- Adds an outline shell as a child. On skinned meshes it binds to the same skeleton, so it follows the animation.
- Pick `ink` ≈ 2% of the model's height (in its own units).

Works best with flat-coloured, low-to-mid-poly models. Animate them on the 12-fps tick (see
`animation.md`).
