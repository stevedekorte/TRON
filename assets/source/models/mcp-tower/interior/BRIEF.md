# Brief: the inside of the MCP tower, as a drivable game space

The game (Three.js, WebGL2) now places the MCP tower you built earlier in the
courtyard at the centre of a large maze (`game/*.png` are screenshots from the
game). The player drives a tank. The goal of the level is the tower's beam:
the player must **drive into the tower and stop in the beam** where it reaches
the floor. Design the opening and the interior that make that possible.

Work only inside this folder; do not try to read or write anything outside it.
Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` and works
here with the GPU (EEVEE renders). `./render.sh VIEW OUT.png` renders the
ray-cast tower body with headless Chrome (see `render.js`; extend it with new
views and with the polygon interior).

## What exists

- `mcp-tower-model.js`: the tower body as CSG (one fin module repeated 16
  times), compiled to GLSL by `csg/csg-compile.js` and ray-cast
  (`context/mcp-tower-raycast.js`). `TOWER-CSG-NOTES.md` explains it.
- `context/mcp_tower.glb`: the polygon model. The game uses only its
  `MCP_Plinth` (round plinth, 70 m radius, 15.4 m tall, with a ramp on +Z
  descending from y = 15.4 at z = 25 to the ground at z = 70),
  `MCP_Tower` (polygon version of the body, for low-power devices), `MCP_Beam`
  and `MCP_Beam_Pole` (the beam, from y = 62 upwards). Not the mesa or plaza.
- Frame: metres, +Y up, the courtyard floor at y = 0, the tower axis at the
  origin, the ramp and entrance facing +Z (towards where the player arrives).

## Game constraints (these are hard)

- **The tank only drives on flat ground at y = 0.** It cannot climb ramps or
  change level. So the way in is at ground level: an opening in the plinth
  (for example a portal under or beside the ramp, or through the plinth wall)
  leading into a chamber inside the plinth, under the tower.
- The tank is about 9 m long and 7 m wide (collision radius 3.5 m). Every
  passage must be **at least 20 m wide and 10 m high**, with gentle turns,
  so a player can drive in without scraping walls.
- **The beam comes down to the floor** inside the chamber, on the tower's axis
  or wherever your design puts it, as a vertical column of about 7 m radius
  around which the tank can drive and in which it can stop. Say where its
  centre is (x, z).
- Collision is 2D: the game needs the **solid parts at ground level as
  convex polygons in plan view** (x, z in metres). Avoid very thin, sliver-like
  pieces; quads and wedges are ideal.
- Keep the exterior silhouette of the tower and plinth as it is, apart from
  the opening(s) you add.

## Design

Design an **original** interior in the style of the exterior: hard-edged,
flat-shaded architecture of the same dark blue-violet surfaces with pale edge
highlights and a few slot lights, a vaulted or stepped chamber, and the bore
of the tower opening above it so the beam visibly drops from high in the
tower into the chamber. **Architecture only: no figures, faces, characters or
creatures of any kind.** Keep it simple and low in polygons (no bevels or
subdivision; under 6,000 triangles for the interior), with patterns as
materials rather than geometry. If changing the ray-cast body (for example to
open its bore downwards) is the cleanest way to show the beam's path, do it in
`mcp-tower-model.js` and keep it within the CSG limits in TOWER-CSG-NOTES.md.

## Output

- `build_interior.py` (Blender, deterministic) producing `mcp_interior.glb`:
  the new plinth with its opening(s) and the interior, replacing
  `MCP_Plinth` (node `MCP_Plinth`; keep the material names of the existing
  model where they fit, add `MCP_Interior_*` materials where needed). Same
  frame as above.
- `mcp-tower-model.js`, only if you changed the body.
- `collision.json`: `{"solids": [[[x,z],...], ...], "beam": {"x":..,"z":..,
  "radius": 7}, "entrance": {"x":..,"z":.., "width":..}}`: the convex solid
  pieces at ground level (everything the tank must not pass through,
  including the plinth's outer wall), the beam's floor position, and the
  entrance.
- `renders/`: views at 1280×720 from the courtyard showing the opening
  (from about 150 m away at tank eye height, 3 m), driving in (just inside
  the opening), inside the chamber looking at the beam, looking up the
  beam's path, and a plan view with the collision solids drawn over it.
- `NOTES.md`: the layout, dimensions, triangle count, and what you chose.
