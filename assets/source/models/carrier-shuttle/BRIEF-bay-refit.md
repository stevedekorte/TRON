# Brief: refit the shuttle to the whole bay, with its underside groove on the bay floor's groove

Your last refit is in `previous/`: the model, the build script, `NOTES.md`, the
earlier brief and the renders. It fitted the shuttle's front to the small inner
green frame (`mesh_1_3`, 8.0 × 3.5 m). In the game that looks **too small**
(`carrier/game-refit1-docked-too-small.png`). The shuttle should fill the
**whole bay**: the larger recess in the superstructure's +X face, bounded by
the outer green border. `carrier/game-bay-empty.png` shows the bay with the
stand-in and the inner frame hidden, which is how the game shows it.

**The fit the owner wants:** the bay floor has a groove, the stepped channel
running in along the middle of the floor. The **groove along the bottom of the
shuttle should sit in or on that groove**, so the shuttle is keyed into its
bay. Its sides and top should fill the bay's opening sensibly.

Work only inside this folder; do not try to read or write anything outside it.
Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` and works
here with the GPU (EEVEE renders).

## The bay (measure it yourself)

Use `carrier/tron_1982_carrier.glb` unscaled, in its own frame: metres, +Y up.
Hide the stand-in nodes `mesh_1`, `mesh_1_1`, `mesh_1_2` and `mesh_1_3`; the
game hides all four. Then measure the bay from the superstructure's geometry:

- the opening's width and height at the outer face;
- its depth;
- the floor level;
- the floor groove's position, width, depth and profile;
- any lips or side blocks that the shuttle must clear.

The outer green border is roughly z 113 to 128 and y 228 to 233.6 at the face
near x ≈ −104. Treat those numbers as a guide only, and report what you
measure in NOTES.md.

## Constraints

- **Docking:** tail-first, with the open front (the broad end with the green
  threshold) facing out of the bay (+X) as the carrier's control-room window.
  It leaves nose-first along +X.
- **Underside:** the underside groove engages the floor groove. Match the
  groove's width and position on the shuttle to the bay's groove, and seat the
  hull on the floor or just above it.
- **Fit:** the shuttle fills the bay's opening with small clearances. No part
  may show through the superstructure's outer faces. Parts hidden inside the
  wall are fine, but it must be able to slide straight out along +X without
  passing through any exterior surface.
- **Film:** keep matching the film frames in `reference/`, as before. They are
  the docked views at 1:20:10, 1:20:22 (ignore the figure; no figures or
  characters) and 1:20:26.5–29.5, plus the flight shots. The bay sets the size
  and the groove's position. The frames set the proportions and shape within
  that. Adjust the proportions where the frames allow; do not just scale.
- Keep the earlier ground rules:
  - hard edges and the fewest flat faces;
  - mirror symmetry;
  - markings as materials, with the same four material names;
  - under 1,500 triangles.

## Output

Same as before:

- `build_shuttle.py` and `shuttle.glb`:
  - one node `Shuttle`;
  - metres at the final in-game size, used at scale 1;
  - +Y up, nose towards −Z;
  - origin at the centre of its underside.
- `NOTES.md`:
  - the bay measurements;
  - the new dimensions;
  - the docked pose in the carrier's frame: the position of the origin, and
    the yaw about Y;
  - how the grooves line up.
- `renders/` at 1280×720:
  - docked from about 30 m;
  - docked from the angle of 1:20:26.5;
  - a section or low view showing the grooves engaged;
  - the bay empty;
  - the four matched flight views;
  - the three orthographic views.
