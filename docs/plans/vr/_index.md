---
title: VR headsets (WebXR) follow-up
subtitle: Released without a headset to test on; shaped by player feedback
---

## Where it stands

The first release (December 8; see the [project plan](../../index.html)) adds CLU IN VR and LIGHT CYCLES IN VR to the program menu where the browser can start an immersive VR session. The game runs on the headset's frames and draws once per eye, without the screen's post-processing. The viewer stands where the game camera is, turned to its heading. Quest-style controllers act as a Standard gamepad. Everything VR-specific is in `src/xr/`; the rest of the game has small hooks only.

We have no headset to test on. This plan is released to players and adjusted from their feedback. It is a hobby project, so rough edges are acceptable. The firm requirement is that **nothing changes for players without a headset**.

## Gaps in the first release

1. **No HUD in the headset.** Health, stored shots, turbo, round results and the multiplayer offer are page overlays, which a headset does not show.
2. **Hands and Apple Vision Pro.** Vision Pro has no controllers: it reports pinches (gaze and pinch, "transient pointer" input) and no gamepad. Quest hand tracking likewise reports pinches. In the first release neither can play.
3. **Between rounds.** Nothing in the headset says a round is over or how to restart, and the multiplayer offer after a solo match is invisible.
4. **Frame rate.** Unknown on real headsets. A headset that misses its frame rate is uncomfortable; the first release always renders at the headset's recommended resolution.
5. **Feedback.** Error reports and FEEDBACK emails do not say whether VR was involved.
6. **Comfort.** The chase camera swings with the vehicle's heading; untested for motion sickness.

## Plan

### 1. HUD panel in the headset — implement now
- A small panel floating ahead of and below the viewer (about 1.6 m ahead and 25° below eye level, below the vehicle in the chase view, tilted to face the eyes), fixed to the vehicle's heading rather than the head, drawn on top of the scene.
- Mirrors the page HUD rather than duplicating its logic: each visible meter (turbo, brake, health, stored shots) as a bar, and each visible notice (round result, speed notice, arena arrival, power-up status, system warnings, the multiplayer offer and its current choice) as text.
- Redrawn only when its content changes, at most five times a second. Built only on the first VR frame.

### 2. Pinch input (Vision Pro, Quest hands) — implement now
- Light cycles: left-hand pinch turns left, right-hand pinch turns right. The whole cycle game is playable with pinches.
- CLU: right pinch fires, left pinch holds turbo. Steering needs a controller or gamepad (Vision Pro pairs with game controllers).
- A pinch shorter than a frame still counts. Pinches go through the same virtual gamepad as controllers, so custom controller bindings apply.

### 3. Rounds and the multiplayer offer in VR — implement now
- B on the right controller acts as Start: restart when a round is over, choose in the multiplayer offer. (In the first release B was unused because it would open the invisible exit dialog.)
- The HUD panel shows the round result with "B / RESTART", and the offer with its choices.
- Leaving VR is still the headset's own button. The session still ends by itself 1.5 s after play ends (CLU's ending screens and the menus are page-only).

### 4. Resolution that adapts between sessions — implement now
- Measure headset frame times. After 10 s, if more than a quarter of frames take over 1.5× the headset's frame interval, the next session renders at a lower resolution (steps of 0.15, down to 0.6× the recommended size). If almost no frames are slow, step back up by 0.1. Saved per browser.
- The resolution cannot change during a session in WebXR, hence "next session".

### 5. Feedback that mentions VR — implement now
- FEEDBACK emails gain a VR line: whether the browser offers VR, sessions this visit, and the last session's frame rate and resolution scale.
- Error reports note when the game was presenting in VR.

### 6. Comfort — wait for feedback
- Candidates if players report discomfort: a comfort vignette during turns; snap or rate-limited turning of the viewer instead of following the chase camera's smooth swing; starting in first-person view; a floor-level reference grid in the cockpit.

### 7. Later, if players ask
- The menu and CLU's ending screens inside the headset (a menu panel), so players need not take the headset off between games.
- Haptics on hits, deaths and turbo.
- Standing play (`local-floor`) with a height adjustment.
- An AR passthrough mode (`immersive-ar`) with the arena on a table.

## Keeping non-VR play unchanged

- VR code runs only while a session is presenting. Without one, `vrMode.requestFrame` is the window's animation frame, `vrMode.gamepads()` is the browser's list unchanged, and the view draws exactly as before. The HUD panel and pinch handling are created on the first VR frame or session.
- The VR menu items are hidden unless `navigator.xr.isSessionSupported('immersive-vr')` resolves true.
- Checks before each VR release: the unit suite, a browser run of CLU and both cycle games without WebXR, and the mock-headset browser scripts (a fake WebXR device drawing both eyes side by side).

## Status

| Item | Status |
|---|---|
| 1. HUD panel | Implemented December 9 |
| 2. Pinch input | Implemented December 9 |
| 3. Rounds and the offer | Implemented December 9 |
| 4. Adaptive resolution | Implemented December 9 |
| 5. Feedback mentions VR | Implemented December 9 |
| 6. Comfort | Waiting for player feedback |
| 7. Later | Not started |
