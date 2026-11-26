# Shading reference

All of this is set in `assets/starter/src/toon/shading.js`. Read this before changing a value.

## Contents
1. Bands
2. Painted shadows
3. Rim light
4. Outlines
5. Light presets
6. Camera and scale
7. Performance

## 1. Bands

`gradientMap()` is a 3-texel texture `[92, 168, 255]` with nearest filtering, used by
`MeshToonMaterial`, so lighting lands in three flat steps (shadow / mid / lit).

- 2 texels (`[110, 255]`) gives harder, poster-like light. 4 or more starts to look soft and 3D.
- Smooth shading inside a band comes only from vertex-colour jitter (Kit `jitter`, 0.025 on
  characters, 0.04–0.06 on props): a few percent of variation per face, so big flat areas don't
  look plastic. Keep it small.
- `flat: true` on a Kit part gives faceted normals (each face one band). Use it on boxes and
  4-sided torsos for a chunky look. Leave it off on balls and limbs so the bands wrap round.

## 2. Painted shadows

In ink-and-paint animation, shadow areas are painted a darker, cooler version of the colour,
not a grey multiply. The shader measures how lit each pixel is relative to its own colour
(`shade`). Below about 0.55–0.6 it mixes toward `colour × shadowTint × 1.7`, with a hard edge.

- `shared.shadowTint`: a blue/violet works with most palettes. Day `#5b6bb5`, golden hour
  `#6a5aa0`, night `#3a4a8a`.
- `shared.shadowStrength`: 0.55. Use 0 for plain toon shading, and up to 0.8 for a strongly painted look.
- Cast shadows (PCF, 2048 map) land on the same bands. Keep `shadow.bias −0.0006` and `normalBias
  0.035` to avoid acne on the low-poly shapes.

## 3. Rim light

`1 − dot(normal, view)` stepped at 0.66, times `rimStrength` (0.2–0.3), adds a thin bright edge
on the side facing away from the camera. It's stepped on purpose: a smooth Fresnel would look
like CG. Its colour follows the mood (white by day, warm at golden hour, cool blue at night).

## 4. Outlines

- **Kit hulls**: each part gets a copy grown by the ink width on every side, rendered back faces only
  in `INK`, and merged into one outline mesh per model (skinned to the same bones for characters).
- Widths: characters 0.034 · eyes 0.018 · trims 0.012–0.02 · props 0.045 · ground slabs 0.08 ·
  big bosses 0.06 · pupils, decals and glowing parts 0.
- **Imported models**: `inkShellMaterial(t)` pushes vertices out along their normals (skinned or
  not). Use t ≈ 2% of model height. Hard-edged models with split normals can show small gaps at
  corners; `EdgePass` hides most of them.
- **EdgePass**: inverse-depth Laplacian, threshold 0.035–0.09, fading out between 45 and 110 units.
  It draws creases, overlaps and far silhouettes in `INK` at strength 0.85, and changes no colours.
- `INK = #1b1722`. Tint it toward the scene (warm brown for storybook worlds, deep navy for
  sci-fi), but keep it very dark.

## 5. Light presets (`LIGHT_PRESETS`)

| Field | Meaning |
| --- | --- |
| top / horizon / bottom | Sky gradient (also sets the mood of the whole frame) |
| hemiSky / hemiGround / hemi | Fill light from above / bounce from below / intensity 1.4–2.2. Most of the light, so keep it strong |
| sun / sunI / dir | Key light colour, intensity 1.6–3, direction |
| fog / fogD | Fog ≈ horizon colour, density 0.008–0.016 |
| rim / rimS | Rim colour and strength |
| shadow | Painted shadow tint |

Make a new mood by choosing the sky first, then a hemisphere pair that matches the sky (above) and the
ground colour (below), a sun that's warmer than the fill, and a shadow tint that's its complement.

## 6. Camera and scale

1 unit ≈ 1 m. Characters ~1.9 tall. First person: FOV 78–80. Third person: 55–70, with the camera
2.5–3.5 up and 6–8 back, looking at chest height. Portraits and menus: about 52.

## 7. Performance

`Quality`: level 2 = edge pass + shadows (pixel ratio ≤ 1.5), level 1 = edge pass (≤ 1.25),
level 0 = plain render (≤ 1). It steps down when the median frame over 150 frames is above 23 ms.
Kit merges each model into two draw calls (body + outline), so scenes can hold many props.
