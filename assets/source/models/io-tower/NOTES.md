# I/O tower

Built by `build_io_tower.py` (Blender) from the film itself; no other model or image was used. `io_tower.glb`: 872 triangles, closed; `IOTower`, `IOTowerEdges` (the lines the film draws) and `IOBeam`. Metres, Y up, the open front towards +Z. Not yet used in a game.

Shots (stills in `references/film/images/IO tower`):

| Time | View | Used for |
|---|---|---|
| 0:42:25–0:42:30 | beyond the maze, as Flynn is brought to the arena; looks computer-rendered | proportions |
| 0:57:35–0:57:38 | from the canyon; looks computer-rendered | proportions, the shell's curve |
| 1:07:35–1:07:37 | from the side, painted | proportions |
| 1:07:32–1:07:34 | from inside, looking up | the plan: a round trough, a fin, a half-round shelf |

The finale's (1:28:28) is painted and somewhat different; left out at the user's request.

One shape and a camera to each shot were fitted to 26 corners in the first three: most within 1–2% of the tower's height. The shelf is least certain: 0.49 to 0.6 of the height between shots (0.52 used). The side painting shows the shell reaching farther back than the canyon shot allows; the rendered shot was followed.

Guesses: the back, never seen; the base, always hidden or dark; the size, 130 m tall, as the film gives only proportions.

## Beside the film, ray cast

`io-tower.html` on the development server (not part of the site) lays the tower, half transparent, over each still from the same fitted camera, or shows it beside as well. The tower there is not this mesh but the same measurements as exact shapes (`src/experiments/io-tower-model.js`) in the ray caster that draws the MCP's tower, so its curves are smooth.

The shelf is a plate so thin (0.6% of the height) that its edge is one line and its ends are points, as in the canyon and arena shots; the side painting's is thicker, with round ends. At first it was 2.2%.

What it shows to be off: the film's front edges are straight where the model's bow, so the shell's sides are probably flat near the front and round only at the back; in the canyon shot the film's shelf is higher, and the tower's foot lower; in the side painting the shell reaches farther back; the arena shot fits least well (up to about 7% of the height).
