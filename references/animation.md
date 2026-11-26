# Animation reference: movement on twos

## Contents
1. The timing rule
2. Pose recipes
3. Writing a new pose
4. Imported animations
5. Effects and hit feedback

## 1. The timing rule

Hand-drawn animation often shows each drawing for two frames ("on twos": 12 drawings a
second). Here, **bone rotations update 12 times a second**, while the character's position,
facing, jump arc, the camera and physics update every frame. The mix of smooth travel and
stepped limbs is the signature.

```js
export const POSE_FPS = 12;
const tick = Math.floor(now / (1000 / POSE_FPS) + a.phase * 0.5); // random phase per actor
if (tick === a.poseClock) return; // hold the current pose
a.poseClock = tick;
const t = tick / POSE_FPS; // stepped time: use it for every formula in the pose
```

Reset all bones to rest at the start of each new pose (`setRot(bone)`), then set only what the pose needs.

## 2. Pose recipes (in `poseHumanoid`)

| Pose | Recipe (radians) |
| --- | --- |
| Idle | arms `±sin(t·2.2)·0.06`, head yaw `sin(t·0.7)·0.15`, breathing bob 0.012 |
| Walk → run | phase `t·(4 + speed·1.5)`; legs `±sin(ph)·(0.25 + run·0.65 + sprint·0.3)`; arms opposite at 0.9×; torso lean `−0.08·run − 0.25·sprint`; bounce `abs(cos(ph))·0.06·run`; cape/tail back `−0.1 − run·0.75` |
| Jump | legL 0.9, legR −0.3, arms out (z ±1.2), torso −0.1, cape −0.8 |
| Crawl / downed | root rx −1.35, raised 0.32 and forward 0.55; arms reach 2.4–2.6 ± sin; head up 0.9 |
| Dance | `k = sin(t·8)`: hop `abs(k)·0.12`, hips and torso twist opposite, arms up 2.6 ± 0.4, alternate knee lifts |
| Cheer | arms out to z ±2.3 within ~0.2 s, chest up 0.12, little hop |
| Wave | armR z 2.6 ± `sin(t·10)·0.35`, head tilt |
| Sad | hand to forehead (armR 2.35, z 0.55), torso slump −0.25, head −0.35 |
| Bonk / melee | wind up with smoothstep over the first 55% of the cycle, snap down over the rest; torso follows |

Speed blends walk into run (`run = min(1, speed/4.5)`, `sprint` from 5 to 6.5), so one function
covers every pace.

Enemy poses from Rot Squad (the game this style comes from):
- Shamble: torso z `sin(t·2.1)·0.12`, arms forward 1.3–1.5, uneven steps.
- Swipe: hold a wind-up for 2–3 ticks, then one big forward arm (0.5–0.7), torso −0.45.
- Stagger: torso 0.35 back, head 0.5, arms flung out (z ±1.3–1.4).
- Boss slam: both arms up 3.0 with `sin(t·24)·0.05` tremble, up on the toes (root 0.22), then
  the slam pose for 2–3 ticks.

## 3. Writing a new pose

- Plan 2–3 key poses and choose between them with stepped time instead of interpolating.
- Push angles further than feels natural; the stepped timing needs strong silhouettes to read.
- Anticipation (a small move the opposite way) before big actions, then hold the extreme for 2–3 ticks.
- Add a tiny jitter on long holds (`sin(t·20)·0.04`) so they don't freeze.
- Models face −z. On the extra bone (capes, tails, backpacks), negative x swings it *behind*;
  positive swings it through the body.
- De-sync crowds with a per-actor `phase` so a group doesn't step in unison.

## 4. Imported animations (Mixamo / GLTF)

Keep `AnimationMixer` but feed it stepped time:

```js
const tick = Math.floor(now / (1000 / 12));
if (tick !== a.lastTick) {
  mixer.update((tick - (a.lastTick ?? tick)) / 12);
  a.lastTick = tick;
}
```

Crossfades still work; they just resolve in steps too.

## 5. Effects and hit feedback

- Anything that grows, pops or spins (sparks, dust puffs, UI pop-ups) changes in held steps
  (`Math.floor(age * 12)`), and holds its biggest frame for 1–2 steps.
- Hit: flash the target (`material.userData.flash.value = 1`, decaying at ×8 per second, which
  is short enough to read as a flash), a small knockback on the root, and a 2-tick stagger pose.
- Camera shake: 0.05–0.2, decaying. Also step it at 12 fps for the full hand-made feel.
