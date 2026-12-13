# Brief: the Recognizer canyon, as a low-poly model

The game (Three.js, WebGL2) recreates the 1982 film's Game Grid. In the film, Flynn
takes control of a Recognizer (a huge flying arch-shaped craft) and flies it
through the canyons of the Grid. Build a good stretch of that canyon as a 3D model
a Recognizer can fly through.

Work only inside this folder; do not try to read or write anything outside it.
Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` and works
here with the GPU (EEVEE renders).

## Ground rules

1. **As few polygons as possible while staying accurate.** The film's canyon is
   simple geometry: flat floors, tall flat walls, ledges, slabs, a round pit. Model
   each surface as the fewest flat faces that give its exact outline; no bevels,
   no subdivision, no detail the frames do not show. A long wall face is one quad.
   Target **under 6,000 triangles** in total; fewer is better.
2. **Patterns are materials, not geometry.** The thin vertical lines on the walls
   (panel joints) are drawn by the game's shaders: give those faces a named
   material and say in NOTES.md how far apart the lines are, rather than modelling
   them.
3. **Reuse.** Model a repeating wall section once and repeat it; mirror one side
   of the canyon for the other where the film's two sides match.

## Reference

`reference/film-<time>.jpg` are frames (named by time in the film, e.g.
`00h57m20.0s`); `reference/sequence-*.jpg` are contact sheets of every second.

- **0:57:12–0:57:23 and 0:57:35–0:57:38, the key part.** The Recognizer flies
  low over a plain of raised rectangular slabs (57:12–14), then into a **long,
  straight, narrow canyon**: tall flat walls on both sides with vertical panel
  lines and a few vertical recesses, a flat floor with raised walkways or ledges
  along the walls, a dark sky above. It comes down the canyon towards the camera
  (57:18–57:22, 57:36–57:38).
- 0:54:29–0:54:43: wreckage in a dark canyon between tall walls; the Recognizer
  rises out of it (the wreckage itself is not needed, only the space).
- 0:55:08–0:55:12: a **round walled pit** (a short cylinder of wall around a
  sunken floor) and walls around it.
- 0:55:28–0:55:29: a long wall with vertical panel lines and a ledge at its foot.

Build the long straight canyon in full, entered from the slab plain. If the
round pit and the 54:29 canyon fit as connected spaces before it, add them and
join them simply; say in NOTES.md what you joined and what you invented.

Scale: the Recognizer is about 15 m tall and 18.4 m wide (its arch spans about
18 m). Use it in the frames to size the canyon; the canyon must be wide and tall
enough for it to fly through with room to spare.

## Output

- `build_recognizer_canyon.py`: builds the model procedurally and deterministically
  (`Blender -b --factory-startup -P build_recognizer_canyon.py`, or plain Python
  writing glTF directly) and renders the previews.
- `recognizer_canyon.glb`: meters, +Y up, origin on the floor where the
  Recognizer enters from the slab plain, flying towards −Z. Named nodes per space
  (e.g. `RCanyon_SlabPlain`, `RCanyon_Canyon`, `RCanyon_Pit`). Materials:
  `RCanyon_Wall`, `RCanyon_PanelWall` (faces with the vertical lines),
  `RCanyon_Top` (upper faces), `RCanyon_Floor`, `RCanyon_Ledge`. Flat shading, no
  textures, under 6,000 triangles.
- `renders/match-<time>.png`: EEVEE previews at 1280×720 with cameras matched to
  at least 00h57m13.0s, 00h57m16.0s, 00h57m20.0s, 00h57m36.0s and (if you built
  them) 00h55m09.0s and 00h55m28.0s, plus `renders/plan.png`, a top-down view.
  Put a simple box 18 m wide and 15 m tall where the Recognizer is, for scale
  (preview only, not in the glb).
- `NOTES.md`: the layout with the plan, triangle count per node, the dimensions of
  the canyon, what matches the film and what you invented.
