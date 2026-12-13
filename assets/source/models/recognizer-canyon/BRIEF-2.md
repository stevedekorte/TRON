# Follow-up: the real Recognizer in the previews

`vehicles/tron_1982_recognizer.glb` is the Recognizer model the game uses (two
materials: `Base`, the body, and `Light`, the eye). Do not change its geometry.

1. **Replace the blue scale boxes** in every preview render (`renders/match-*.png`,
   `renders/entry.png`) with this model, placed and posed as the Recognizer is in
   each film frame (hovering in the pit at 55:09, coming down the canyon at 57:20
   and 57:36, and so on). Scale it to the film's size (about 15 m tall, 18.4 m
   wide) and say in NOTES.md which scale factor you used. Where a frame shows no
   Recognizer, leave it out.
2. **Colour it like the film's Recognizer in these scenes**: study 54:43, 55:09,
   55:12, 57:20 and 57:36. It reads as a dark blue-grey body with bright, thin blue
   outlines along its edges and creases, and its eye/light in the scene's colour.
   Reproduce that look in the EEVEE renders (materials, plus an edge-line
   treatment such as Freestyle or a geometry-based edge material; your choice).
3. Write the look down in NOTES.md as values the game can use: body colour,
   edge-line colour and width (in pixels at 1280×720), and eye colour, all in
   linear RGB, plus how the edges were chosen (crease angle).
4. Optionally export `vehicles/recognizer_canyon_look.glb`, the same geometry with
   only the materials changed to that palette.

The Recognizer must **not** be added to `recognizer_canyon.glb`; the canyon model
stays architecture only. Keep the build deterministic and rerun it to regenerate
all previews.
