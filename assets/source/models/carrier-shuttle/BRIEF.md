# Brief: the carrier's shuttle, as a low-poly model

The game (Three.js, WebGL2) is set on the 1982 film's Game Grid. Late in the film
a small shuttle leaves the commander's carrier, flies over the rim of the MCP's
mesa, crosses the plaza and lands near the MCP's tower. Build that shuttle as a
3D model.

Work only inside this folder; do not try to read or write anything outside it.
Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` and works
here with the GPU (EEVEE renders).

## Ground rules

1. **Simple and accurate.** The shuttle is a hard-edged, faceted box: flat
   panels, chamfered corners, a few raised strips and recessed slots. Model each
   surface as the fewest flat faces that give its outline: no bevels, no
   subdivision, no detail the frames do not show. Target **under 1,500
   triangles**; fewer is better.
2. **Symmetry.** The craft looks mirror-symmetric left to right. Model one half
   and mirror it; reuse any repeated piece (the strips on the roof and sides).
3. **Markings are materials, not geometry.** Thin lit lines (the green edge line
   in the 1:20:40–41 close-ups) get their own emissive material rather than thin
   modelled strips, unless they visibly stand proud of the surface.

## Reference

`reference/film-<time>.jpg` are frames named by time in the film;
`reference/sequence-*.jpg` are contact sheets of every second from 1:19:35 to
1:21:34 (the number on each still is the time in seconds).

- **1:20:40.5–1:20:42, the key views**: close three-quarter views from above
  and behind: the main box, the chamfered front, the roof strips, the side panel
  with the green edge line, the slots.
- 1:20:43: side view against the horizon, beside the mesa.
- 1:20:54: small, crossing over the mesa's rim.
- 1:20:56–1:21:00: seen from straight above, descending to the plaza's red
  paths: the best views of its plan shape (a T or anvil shape from above, with
  a dark band across it).
- 1:21:01.5–1:21:05: dark silhouettes against the plaza and beside the tower.
- 1:21:27.5–1:21:29: the carrier it came from (context only; do not model it).

Work out the shape from all of these together; where views disagree, favour the
close-ups. Say in NOTES.md what you could see and what you had to guess (for
example the underside).

Scale: use the tower in 1:21:05 to size it. The tower body is about 81 m across
and its plinth 140 m across. Give your estimate of the shuttle's length in
NOTES.md and how you got it.

## Output

- `build_shuttle.py`: builds the model procedurally and deterministically
  (`Blender -b --factory-startup -P build_shuttle.py`, or plain Python writing
  glTF directly) and renders the previews.
- `shuttle.glb`: meters, +Y up, origin at the centre of its underside, nose
  towards −Z. One node `Shuttle`. Materials: `Shuttle_Hull` (the pale grey-white
  body), `Shuttle_Dark` (dark bands and recesses), `Shuttle_Trim` (lighter
  strips), `Shuttle_Line` (emissive green line). Flat shading, no textures.
- `renders/match-<time>.png`: EEVEE previews at 1280×720 with cameras matched to
  01h20m40.5s, 01h20m42.0s, 01h20m43.0s and 01h20m59.0s, plus three orthographic
  views (`top.png`, `side.png`, `front.png`). A dark blue-violet backdrop like
  the film's is fine.
- `NOTES.md`: triangle count, dimensions, what matches the film and what you
  invented.
