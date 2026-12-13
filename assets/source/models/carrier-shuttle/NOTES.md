# Carrier shuttle

[Model](shuttle.glb) · [Docked at 30 m](renders/docked-30m.png) · [Docked at an angle](renders/docked-oblique.png) · [Same view empty](renders/bay-empty.png) · [Groove section](renders/groove-section.png)

**14.06 m wide × 4.99 m high × 7.16 m long**, including the strips. The single `Shuttle` node uses metres, +Y up and −Z forward. The origin is on the centreline, midway between nose and tail at the height of the lowest strips. The flat underside of the tail is 0.270 m above this origin.

## Placement

In the carrier’s original frame, use **position (−104.470000, 228.380695, 120.465550) m**, **yaw −90° about Y** and **scale 1**. The open control room faces +X. Launch by increasing X, keeping Y, Z and yaw fixed. Reverse the translation to dock tail-first.

| Docked extent | Minimum (m) | Maximum (m) |
| --- | ---: | ---: |
| X, tail to nose | −108.05000 | −100.89000 |
| Y, underside to top | 228.38070 | 233.37070 |
| Z, across the bay | 113.43555 | 127.49555 |

The wide shoulders enter the opening by 0.517 m and stop 0.117 m ahead of the side blocks. **The front lip projects 3.303 m beyond the outer face.** It sits farther forward than in the [docked film frame](reference/film-01h20m26.5s.jpg). The [low-angle render](renders/docked-01h20m26.5s.png) shows why the full-width forebody needs this room. Only the narrow tail can pass between the fixed blocks. It ends 44 mm short of the rear wall.

## Bay measurements

I imported the [carrier](carrier/tron_1982_carrier.glb) at its original transform in Blender 4.2.2. Blender groups the game’s `mesh_1`, `mesh_1_1`, `mesh_1_2` and `mesh_1_3` into `Mesh2`. I hid all four primitives, including the inner green frame, and measured `Mesh5` in world coordinates. The table uses the carrier’s +Y-up axes and metres.

| Surface | X | Z range | Y range | Width × height |
| --- | ---: | ---: | ---: | ---: |
| Outer opening | −104.19317 | 113.21604–127.81215 | 228.13535–233.61603 | 14.59611 × 5.48068 |
| Inside edge of green border | −104.55205 | 113.36891–127.65927 | 228.28822–233.46318 | 14.29036 × 5.17496 |
| Gap between block fronts | −104.82661 | 115.07723–125.95095 | 228.99780–232.75359 | 10.87372 × 3.75579 |
| Deep recess, outside the rails | −105.33828 to −108.09431 | 115.34870–125.67949 | 228.62265–233.12874 | 10.33079 × 4.50609 |

The recess is **3.90114 m deep** from the face, or 3.54226 m from the green border. The border is 0.15287 m wide and sits 0.35888 m behind the face. At the inner step the floor rises another 0.33443 m and the ceiling drops by about the same amount. The blocks taper inward to the sides of the deep recess. Their front faces span Z 113.64038–115.07723 and 125.95095–127.38781. Their narrow vertical slots are recessed by 0.330 m.

The shuttle’s full envelope occupies 98.4% of the clear width and 96.4% of the clear height inside the green border. That leaves at least 67 mm on the low-Z side, 164 mm on the high-Z side and 92 mm above and below, rounded to the nearest millimetre.

## How the grooves engage

The stepped feature is a **raised rectangular rail** with square shoulders. It runs 2.75603 m along X from −105.33828 to −108.09431. It spans Z 119.65606–121.27504, a width of 1.61898 m. Its centreline at **Z 120.46555** is 48.54 mm toward −Z from the border centre. Both shuttle grooves follow that centreline.

| Profile | Bay height Y (m) | Shuttle height Y (m) | Gap |
| --- | ---: | ---: | ---: |
| Flat floor and tail underside | 228.62265 | 228.65070 | 28 mm |
| Floor rail and lower groove bed | 228.85959 | 228.89070 | 31 mm |
| Ceiling rail and upper groove bed | 232.89178 | 232.86070 | 31 mm |
| Flat ceiling and tail roof | 233.12874 | 233.10070 | 28 mm |

The floor rail rises 0.23694 m. The matching ceiling rail hangs down 0.23696 m. Each shuttle groove is 0.240 m deep, with a 1.680 m flat bed and short sloping sides opening to 1.800 m. The bed extends 30.5 mm beyond each rail edge. The floor rail enters the groove by 0.209 m over 2.712 m of the tail. The lowest strips remain in the shallower entrance, clear of the step.

I reimported the exported GLB and cut both meshes at X −108.01, −107.00, −106.50 and −105.36 m. The [section](renders/groove-section.png) uses the measured profiles at −106.50 m with equal horizontal and vertical scales. For the launch check I extended every shuttle triangle’s bounding box continuously along +X. Even these conservative boxes clear all 63,575 visible carrier triangles by at least 0.028 m. The check includes the back wall, both rails, side blocks and border.

## Film comparison

The previous 7.90 × 3.42 × 5.00 m shuttle would be 6.09 m tall at this width if scaled uniformly. I shortened the forebody and tail relative to the beam, retained the pinched waist and flared tail, and tapered the front corners and deck strips to keep the outer border visible. The [close-up](reference/film-01h20m22.0s.jpg) and [departure](reference/film-01h20m27.5s.jpg) informed the 8.96 × 3.16 m open lip, inset green threshold and central notch. The control stand is unoccupied.

| Render | Source | Features compared | Median difference |
| --- | --- | --- | ---: |
| [1:20:40.5](renders/match-01h20m40.5s.png) | [Frame](reference/film-01h20m40.5s.jpg) | Cheeks, corner bevels and opening | 8.8 px |
| [1:20:42](renders/match-01h20m42.0s.png) | [Frame](reference/film-01h20m42.0s.jpg) | Waist, shoulder and paired strips | 8.9 px |
| [1:20:43](renders/match-01h20m43.0s.png) | [Frame](reference/film-01h20m43.0s.jpg) | Rear silhouette and channel ends | 10.4 px |
| [1:20:59](renders/match-01h20m59.0s.png) | [Frame](reference/film-01h20m59.0s.jpg) | T-shaped plan and tail flare | 6.5 px |

These are approximate distances between projected GLB vertices and manually selected landmarks at the original 1920 × 872 framing. The 1280 × 720 previews retain the horizontal field of view with extra height. The flight backgrounds are gradients. The 30 m and low-angle previews use a cool tint and reduced threshold brightness. The oblique comparison uses the exported base colours.

[Front](renders/front.png) · [Side](renders/side.png) · [Top](renders/top.png)

## Rebuild

Run [build_shuttle.py](build_shuttle.py) from this directory with Blender 4.2.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P build_shuttle.py
```

The script exports a closed, mirror-symmetric, flat-shaded shell with 180 distinct positions and **356 triangles**. The four materials are `Shuttle_Hull`, `Shuttle_Dark`, `Shuttle_Trim` and `Shuttle_Line`. It reads the GLB back, checks the geometry and clearances, and produces all 12 EEVEE renders. Cameras, lighting, annotation geometry and the carrier stay out of the asset.
