# Brief: the MCP tower, its plaza and mesa, as a game-ready glTF model

You are building one 3D model for a browser game (Three.js, WebGL2). It is a set
piece seen from light cycles on the ground and from aircraft. Work only inside
this folder. Do not read or write anything outside it. Do not use the network.

## Reference

`reference/film-*.jpg` are frames from the 1982 film, at the end where the hero
reaches the Master Control Program. The number in each name is the time in
seconds. What they show, from the outside in:

1. **The mesa** (4845, 4850, 4855): a huge truncated cone, wider at the bottom,
   rising from a dark sea. Its sides are densely **fluted**: hundreds of thin
   vertical ribs and grooves of varying width, catching light unevenly. The top rim
   is **crenellated**: low rectangular merlons spaced around the edge.
2. **The plaza** (4865, 4875, 5134, 5135, 5233, 5247): the flat top of the mesa.
   Dark blue slabs separated by thin **red lines** that curve outwards from the
   tower like a spiral, crossing each other. They form a net of curved cells
   (see 5233 and 5247 from above, and 5135 at an angle). The lines are emissive red;
   the slabs are matte, dark blue-grey.
3. **The plinth** (4955, 5239, 4865): the tower stands on a low, wide, stepped
   cone. Its sloping sides are striped with alternating pale and dark radial bands
   (stairs or ribs); figures walk up it (they are 1.8 m tall: use them for scale).
   Where the plinth meets the tower is a ring of small, bright, vertical light slots.
4. **The tower** (4865, 4875, 5134, 5135, 5229, 5241, 4955): a squat cylinder,
   roughly as tall as it is wide, made of **overlapping vertical fins and pointed
   panels**, like a cluster of upright blades: some tips point up, some down, giving
   a jagged crown at the top and skirt at the bottom (5241 is the clearest). A
   narrower drum with horizontal rings sits on top.
5. **The beam** (4865, 4875, 5134, 5135, 5229): a column of light rising from the
   top drum, straight up and out of frame. White core with red/orange edges; a thin
   solid pole runs up its centre (5229, 5233, 5247).

Colours are the film's: dark navy and blue-grey surfaces, pale blue-white edges
and highlights, red emissive lines, black sky. Flat, graphic, no texture noise.

## Scale (meters; adjust from the references where they disagree)

- Tower fin cluster: about 80 m across and 70 m tall; top drum about 40 m across.
- Plinth: about 140 m across at its base, 15 m tall.
- Beam: about 12 m across, 1,500 m tall. Pole: about 3 m across.
- Plaza: radius about 600 m.
- Mesa: top radius = plaza radius, bottom radius about 900 m, 400 m tall
  (the plaza is 400 m above the mesa's base).

## Output

- `build_mcp_tower.py`: a Blender 4.2 Python script that builds everything
  procedurally from the start (empty scene) and exports the model. It must be
  deterministic (fixed random seeds) and runnable as
  `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_mcp_tower.py`.
- `mcp_tower.glb`: the export. Requirements:
  - Units meters; +Y up (the glTF exporter's default conversion).
  - Origin at the centre of the plaza, at plaza level (the mesa extends below y=0).
  - Separate named nodes: `MCP_Mesa`, `MCP_Plaza`, `MCP_Plaza_Lines`,
    `MCP_Plinth`, `MCP_Tower`, `MCP_Beam`, `MCP_Beam_Pole`.
  - Materials: Principled BSDF only (exports as glTF metallic-roughness), named
    `MCP_Surface_Dark`, `MCP_Surface_Mid`, `MCP_Edge_Light`, `MCP_Line_Red`
    (emissive), `MCP_Beam_Core` (emissive), `MCP_Beam_Glow` (emissive,
    alpha-blended), `MCP_Slot_Light` (emissive). No image textures.
  - Flat shading on hard surfaces (split normals at hard edges).
  - Under 80,000 triangles in total, file under 6 MB. Do not apply Draco.
  - The plaza's red lines are geometry: thin flat strips (about 1.2 m wide) lying
    1–2 cm above the plaza, following curved spiral paths as in the film.
- `renders/*.png`: preview renders (Blender EEVEE, 1280×720, black world), with
  cameras matching these references as closely as you can: `film-4875`
  (wide, from the plaza), `film-4955` (ground level at the plinth), `film-5135`
  (elevated angle), `film-5247` (from above) and `film-4850` (the mesa wall from
  below). Name them after the reference, e.g. `renders/match-4875.png`.
- `NOTES.md`: a short list of what you built, the measured triangle count, file size,
  and the bounding box of each node, plus anything you could not match.

Compare your renders with the references and refine until the silhouette and
proportions match: the jagged fin crown of the tower, the striped stepped plinth,
the spiral net of red lines and the fluted crenellated mesa matter most.
