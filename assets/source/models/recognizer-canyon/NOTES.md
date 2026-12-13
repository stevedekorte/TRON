# Recognizer canyon

[Canyon GLB](recognizer_canyon.glb) · [Recognizer palette GLB](vehicles/recognizer_canyon_look.glb) · [Entry view](renders/entry.png) · [Builder](build_recognizer_canyon.py)

The main flight is a **1,600 m straight** with an open sky and an open far end. The GLB uses metres and +Y up. The floor centre at the mouth is (0, 0, 0). Fly toward −Z. In the plan, flight goes to the right and +X points down the page.

![Top-down route with an enlarged view of the pit and a section through the straight](renders/plan.png)

## Layout and clearance

| Space | GLB Z in flight order | Dimensions and route |
| --- | ---: | --- |
| Pit and court | +683 to +576 m | Centre (0, −14, +640) on the pit floor. The 56 m diameter well has a 40 m high rear wall above the apron. The front collar is 0.75 m thick and rises 8.2 m above the apron, with two lower steps and a gap. |
| Passage | +576 to +384 m | 192 m long, 56 m wide and 37.5 m high. Recesses are 16 m wide by 1.5 m deep. The wall band spans Y = 8 to 20.4 m. Six 0.72 m high pads lead out onto the plain. |
| Slab plain | +384 to 0 m | 680 m across. Low approach plates and larger blocks rise 1 to 9.37 m above a common floor. The last approach opens onto the canyon at grade. |
| Canyon | 0 to −1,600 m | Flat floor at Y = 0, walls at X = ±24 m, crest at Y = 44 m. Each ledge projects 1.2 m from the wall and spans Y = 8.25 to 15 m. The narrowest clear width is **45.6 m**. |

Rise over the pit centre before moving forward. A centre height of 20 m keeps a level 15 m tall craft at least 3.13 m above the highest slab. At the ledges, a centred 18.4 m wide craft has 13.6 m to spare on each side. The gap in the collar is offset, so fly over the rim.

## What the frames establish

- [54:43](renders/match-00h54m43.0s.png) and [55:09](renders/match-00h55m09.0s.png) share the tall vertical grooves and staggered horizontal slots. I interpreted the dark wreckage area as the inside of the same round chamber. The empty well, stepped collar and high wall are modelled. The debris is omitted.
- [55:12](renders/match-00h55m12.0s.png) looks down over the roof as the craft clears the collar. I placed this shot at the transition to the passage. [55:28](renders/match-00h55m28.0s.png) establishes the broad projecting band, inset wall panels and low floor pads. I used the same section on the opposite bank.
- [57:13](renders/match-00h57m13.0s.png) looks across the stepped plates, long narrow cuts and dark edges of the plain. The craft is out of frame, so this view has no vehicle or vehicle shadow. The [entry view](renders/entry.png) is an additional angle showing the Recognizer turning in from the left over the last plates.
- [57:16](renders/match-00h57m16.0s.png), [57:18](renders/match-00h57m18.0s.png) and [57:20](renders/match-00h57m20.0s.png) look back toward the entrance. I estimated the section from the wall and ledge vanishing lines, the projected craft width and the position of its shadow. At 57:20 the floor at the shadow spans about 2.6 craft widths.
- [57:36](renders/match-00h57m36.0s.png) and [57:37](renders/match-00h57m37.0s.png) look down the darker section with deeper, open-topped setbacks. The distant angular silhouette and red line have no established clearance or position in the canyon and are omitted.

The cuts do not establish a continuous map. I aligned the court, passage, plain and canyon on one axis, leaving a 15 m forecourt between the pit's side walls and the passage. The precise heights, lengths, unseen slab boundaries, outer banks, recess spacing and open exit are estimates. The model is a flight environment with single-sided surfaces and no buried undersides. Long faces continue behind the ledges. The floor under the raised slabs and the continuous canyon bed each use one quad.

## Recognizer scale and shading

The previews load [the supplied game craft](vehicles/tron_1982_recognizer.glb) separately. After applying its node transforms, the bounds are 0.742994 × 0.606296 × 0.134660 m in glTF XYZ. Centre those bounds and apply a **uniform scale of 24.740407×** to the whole hierarchy. The result is **18.382 m wide, 15.000 m tall and 3.332 m deep**. The sloped cockpit faces −Z. The plan shows the same craft in front elevation at a centre height of 20 m.

I matched the roof ends, lower crossbar and surviving foot to the scans. The previews preserve the game model's two intact feet and simpler rear cockpit. The film craft has a damaged leg. Projecting the posed triangles onto the surrounding surfaces gives the shadow that crosses a pad and turns up the wall at 55:28.

### Game palette

All triples are **linear RGB** before display conversion. The width is the full stroke in framebuffer pixels at **1280 × 720**. For the flat film look, use unlit colours with sRGB output and tone mapping disabled.

