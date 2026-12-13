# Brief: the canyon and cliff of the light-cycle escape, as a low-poly model

The game (Three.js, WebGL2) recreates the 1982 film's Game Grid. In the film, three
light cycles break out of the arena and race through the dark land outside, where
tanks chase them and fire down at them from a high plateau. Build that area as a
3D model the cycles can drive through.

Work only inside this folder; do not try to read or write anything outside it.
Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` and works
here with the GPU (EEVEE renders).

## Ground rules

1. **As few polygons as possible while staying accurate.** The film's geometry is
   simple: flat ground, vertical walls, slabs, ledges, rectangular notches. Model
   each surface as the fewest flat faces that give its exact outline; no bevels,
   no subdivisions, no decorative detail that is not in the frames. A long wall is
   one quad per face. Target **under 5,000 triangles** for the whole area; fewer
   is better.
2. **Patterns are materials, not geometry.** The gridded floors (2776–2797) and
   any lit stripes (2754) are drawn by the game's shaders: give those surfaces a
   named material instead of modelling lines.
3. **Reuse.** Where a piece repeats (the rectangular notches along the plateau
   rim, identical wall sections), build it once and repeat it.

## Reference

`reference/film-<seconds>.jpg` are frames of the sequence (the number is the time
in the film); `reference/sequence-*.jpg` are contact sheets of every second from
44:50 to 47:14 for continuity. What happens:

- 2690–2709: the cycles burst out through the arena wall and run down a corridor.
- 2744–2759: tanks wait in a dark canyon of tall vertical walls; a cycle passes
  between them (2754 has white floor stripes).
- 2766–2775: the cycles ride on dark open ground along the foot of a high wall;
  rectangular openings in the ground (2774).
- **2776–2797, the key scene:** seen from above, an L-shaped high plateau with a
  row of rectangular notches (dark slots) along its rim stands over a lower
  gridded floor. The cycles cross the plateau; tanks drive onto it and fire down.
- 2803–2822: the cycles ride along a V-shaped ledge (2803–2805), past the foot of
  a long wall (2808–2811), a sloped block (2817) and a long wall with slanted
  markings (2820–2822).

Work out from the frames one coherent layout that connects these spaces in the
order the cycles travel, with the key scene at its heart. Where the film cuts
between spaces without showing how they join, join them simply and say so.

Scale: a light cycle is 3.6 m long and about 1.2 m tall; a tank is about 9.4 m
long and 6.5 m wide. Use them in the frames to size walls, ledges and notches.
The cycles must fit: drivable floors at least 12 m wide.

## Output

- `build_canyon.py`: builds the whole model procedurally and deterministically,
  runnable as `Blender -b --factory-startup -P build_canyon.py` (or plain Python
  writing glTF directly, as you did before), and renders the previews.
- `canyon.glb`: meters, +Y up, origin where the cycles enter the area from the
  arena corridor, cycles travelling towards −Z at the start. Separate named nodes
  per space (e.g. `Canyon_Corridor`, `Canyon_TankCanyon`, `Canyon_Plateau`,
  `Canyon_GridFloor`, `Canyon_Ledge`, `Canyon_LongWall`). Materials:
  `Canyon_Wall`, `Canyon_Top` (upper faces of walls and plateaus),
  `Canyon_Floor`, `Canyon_GridFloor`, `Canyon_Notch` (the dark slots),
  `Canyon_Stripe` (emissive). Flat shading. No textures. Under 5,000 triangles.
- `renders/match-<seconds>.png`: EEVEE previews at 1280×720 with cameras matched
  to at least 2776, 2787, 2768, 2805 and 2820, plus `renders/plan.png`, a top-down
  view of the whole layout. Put a few simple boxes 3.6 m long where the cycles
  are, for scale (preview only, not in the glb).
- `NOTES.md`: the layout (with the plan), triangle count per node, the size of each
  space, what matches the film and what you had to invent.
