# I/O tower

Built by `build_io_tower.py` (Blender) from the film itself; no other model or image was used. `io_tower.glb`: `IOTower` (closed), `IOTowerEdges` (the lines the film draws) and `IOBeam`. Metres, Y up, the open front towards +Z. Not yet used in a game.

## Shape

A trough hollowed out as a round cone, wider upwards, its back upright; a shell as thick all round; a fin down the middle; a thin half-round shelf across. Shell and fin are cut off aslant in front, each at its own slant.

Fitted to the canyon shot (0:57:38), the clearest and computer-rendered:

1. The camera, from the canyon's own uprights and long edges in the full frame: focal length 2540 pixels of 3840 (74 degrees across), tilted up 7.8 degrees; every edge within 1 pixel.
2. The tower's lines, traced in the still (19 of them, some 850 points), and 12 measurements of the tower with its place and turn fitted to them: each line within about 1 pixel of 3840 (root mean square), the worst single point 4. Searches from random starts all ended at the same shape. Leaving the plan free to be an ellipse, the back to lean and the back wall to be thicker made it no better.

The beam runs parallel to the fin's front, at the user's request. In the canyon shot the film's own is slightly steeper: the two lie up to 24 pixels of the still's 1500 apart low down.

Unknown: the foot, hidden behind the canyon. At least 1.11 trough radii of height show; 1.2 used. The back's outside, never seen. The size: 170 m tall, a guess, as the film gives only proportions.

## Colors

Measured in the still of 0:42:29, at the user's request. The values are sRGB, as a browser shows the still: its file carries a BT.709 profile, and its raw numbers are lighter in the darks. There every face is one flat color, without outlines: the trough `#5d777e`, the fin's side `#32454f`, the slanting fronts and the outside `#171717` (the sky's own color, so they vanish into it), under the shelf `#161a1c`, the shelf's edge `#5a6974`, the beam `#ff2524`. The tops are not seen there; given the trough's color. In the mesh they are emissive, so they need no light.

## The other shots

| Time | View | |
|---|---|---|
| 0:42:25-0:42:30 | beyond the maze, as Flynn is brought to the arena | fits within about 6% of the height seen |
| 1:07:35-1:07:37 | from the side, painted | within about 3%; there the shell reaches farther back and the shelf is thicker |
| 1:07:32-1:07:34 | from inside, looking up | not fitted |

In both the tower stands only 0.65 radii out of the ground (each fitted alone: 0.648 and 0.649), little more than half of what the canyon shows. They fit as the same tower standing deeper in the ground. The finale's (1:28:28) is painted and somewhat different; left out at the user's request.

## Over the film, ray cast

`io-tower.html` on the development server (not part of the site) lays the tower, half transparent, over each still from its fitted camera. It is drawn there not from this mesh but as exact shapes (`src/experiments/io-tower-model.js`), by the ray caster that draws the MCP's tower.
