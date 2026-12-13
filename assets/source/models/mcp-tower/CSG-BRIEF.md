# Brief: the MCP tower body as analytic CSG for a ray caster

You built a polygon model of the MCP tower, plaza, mesa and beam earlier
(`context/build_mcp_tower.py`, embedded in `context/mcp_tower.glb.js`). The game
will now draw the **tower body** (the dark blue fin cluster and its top drum: your
`MCP_Tower` node, y ≈ 15 to 80 m) with an analytic ray caster instead of
triangles, as it already draws a light cycle. Everything else stays a polygon model.

Your job: describe the tower body as constructive solid geometry in
`mcp-tower-model.js`, and refine it against the film frames until it matches.

Work only inside this folder; do not try to read or write anything outside it.

## Two ground rules

1. **Keep it simple.** Aim for a clean, graphic shape that reads like the film
   (bold silhouette, a few large planes), not a detailed one. Fewer primitives is
   better: if a detail does not show from the film's camera distances, leave it out.
2. **Design one piece and repeat it.** The fin cluster is the same piece (or a
   small set of pieces, e.g. one tall fin and one short) repeated around the axis.
   Design that one module once, as a function, and place copies by rotating it
   evenly around the Y axis (`transformed(module(), rotateY(i * 2π / N))`, as the
   starter does). The drum is a few stacked cylinders. Choose N and the module's
   proportions from the frames.

## The format

`mcp-tower-model.js` (a starter is there: replace it) exports:

- `towerParts`: an array of parts `{name, material, shape, bounds}`.
  - `shape` is built with the primitives and Booleans in `csg/csg-shapes.js`
    (read its header): sphere/ellipsoid, cylinder or truncated cone between two
    points, box, half-space plane, extruded polygon prism (≤ 9 points), torus;
    `union`, `intersection`, `difference`; `transformed(shape, matrix)`.
  - `bounds`: set it with `boundsOf(part.shape)` (or by hand). Rays that miss a
    part's box skip it, so **keep parts compact**: one fin per part, not all fins
    in one part.
  - Limits per part: at most **32 primitives**, and a ray may cross at most 80
    surfaces within one part.
- `TOWER_BOUNDS`: a box around the whole body.
- `TOWER_MATERIALS`: linear RGB colours by material number (1, 2, …); an
  `emissive` colour makes a material glow.

Coordinates: meters, +Y up, the tower's axis is the Y axis, plaza level y = 0.
The plinth (polygon, not yours) ends at y ≈ 15.4; the body sits on it. Match the
old `MCP_Tower` footprint (≈ 80 m across) so it still fits the plinth and beam.

How it is drawn: `csg/csg-compile.js` turns each part into GLSL; the kernel
(`csg/csg-ray-kernel.js`) finds exact surface crossings (no ray marching).
Shading in `render.js` is the game's lights with the key light's shadows cast by
the tower itself. You may edit `render.js` (e.g. add a view), but the game will
use its own shading: keep the look in the geometry and materials.

## Rendering

`./render.sh VIEW OUT.png [csg|mesh|both]` renders with the GPU in headless Chrome
(about a second). Views `4875`, `4955`, `5135`, `5247` use the cameras you matched
to `reference/film-<n>.jpg`; also `5241`, `front`, `side`, `top`, `close`.
`mesh` shows your old polygon tower for comparison; `both` overlays it as a red
wireframe. Shader or script errors print in the output and appear in red text in
the image. The title line `READY <view> <ms>` gives the GPU time for one frame.

## What to match

The film frames in `reference/` (5241 is the clearest of the fins; 4955 and 5135
show the drum and the fin crown). The tower is a squat cylinder of **overlapping
vertical fins and pointed or rounded panels**: some tips point up, some down,
giving a jagged crown at the top and a skirt at the bottom. A narrower drum with
horizontal rings sits on top, around the beam's base. Get the silhouette, the
fin rhythm and the crown right first; then the panel layering and edge highlights
(an `Edge_Light` material on fin edges reads like the film's pale edges).

Performance matters: at 1280×720 the `close` view should stay well under 10 ms
per frame on this Mac. Prefer exact shapes (cylinders, cones, prisms, planes) over
many small boxes, and keep each part's bounds tight.

## Deliver

- `mcp-tower-model.js`, final.
- `renders/` with `csg-<view>.png` for 4875, 4955, 5135, 5247, 5241 and close,
  plus side-by-side comparisons with the film frames if useful.
- `NOTES.md`: parts and primitive counts, frame times per view, what matches the
  film and what does not.
