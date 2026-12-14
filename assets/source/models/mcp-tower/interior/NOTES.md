# MCP chamber and plinth

[Model](mcp_interior.glb) · [Gate at 3 m](renders/gate.png) · [Floor and beam foot](renders/foot.png) · [Shield](renders/shield.png) · [Whole plinth](renders/quarter.png) · [Disc](renders/disc-close.png) · [Ramp](renders/ramp-close.png)

**10,474 triangles drawn with the full shield.** The [collision data](collision.json) matches the previous build byte for byte. The supplied ray-cast tower, external beam and pole stay in the host scene. Only the chamber assembly is in this GLB.

## Game integration

Coordinates are in metres. +Y is up, the axis is at the origin and the gate opens toward +Z. All three roots have identity transforms. Replace the old interior roots as a set.

```text
MCP_Plinth
MCP_Beam_Spin
  MCP_Beam_Column
  MCP_Nexus
    MCP_Nexus_Point
MCP_Shield
  MCP_Shield_Plate_00 … MCP_Shield_Plate_11
```

- Rotate `MCP_Beam_Spin` about +Y. Its column includes the core, flux, halo and upper contact disc. Both cones meet at the empty `MCP_Nexus_Point` at (0, 3, 0). The rims have radius 7 at y = 0 and 10.5. The straight column continues to y = 66. The outermost halo narrows from radius 10.5 to 9.64 before passing through the upper collar.
- Rotate `MCP_Shield` independently. The twelve direct children share one closed mesh. Each plate spans 24° with 6° clear to the next, covers radii 11.0–11.6 and extends from y = 0.6 to 8.6. Each pivot is at radius 11.3 and y = 4.6 with local +Z outward. Numbering runs anticlockwise from +Z in 30° steps when viewed from above. Plate 03 faces +X.
- `MCP_Plinth` contains the stationary disc, ramps, gate, approach, floor, chamber walls, vault and shaft lining. The opening is 25.2 m wide at z = 34.5. The 17 m orbit leaves 1.9 m between the plates and a 3.5 m collision disc.

| Geometry | Stored | Drawn |
| --- | ---: | ---: |
| Plinth | 8,138 | 8,138 |
| Beam column | 1,264 | 1,264 |
| Nexus cones | 160 | 160 |
| Shield | 76 | 912 |
| **Total** | **9,638** | **10,474** |

## Texture replacements

| Previous material | Geometry and materials in the new GLB |
| --- | --- |
| `MCP_Interior_Panels` and its emission map | Recessed wall bays with sloping reveals, separate slot faces and folded ceiling ribs. `MCP_Interior_Panels` lines the walls and bore, `MCP_Interior_Vault` forms the ribs and ledges, and `MCP_Interior_Contact` lights the collar. The exterior uses `MCP_Deck`, `MCP_Ramp` and `MCP_Casing`. |
| `MCP_Interior_Circuit` | A floor at y = 0.03 with a 7.2 m radius opening around the rotating cone. Interlocking sectors and approach tiles occupy a single layer at y = 0.06. `MCP_Interior_Apron`, `MCP_Interior_Dial`, `MCP_Interior_Orbit` and `MCP_Approach` supply the broad fields. |
| `MCP_Interior_Flux` | Sixteen bright vertical flutes with amber shoulders and scarlet troughs use `MCP_Interior_Flux`, `MCP_Interior_FluxAmber` and `MCP_Interior_FluxScarlet`. `MCP_Interior_Core`, `MCP_Interior_FluxVeil` and `MCP_Interior_Halo` provide the inner cylinder, two inner shells and five outer shells. |
| `MCP_Nexus_Rays` | The column and both cones share the same angular cuts. `MCP_Nexus_Rays`, `MCP_Nexus_RaysAmber` and `MCP_Nexus_RaysScarlet` alternate on triangular facets. Varying the crest width makes the rotation easy to follow. |
| `MCP_Shield_Plate` | The front uses `MCP_Shield_Plate` and cooler `MCP_Shield_Flank` facets. `MCP_Shield_Bevel` and `MCP_Shield_Return` form the dark edges. `MCP_Shield_Lip` catches light around the violet `MCP_Shield_Inner` surface. |

The [red beam frame](reference/film-01h24m44.0s.jpg) guided the broad rays and the shoulder at the top of the cone. The [shield frame](reference/film-01h24m49.0s.jpg) guided the pale curved fields, dark ends and bright inner edges.

## Detail fade targets

The surface column gives the game material to blend toward, including its emission. The wall slots and exterior bands replace parts of the surrounding surface. All floor and approach pieces share the underlying `MCP_Interior_Circuit` slab. Their local colour targets are listed below.