| Surface or shot | Linear RGB | Width |
| --- | --- | ---: |
| Body, `Base` | (0.016807, 0.035601, 0.080220) | |
| Lit upper planes | (0.036889, 0.090842, 0.226966) | |
| Shadowed undersides | (0.001518, 0.001821, 0.005605) | |
| Eye, `Light` emission at strength 1 | (0.036889, 0.234551, 0.745404) | |
| Default blue edges, including 55:09, 55:12 and 55:28 | (0.056128, 0.114435, 0.552011) | 1.08 px |
| Edges at 54:43 | (0.039546, 0.090842, 0.351533) | 1.08 px |
| Edges at 57:16, 57:18 and 57:20 | (0.045186, 0.223228, 0.715694) | 1.35 px |
| Edges at 57:36 | (0.093059, 0.158961, 0.545724) | 1.08 px |
| Edges at 57:37 and entry | (0.064803, 0.147027, 0.610496) | 1.08 px |

Build edge adjacency across both materials using positions rounded to 0.0001 m after scaling. Keep the original vertex buffers intact. Draw open boundaries, silhouettes where one face turns away from the camera, and creases where the angle between geometric face normals is **at least 35°**. Skip coplanar triangle diagonals. EEVEE draws depth-tested strips, expanding each endpoint perpendicular to the projected edge by half the pixel width. The brighter, slightly wider strokes keep the small approaching craft legible.

The source assigns `Light` to narrow strips around the entire craft, including the eye. To isolate the eye, test each `Light` triangle's centre in scaled, centred glTF coordinates before posing the craft. Use full emission for `abs(x) < 1.05 && y > 5.35 && z < -0.32`. On the other strips mix 2% of the emission colour into the local face colour beneath the outlines.

The [material-only GLB](vehicles/recognizer_canyon_look.glb) keeps the original scale, node transforms and all 1,802 triangles. It supplies the body and blue emission colours for the two existing materials. Apply the scale, shading and screen-space strokes at runtime. The canyon GLB contains architecture only.

## Canyon shader guide

The GLB contains five untextured, flat-shaded materials. Use asset-local coordinates before moving the whole model in the game. Let `s = -position.z` in metres, including each node's translation.

| Material | Treatment |
| --- | --- |
| `RCanyon_PanelWall` | Apply the thin vertical joints on the exposed faces. The canyon has one fine joint **every 64 m** on both banks. Place it at `s mod 64 = 13 m` through the first 1,280 m and at 16 m in the deeper bays. Stop it below the crest band. The ledge naturally hides part of the line. |
| `RCanyon_Wall` | Solid returns, soffits, exposed slab sides and outer walls. Darken the side facing away from the key light. |
| `RCanyon_Top` | Upper bank surfaces, raised plates, pads and collar tops. |
| `RCanyon_Floor` | Continuous bed, apron and sunken floor. For the first 1,280 m, the previews darken the first 3.25 m of each 64 m bay and draw a fine transverse seam at 13 m. Fade out the pattern for the dark end. |
| `RCanyon_Ledge` | The projecting band, its horizontal surfaces and end faces. Keep the top edge lighter than the fascia. |

The narrow **physical** setbacks occupy the last 2.7 m of each of the first twenty 64 m bays. They are 1.3 m deep and end 0.55 m below the crest. The next four bays have 8 m long openings recessed 3.2 m. The final 64 m run is flush. In the earlier passage, trace the physical boundaries every 16 m on a 32 m repeat. For the curved back wall, space the vertical grooves at 1/14 turn, about 12.57 m of arc, with alternating horizontal slots halfway between. The groove and slot pattern is entirely procedural in the preview. The canyon export omits fine markings, outlines, shadows and cameras.

## Triangle budget

All names below have the `RCanyon_` prefix. Counts include every placed copy. The four group nodes hold transforms only.

| Group | Child nodes | Copies × triangles | Subtotal |
| --- | --- | ---: | ---: |
| Pit | Drum, Court | 300 + 98 | 398 |
| Passage | Gallery_01–05, Pad_01–06, GalleryShell | 5 × 20 + 6 × 10 + 46 | 206 |
| SlabPlain | Apron, Plates, Approach_01–04 | 2 + 238 + 4 × 10 | 280 |
| Canyon | Standard_01–20, Deep_21–24, Banks, Bed | 20 × 20 + 4 × 16 + 68 + 2 | 534 |
| **Total** | **12 distinct meshes, 46 placements** | **830 unique triangles** | **1,418** |

Each bay uses a mirrored pair of walls. Repeated nodes reference the same glTF mesh. The pit uses 64 sides, which keeps the deviation from a 28 m radius circle below 3.4 cm.

## Rebuild and compare

Run this command from the delivery folder with Blender 4.2.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_recognizer_canyon.py
```

The default build writes both GLBs, ten frame matches, the entry view and the plan. Append `-- glb` for just the two GLBs, or `-- 57m20 plan` to regenerate selected views alongside them. Compare the central 581 rows of each 1280 × 720 EEVEE match with the corresponding scan at full width. The extra height preserves the scan's horizontal framing.
