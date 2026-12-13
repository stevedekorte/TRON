# MCP tower body

[Film and CSG side by side](renders/comparison.png) · [Model](mcp-tower-model.js) · [Close view](renders/csg-close.png)

One fin repeats **16 times at 22.5° intervals**. The spacing of the openings across the front of frame 4875 and the separated panels in 5247 informed the count. A pale seam faces the entrance ramp along +Z. The body spans 80.66 m along X and Z and runs from y = 15.35 to 80.05 m. It overlaps the existing plinth slightly. The plinth, plaza, mesa and beam still come from the supplied mesh.

## Geometry

Each fin uses one flat shield with a stretched cylindrical cut at each end. The cuts expose the tapered blue shoulders. A single prism profile forms the skirt blade and its reflection about y = 44 forms the crown blade. A narrow pale rib runs between the openings. The four pieces have separate bounds so a ray can skip the opposite end of the fin.

| Geometry | Parts | Primitives per part | Total primitives |
| --- | ---: | ---: | ---: |
| Shields | 16 | 3 | 48 |
| Skirt and crown blades | 32 | 1 | 32 |
| Edge ribs | 16 | 1 | 16 |
| Lower shoulder | 1 | 1 | 1 |
| Upper shoulder and inner well | 2 | 2 | 4 |
| Bevelled drum rings | 3 | 3 | 9 |
| **Total** | **70** | | **110** |

All copies were checked against the first fin under rotation. The largest part has three primitives. Even counting both roots and both cap tests for every cylinder or cone, no part can emit more than 12 events. The kernel limits are 32 primitives and 80 events per part.

## Frame times

Headless Chrome on the Apple M5 Max with ANGLE Metal, 1280 × 720, full scene and tower self-shadows. All times are in milliseconds.

| View | Median per frame | Range of batch averages | First draw (`READY`) |
| --- | ---: | ---: | ---: |
| [4875](renders/csg-4875.png) | 1.77 | 1.74–2.94 | 4997 |
| [4955](renders/csg-4955.png) | 3.15 | 3.11–4.22 | 5307 |
| [5135](renders/csg-5135.png) | 3.19 | 3.12–4.28 | 5168 |
| [5247](renders/csg-5247.png) | 1.61 | 1.59–2.74 | 5238 |
| [5241](renders/csg-5241.png) | 3.38 | 3.31–4.81 | 5255 |
| [close](renders/csg-close.png) | 4.20 | 4.03–5.06 | 5185 |

The harness times the first draw including shader setup and compilation. For steady-state timing, `./render.sh 'close&bench' renders/csg-close.png` also measures five batches of 16 draws, with a one-pixel readback at each batch boundary to wait for the GPU. The median is the middle batch average. This measures full rendering throughput including CPU submission and synchronization. The optional measurement leaves camera settings and shading unchanged.

## Film comparison

- **4875 and 5241** show the squat silhouette, dark middle band, rounded cutouts and projecting tips. In 5241 the outer tips sit a little closer to the axis and the crown openings look deeper. The film has softer, more uneven highlights and small coloured marks that are omitted here.
- **4955** shows the diagonal supports below the shields and the seam above the ramp. The seam stays pale around the tower. The film's orange entrance glow and figures are absent.
- **5135** shows the three violet rings, stepped bore and open rim. Less of the beam is visible below the rings than in the film.
- **5247** shows the fins separating in the film. The CSG render keeps the tower assembled to check the overhead silhouette.

The comparison uses native-scale crops aligned on the tower. The six individual renders retain the original harness framing.
