# Canyon escape

[Model](canyon.glb) · [Blender source](build_canyon.py) · [Full-size plan](renders/plan.png)

The yellow line traces a **1.16 km route** on one level. Start at the open end of the arena corridor at **(0, 0, 0)** and drive toward **−Z**. Distances are in metres, **+Y** is up, and **+X** points right on the plan. The lower grid is 25 m below the driving surface.

![Top-down plan showing the corridor, tank canyon, approach, turnaround above the lower grid, ledge and exit](renders/plan.png)

## Driving the route

Pass the white crossing, run between the tall walls and go right of the stepped block in the open court. The gap in the back wall leads directly to the slot row. Cross at **X = 16**, turn on the projecting end of the plateau, then come back through the same opening. Take the lane behind the slots toward **+X**. The ledge turns back along **+Z** at **(320, 0, −360)**. Pass the sloped block and follow the marked wall to the open exit near **(508, 0, −141)**.

The narrowest designated road is 12 m wide. The recesses are real holes in the deck with dark floors 6 m down. The short strips of stone between adjacent recesses and the triangular shelf on the cliff face are outside the route. The grid below the cliff is a separate, continuous floor with no ramp to the upper road.

## Size and mesh budget

Counts include every placement. Each row covers a named root and its children. The GLB stores **370 unique triangles** in 15 meshes and places **800 triangles** across 59 nodes. All surfaces have flat normals.

| Space | Dimensions in metres | Root | Children | Total |
|---|---|---:|---:|---:|
| `Canyon_Corridor` | 96 long × 16 clear, walls 34 high | 2 | 20 | 22 |
| `Canyon_TankCanyon` | 160 long × 32 wide, 16 between the entrance blocks, walls 62 high | 16 | 190 | 206 |
| `Canyon_Approach` | 98 long × 58 wide, central block 20 × 27 × 52 high | 62 | 100 | 162 |
| `Canyon_Plateau` | 180 × 36 main deck, 20 projection, 22 across the end, 25 drop | 109 | 190 | 299 |
| `Canyon_GridFloor` | 228 × 27 grid extent, 20 clear under the projecting end, plus dark aprons | 51 | 0 | 51 |
| `Canyon_Ledge` | 220 and 216 along the outside edges, both 12 wide, inner wall 60 high | 20 | 0 | 20 |
| `Canyon_SlopedBlock` | 50 × 20 turn, 11.25 × 6 block tapering to 8 × 5 at height 5, 14 clear | 28 | 0 | 28 |
| `Canyon_LongWall` | 144 long × 20 road, wall 26 high | 12 | 0 | 12 |
| **Total** | | **300** | **500** | **800** |

The nineteen rectangular wells use one 10-triangle mesh. Each is 3.4 × 14 m on an 8 m pitch within each run. The two matching entrance blocks, paired long walls and repeated piers also share mesh data. The long faces are quads, with outline polygons for the irregular surfaces. The writer triangulates those faces for glTF. Hidden undersides are open.

## Reading the frames

- [2700](renders/match-2700.png), [2754](renders/match-2754.png) and [2756](renders/match-2756.png) show the straight entry, angled white crossing and tall cut with the projecting course on one side. The contact sheets cut away from the escape. I joined the corridor directly to the wider staging area and left out the separate arena and vehicle scenes.
- [2768](renders/match-2768.png) and [2774](renders/match-2774.png) show the stepped wall end and the first view across the holes. I treated those openings as the same row seen from above a few seconds later. The low camera at 2774 looks between a regular pair. The playable crossing is wider.
- [2776](renders/match-2776.png), [2778](renders/match-2778.png), [2787](renders/match-2787.png) and [2794](renders/match-2794.png) share one cliff. I fitted the cameras using the shoulder, the diagonal face, both end corners, the elongated diamond and the triangular step 8.5 m below the lip. The tip is 22 m wide, enough for two 6.5 m wide tanks, and projects a little over two 9.4 m tank lengths. The vehicles imply different apparent scales across the cuts. I favoured the cycles in the overhead views and left one bay solid under the tank position in 2787 to give a **12.6 m crossing**. The loop back through it is inferred.
- [2805](renders/match-2805.png) and [2811](renders/match-2811.png) use the same square corner. The V comes from the oblique camera. The ledge in 2805 looks only a few metres wide against the cycles. Keeping 12 m clear makes the scale boxes look smaller than in the frame. I continued the rear lane into this ledge and used a sharp turn for the wall run. The lengths and the depth of the outer faces are estimates.
- [2817](renders/match-2817.png), [2820](renders/match-2820.png) and [2822](renders/match-2822.png) show the tapered shoulder and final marked wall. The cut does not establish the side or distance of the next turn. I folded the road toward +X, placing the block against the wall to preserve a clear passage.

The 1280 × 720 EEVEE views keep the 1280-pixel reference width. Compare the central 582 rows with the source frames, allowing 69 extra rows above and below. The coloured 3.6 × 0.9 × 1.2 m boxes, contact shadows, cameras and plan annotations exist only in the previews. The tank views expose the full platform.

## Materials and rebuild

The six GLB material names are shader hooks. `Canyon_Wall`, `Canyon_Top` and `Canyon_Floor` identify the main surfaces. `Canyon_Notch` covers the well interiors. Apply a 4 m world-space grid to `Canyon_GridFloor` and a 4 m repeat to the emissive `Canyon_Stripe` crossing panel. For the paired slashes, use the road-facing `Canyon_Wall` surface under `Canyon_LongWall`. Its node extras give a 6.3 m repeat and band heights of 1.12 and 5.92 m. The material extras also record the two floor pitches. A generic viewer shows the base colours and panel emission. The preview shaders draw the patterns and edge lines. The GLB contains no textures or line meshes.

Run from this folder with Blender 4.2.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_canyon.py
```

Append `-- glb` for the model alone, or `-- 2776 2787 plan` to rebuild the model with selected views.

I decoded the GLB buffers, applied the node transforms and checked triangle winding, normals, counts and the deck area after subtracting the holes. Along the plan route I sampled a 1.86 m radius around the cycle centre at intervals of at most 20 cm, leaving 2 m at the open ends. All 92,640 downward rays hit the road at Y = 0. This checks geometric clearance. Steering and vehicle dynamics still depend on the game. A second Blender build produced a byte-identical GLB.
