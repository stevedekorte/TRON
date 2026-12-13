# Brief: refit the carrier's shuttle to its dock in the carrier

You built the carrier's shuttle earlier (`previous/`: `build_shuttle.py`,
`shuttle.glb`, `NOTES.md`, `renders/`). It is now in the game, docked in the
carrier. Your size estimate came from the tower shot, and the model turns out
to be the wrong size for its dock. Simply scaling it uniformly would not fit
the dock and the film both. **Revise the model so that it fits the dock
properly and still matches the film frames.** Adjust the proportions where the
frames allow it, rather than only scaling it.

Work only inside this folder; do not try to read or write anything outside it.
Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` and works
here with the GPU (EEVEE renders).

## The dock (hard constraints)

`carrier/tron_1982_carrier.glb` is the carrier model the game uses. Its frame:
metres, +Y up. Use it as is: no recentring and no scaling. The dock is a
green-framed slot high on the +X side face of the superstructure (the tall
block at the centre of the ring, x −144.4 to −103.4). See
`carrier/game-superstructure.png` and `carrier/game-slot-original-inset.png`.

- **Green frame** (node `mesh_1_3`, a flat outline in the plane x = −105.3):
  z 116.5 to 124.5 and y 229.1 to 232.6, so **8.0 m wide and 3.5 m high**.
- **The model's stand-in for the docked shuttle** (nodes `mesh_1`, `mesh_1_1`,
  `mesh_1_2`): the lighter inset block inside the frame. Its bounds are
  x −113.3 to −103.9 (9.4 m deep, mouth at x = −103.9), y 228.5 to 233.3
  (4.8 m high) and z 115.2 to 125.8 (10.6 m wide). The game hides these nodes
  and puts your shuttle in their place. `carrier/game-slot-inset-hidden.png`
  shows the slot with them hidden.
- **Docking**: the shuttle backs in tail-first. Its open front, the broad end
  with the green threshold, faces out of the slot as the carrier's control-room
  window. The front end should fill the green frame, as the docked shuttle does
  in the film: the green edges lie along the shuttle's edges.
  - Its outline seen from +X should match the 8.0 × 3.5 m frame. Allow a few
    centimetres of clearance.
  - Behind the front, no part may show through the superstructure's outer
    faces anywhere around the slot.
  - The stand-in's volume, 10.6 × 4.8 m and 9.4 m deep, is a safe envelope for
    the docked part.
  - Check the fit in Blender: import the carrier, hide the three stand-in
    nodes, place your shuttle docked and look from outside.
- Then it leaves nose first along +X.

## The film (match it as before)

`reference/` has the earlier frames plus new ones of the dock:

- 1:20:10 and 1:20:26.5: the superstructure, with the green-framed slot and
  the docked shuttle's front in it.
- 1:20:22: a close-up of the docked front. Ignore the figure; model no figures
  or characters.
- 1:20:26.5–1:20:29.5: it leaves the slot and flies off.
- 1:20:37: on its open deck.

Use these with the flight shots (1:20:40.5–1:21:05) to set the proportions:
front width to height, length, and the plan shape. Where the dock constraint
and your earlier estimate disagree, the dock wins on overall size. Let the
frames decide the proportions within it. Keep the earlier ground rules: hard
edges, fewest flat faces, mirror symmetry, markings as materials (keep the
same four material names), under 1,500 triangles.

## Output

- `build_shuttle.py` and `shuttle.glb`, same conventions as before:
  - one node `Shuttle`;
  - metres at the **final in-game size**, used at scale 1;
  - +Y up, nose towards −Z;
  - origin at the centre of its underside.
- In `NOTES.md`:
  - the new dimensions;
  - the **docked pose in the carrier's frame**: the position of the shuttle's
    origin and its yaw about Y (for example, yaw −90° turns the nose to +X);
  - what changed from the previous model and why.
- `renders/` at 1280×720:
  - the shuttle docked in the carrier, seen from outside: from about 30 m, and
    from the angle of 1:20:26.5;
  - the matched views of 1:20:40.5, 1:20:42, 1:20:43 and 1:20:59, as before;
  - the three orthographic views.