| Detail material | Surface material | Feature |
| --- | --- | --- |
| `MCP_Detail_Step` | `MCP_Deck` | Concentric bevels |
| `MCP_Detail_RampSpine` | `MCP_Ramp` | Blue ramp bands |
| `MCP_Detail_RampRed` | `MCP_Ramp` | Red ramp accents |
| `MCP_Detail_CasingLamp` | `MCP_Casing` | Drum, ramp wall and lintel lamps |
| `MCP_Detail_CasingRail` | `MCP_Casing` | Ramp wall rail |
| `MCP_Detail_ApproachJoint` | `MCP_Approach` | Transverse pavement joints |
| `MCP_Detail_ApproachLight` | `MCP_Approach` | Flared edge lights |
| `MCP_Detail_PanelSlot` | `MCP_Interior_Panels` | Recessed wall lamps |
| `MCP_Detail_PanelPilot` | `MCP_Interior_Panels` | Header and jamb lights |
| `MCP_Detail_PanelLine` | `MCP_Interior_Panels` | Panel divisions and sill |
| `MCP_Detail_ShaftLight` | `MCP_Interior_Panels` | Vertical bore lights |
| `MCP_Detail_ShaftRed` | `MCP_Interior_Panels` | Red bore contacts |
| `MCP_Detail_ShaftRing` | `MCP_Interior_Vault` | Narrow contact ledge |
| `MCP_Detail_Stop` | `MCP_Interior_Apron` | Beam-foot ring |
| `MCP_Detail_DialJoint` | `MCP_Interior_Circuit` | Circular and radial floor joints |
| `MCP_Detail_DialIndex` | `MCP_Interior_Dial` | Broken pale ring |
| `MCP_Detail_DialRed` | `MCP_Interior_Circuit` | Inner stop line and outer indicator arcs |
| `MCP_Detail_OrbitRed` | `MCP_Interior_Orbit` | Radial red marks |
| `MCP_Detail_OrbitLight` | `MCP_Interior_Orbit` | Outer arc lights |

## Render checks

[150 m](renders/base-150m-a.png) · [149.3 m](renders/base-150m-b.png) · [0°](renders/beam-0.png) · [7.5°](renders/beam-7.5.png) · [15°](renders/beam-15.png)

The disc changed from 192 painted slats per full turn to 32 broad colour divisions at the same 64-chord outer silhouette. The red accents stay on the steeper ramps. In the first distance test the shallow disc still foreshortened its red lines into isolated pixels, so those lines were removed.

The distance pair uses the supplied ray-cast tower, game lights and a plain level yard at y = 0 with no depth bias. The camera moves 0.7 m toward the tower along −Z at y = 12 with fixed pitch and a 50° vertical field of view. Both captures use native 1280 × 720 WebGL with zero multisamples, no bloom, no resampling and no detail fade. The harness checks the actual context before capture.

The gate camera sits at z = 34.5, y = 3, offset toward +X to look through the gap beside plate 00. The three beam captures hide the shield for inspection and keep the same camera. Only `MCP_Beam_Spin` rotates. The gate, beam, foot and shield captures use the harness's soft bloom.

## Verification

[check_interior.py](check_interior.py) reads the binary, expands the node instances and tests triangle pairs in world space. It uses a 0.00001 m tolerance, excludes shared edges and points, and tests for positive-area overlap, parallel faces closer than 0.02 m and transverse intersections. The y = 0 test permits only perimeter edges of the solids and the prescribed bottom rim of the cone. No triangle lies on the maze floor.

Widths are measured across reconstructed quadrilaterals, including the decorative bands and pavement, with separate checks on lamp gaps. The 0.24 m thickness of the existing outer rim is a structural return with the same finish as the deck. It carries no painted edge or separate trim. The internal width check measures the detail strips. The cone facets converge to the specified point.

The last three lines compare the previous and new GLBs in the same harness. They give mean absolute change per 8-bit RGB channel between the two positions, measured in fixed crops on both sides of the disc, on the ramp tops and across the approach. They include ordinary motion of edges. This two-frame test measures stability for the specified move only.

```text
GLB 2.0 | 0 images, 0 textures, 0 UV sets. All vertex colours flat per triangle.
Shield | 12 instances of one closed mesh. Pivots, +Z axes, 24/6 degrees, radii and heights OK.
Beam | Identity spin root. Tip (0, 3, 0), r=7 at 0/10.5 m, 16 aligned crests to y=66.
Triangles | 9,638 stored, 10,474 drawn with all plates.
Ground | 0 faces at y=0. Only solid foot edges and the specified lower cone rim touch zero.
Collision | Byte-identical. All 88 exposed boundary edges accounted for.
Floor | y=0.030 m, all inlays at 0.060 m. Separation 0.030 m.
Coplanar overlaps (all mesh and material pairs, including self) | 0
Parallel overlaps above zero and below 0.02 m | 0
Transverse face crossings | 0
Outside | Minimum measured feature 1.2000 m (CasingRail).
Inside | Minimum measured feature 0.1536 m (DialJoint).
Blender | Import OK. Shared plates, clear gate and 17 m orbit, minimum headroom 10.55 m.
Renders | 11 PNGs at 1280 x 720.
Spin | Column and both cones change in each step. Wall stays fixed.
Frame change | disc, 6272 pixels, mean absolute RGB delta 8.63 -> 2.07 / 255
Frame change | ramps, 5160 pixels, mean absolute RGB delta 15.48 -> 4.02 / 255
Frame change | approach, 5940 pixels, mean absolute RGB delta 9.95 -> 4.99 / 255
```

## Reproduce

The [builder](build_interior.py) uses the Python standard library. Running under standalone Python and Blender 4.2.2 produced the same 545,376-byte binary with SHA-256 `77e0e5eab7ff8da927021bd17a23e7e11aa90813f24029585de5696a85f1f83e`.

```sh
python3 build_interior.py
./render.sh all
blender=/Applications/Blender.app/Contents/MacOS/Blender
"$blender" -b --factory-startup --python-exit-code 1 -P check_interior.py -- --frames
```

For the comparison and per-feature width report, also run the following in this folder.

```sh
./render.sh 'base-150m-a&previous' .work/prev-a.png
./render.sh 'base-150m-b&previous' .work/prev-b.png
"$blender" -b --factory-startup --python-exit-code 1 -P check_interior.py -- --compare --widths
```

The binary checks also run with `python3 check_interior.py` when NumPy is installed. Blender adds a fresh scene import and ray tests over the gate and orbit. The optional image checks use Blender's PNG reader. The render harness uses Node and headless Chrome.
