# cel-toon-3d

**A Claude skill that makes three.js games look and move like anime.** Hard-banded cel shading
with painted shadows, ink outlines on every shape, and animation held "on twos" (12 poses a
second), so your 3D reads like hand-drawn animation.

<p align="center"><img src="docs/lineup.gif" width="420" alt="Ninjas, a mech, a dragon and a kart in the cel-toon style"></p>

## Before / after

Ask Claude for a 3D game from scratch and you usually get the left. With this skill, the same
game comes out like the right.

<p align="center"><img src="docs/before-after.jpg" width="640" alt="Default three.js look next to the cel-toon look"></p>

## Any model, any world

The style doesn't depend on a palette or a character type. These were all built with the skill's
kit and rig:

<p align="center"><img src="docs/showcase.jpg" width="820" alt="A ninja duel, a mech, a dragon and a kart"></p>

## What's in it

- **Shading**: three hard light bands, the shadow band painted a cool colour (not grey), a crisp
  stepped rim light, and day / golden-hour / night lighting presets.
- **Outlines**: an ink hull around every Kit part, an outline shell for imported (GLTF) models,
  skinned or not, and an optional depth-edge pass for inner lines.
- **Movement on twos**: a 9-bone rig and poses that change 12 times a second while positions stay
  smooth. Includes idle, walk to run, jump, crawl, dance, cheer, wave, sad and attack poses, plus
  how to write your own.
- **Models**: `Kit`, a tiny low-poly modelling kit (boxes, cylinders, balls, tori with outlines and
  vertex colours) and a chunky example humanoid with switches for build, anime eyes, hair, hats,
  capes and more. `toonify(gltf.scene)` gives any imported model the look.
- **A starter project**: a small three.js scene with everything wired up, so Claude starts from a
  working base.

## Install

**Claude Code**: clone it into your skills folder:

```bash
git clone https://github.com/Jasbenben/cel-toon-3d ~/.claude/skills/cel-toon-3d
```

**Claude app (claude.ai / desktop)**: download `cel-toon-3d.skill` from the
[latest release](https://github.com/Jasbenben/cel-toon-3d/releases/latest) and add it in
Settings → Capabilities → Skills.

## Use it

Just ask, for example:

- "Make a three.js game in the cel-toon style: a ninja duel on a rooftop."
- "Give my game's characters the cel-toon shading and on-twos animation."
- "Make this GLTF model match the cel-toon look."

Claude copies the starter, builds your world with the kit and rig, and keeps the shading and
movement rules from `SKILL.md`.

## Files

| Path | What it is |
| --- | --- |
| `SKILL.md` | The instructions Claude follows |
| `references/` | Shading numbers, animation recipes, modelling guide |
| `assets/starter/` | The starter project (`npm install`, `npm run dev`) |

## Licence

MIT. Use it in anything, commercial included.
