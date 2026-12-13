# Brief: the beam's nexus and the ring of shield plates in the MCP chamber

You built the chamber under the MCP tower earlier (`previous/`: `build_interior.py`, `mcp_interior.glb`, `NOTES.md`, `collision.json`, renders). It is in the game now (`context/mcp_tower_game.glb` is the game's merged tower model; `game/*.png` are in-game screenshots). The beam currently comes down to the chamber floor as a straight column onto a stop circle.

Add two things, matching the film's finale and fitting the game:

1. **The nexus.** In the film the beam comes down as a fluted column that narrows to a single point. Below that point it fans out again towards the floor: two cones meeting tip to tip, like an hourglass of light rays.
   - Frames: `reference/film-01h24m44.0s.jpg` (red), `film-01h26m44.0s.jpg`–`film-01h26m46.0s.jpg` (blue-white), `film-01h26m35.0s.jpg`–`film-01h26m38.0s.jpg`.
2. **The ring of shield plates.** A ring of tall, slightly curved rectangular plates with narrow gaps between them circles the beam at the nexus.
   - Frames: `film-01h24m49.0s.jpg`, `film-01h24m45.0s.jpg`, `film-01h24m50.0s.jpg`, and `film-01h26m33.0s.jpg`–`film-01h26m34.0s.jpg`, where the plates are moving apart.

**Architecture only.** Ignore the figures in these frames, and model no figures, faces or characters of any kind. The MCP's face is not part of this.

Work only inside this folder; do not try to read or write anything outside it. Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` and works here with the GPU (EEVEE renders). `./render.sh` renders the ray-cast tower body with headless Chrome, as before.

## Fixed dimensions (the game's code is written against these)

Same frame as before: metres, +Y up, chamber floor at y = 0, tower axis at the origin, gate towards +Z.

- **Nexus point** at **(0, 3.0, 0)**: the tank's gun fires level at about this height.
  - **Upper cone:** from the point up to the beam's full radius, **7 m**, at the chamber ceiling (about y = 10.5), joining the existing column above.
  - **Lower cone:** from the point down to radius 7 m at the floor.
  - Both fluted: the rays as facets or stripes, as in the film.
  - It replaces the straight column below the ceiling, which is part of your `MCP_Plinth` build. Keep the stop circle on the floor if it still reads well under the lower cone; otherwise simplify it.
- **Shield ring:** **12 plates** around the axis.
  - Each is an arc segment of **24°** with **6° gaps** between plates.
  - Inner radius **11.0 m**, thickness **0.6 m**, from **y = 0.6 to y = 8.6**.
  - Plate 00 is centred on +Z (the gate). Plates are numbered anticlockwise seen from above, every 30°.
  - Slightly curved, as in the film: the arc itself, or a few flat facets per plate.

These clearances are why the numbers are fixed: the beam's glow is 7 m, and tanks circle the chamber at 17 m (radius 3.5 m).

## Structure (important)

The game rotates the ring and removes single plates, so:

- **Node `MCP_Nexus`:** the two cones, separate from `MCP_Plinth`.
  - It includes an empty node **`MCP_Nexus_Point`** at (0, 3.0, 0), for the game's aim and hits.
- **Node `MCP_Shield`:** at the origin, no rotation. The game spins it about Y.
  - Its children are **`MCP_Shield_Plate_00` … `MCP_Shield_Plate_11`**.
  - Each child's **origin is at its plate's centre** (radius 11.3 m, y = 4.6), rotated to face outwards, so the game can knock a plate away on its own.
  - All 12 share one mesh.
- **`MCP_Plinth`:** your chamber, minus the straight column below the ceiling.

Materials:
- the existing `MCP_Interior_*` and `MCP_Beam_*` names where they fit;
- `MCP_Nexus_Rays` for the cones: emissive, the beam's warm white-orange, the facets as material bands;
- `MCP_Shield_Plate` for the plates: in the film they are pale lilac-white, lit from the beam, with darker edges; flat-shaded.

Fewest flat faces, patterns as materials, under 3,000 triangles for the nexus and shield together.

## Output

- `build_interior.py` (deterministic) producing `mcp_interior.glb` with the three nodes `MCP_Plinth`, `MCP_Nexus` and `MCP_Shield` (with its 12 plates), in the same frame as before.
- `NOTES.md`:
  - the dimensions and node structure;
  - the triangle counts;
  - what you took from which frame.
- `renders/` at 1280×720:
  - in the chamber from the gate (tank eye height, 3 m), looking at the ring and the nexus;
  - close, at the nexus point through a gap between plates;
  - a low view looking up the upper cone;
  - the ring with two plates removed and rotated 45°, to show that the structure works;
  - a plan view.
