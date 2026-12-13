# MCP chamber · Nexus and shield

[Model](mcp_interior.glb) · [Gate](renders/gate.png) · [Through the gap](renders/gap.png) · [Looking up](renders/low.png) · [Two plates removed](renders/breach.png) · [Plan and section](renders/plan.png) · [Tank orbit](renders/orbit.png) · [Unshielded](renders/open.png)

The two cones meet at **(0, 3, 0)**. The gate view looks through the gap between plates 00 and 01 from 3 m above the floor. The [breach view](renders/breach.png) shows the opening after rotating the ring 45° and removing plates 10 and 11. All 12 plates are present in the GLB.

## Geometry and integration

Units are metres, +Y is up, the floor is at y = 0 and the gate is on +Z. Replace the previous plinth with the three scene roots below, all at identity. Keep the host tower, `MCP_Beam` and `MCP_Beam_Pole`.

| Node | Placement and use |
| --- | --- |
| `MCP_Plinth` | Original chamber, approach, floor inlay and shaft. The straight beam layers now start at y = 10.5. The outer fluted surface meets the upper cone at radius 7. |
| `MCP_Nexus` | One mesh with two 48-sided cones. The rims have radius 7 at y = 0 and y = 10.5. The original stop circle outlines the floor contact. |
| ↳ `MCP_Nexus_Point` | Empty child at (0, 3, 0), coincident with both tips. Use its world position for the game target. |
| `MCP_Shield` | Empty parent at the origin. Rotate about +Y to spin the ring independently of the beam. |
| ↳ `MCP_Shield_Plate_00` … `MCP_Shield_Plate_11` | Twelve direct children sharing one closed mesh and one material. Each origin lies at radius 11.3, y = 4.6 with local +Z facing outwards. |

Each plate spans **24°** in six flat 4° facets, with a **6°** gap to the next plate. The inner and outer radii are 11.0 and 11.6, giving 0.6 thickness. The bottom is at y = 0.6 and the top at y = 8.6. The centres advance anticlockwise from +Z when viewed from above. Plate 03 faces +X. For plate index `i`, the angle is `i × 30°` and the pivot is `(11.3 sin θ, 4.6, 11.3 cos θ)`.

The 17 m tank orbit leaves **1.9 m** between the outer plate and the nearest edge of the 3.5 m collision disc. The static ground polygons and beam trigger in [collision.json](collision.json) are byte-identical to the previous build. Moving plates stay separate from those polygons.

## Film references

| Supplied frames | Design choice |
| --- | --- |
| [01:24:44](reference/film-01h24m44.0s.jpg) | The column changes direction at a circular shoulder. Broad amber highlights alternate with deep red-orange troughs. |
| [01:26:35](reference/film-01h26m35.0s.jpg), [01:26:37](reference/film-01h26m37.0s.jpg), [01:26:38](reference/film-01h26m38.0s.jpg) | Rays meet at one sharp point visible through the shield. The fixed game heights make the upper cone steeper than the lower one. |
| [01:26:44](reference/film-01h26m44.0s.jpg), [01:26:45](reference/film-01h26m45.0s.jpg), [01:26:46](reference/film-01h26m46.0s.jpg) | The overhead spread, alternating pale bands and vertical continuation informed the 24 flutes. The game beam supplies the warm white-orange palette. |
| [01:24:49](reference/film-01h24m49.0s.jpg), [01:24:45](reference/film-01h24m45.0s.jpg), [01:24:50](reference/film-01h24m50.0s.jpg) | Shallow curvature, pale lilac faces, fine dark edges and bright inner lips. The model follows the game's taller plate proportions. |
| [01:26:33](reference/film-01h26m33.0s.jpg), [01:26:34](reference/film-01h26m34.0s.jpg) | The separating panels inspired the darker violet inner shading and the framing of the opening. |

`MCP_Nexus_Rays` uses an emissive polar texture. A 60° wedge repeats six times on each cone, with the same bands continuing up `MCP_Interior_Flux` before fading into the original filaments. `MCP_Shield_Plate` uses one texture atlas for the two faces, ends and lips. Reflected light is baked into that material. All textures are embedded.

## Triangle budget and checks

| Geometry | Stored once | Drawn with full ring |
| --- | ---: | ---: |
| Plinth including shaft and beam | 4,216 | 4,216 |
| Nexus | 96 | 96 |
| Shield | 52 | 624 |
| **Nexus and shield** | **148** | **720** |
| **Complete interior** | **4,364** | **4,936** |

Two Blender 4.2.2 runs produced identical 1,224,312-byte GLBs. The builder reimports the GLB and checks the root transforms, tip and rim positions, column join, plate pivots and outward axes, mesh sharing, closed plate edges, arc spans, gaps, orbit and gate clearance. The 88 exposed ground edges still match the collision boundaries.

The previews use the supplied Three.js harness and game lighting. The perspective captures add soft bloom. The orthographic plan cuts at y = 9, dims the floor and projects each plate number from its pivot. The scale, orbit, collision disc and section are drawing annotations. The gate camera is offset within the opening so that plate 00 leaves the point visible through the adjacent gap. The orbit camera uses the same rotated ring as the breach view, at radius 17 and y = 3. The unshielded view hides the parent for comparison.

## Rebuild

Run from this folder with Blender 4.2, Node and Chrome.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P build_interior.py
for view in gate gap low breach plan orbit open
do
  ./render.sh "$view" "renders/$view.png"
done
```

Use `./render.sh 'gate&raw' renders/gate-raw.png` to inspect the direct framebuffer without bloom. The original whole-plinth plan is available as `site`.
