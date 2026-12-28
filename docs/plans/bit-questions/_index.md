---
title: Asking Bit
subtitle: Spoken questions in Clu's game, answered yes or no from facts the game supplies
---

## Where it stands

Steps 1 to 5 built for Clu's game on December 27, 2026, with the suggestions under "To decide"; not deployed. The public worker must be deployed first, or Bit answers without knowing the game. Not yet tried with a real voice and microphone.

- `src/simulation/bit-facts.js`: what Bit knows. Dead ends are found by exploring the floor ahead (right at 65 of 69 places driving in, 66 of 69 driving out); the best way to the MCP is searched for while Clu speaks. About 1 ms a question.
- `src/audio/speech-input.js` listens; `src/app/bit-talk.js` runs the conversation; `simulation/bit-guide.js` is Bit's part. While the key is held the game's sound drops to 15% and the enemies' own Jev requests wait.
- `tools/validation/bit-questions.mjs` asks Jev 41 questions in two situations: 41 right, median 86 ms. Right answers had confidences down to 0.22, so Bit counts as not knowing only below 0.2.
- Instead of the text box of step 3: `__tron.askBit('is this a dead end')` in the browser's console, in development.
- Not used yet: recognition on the player's own computer, and the list of expected words.

The idea: hold a key, ask Bit something aloud ("is there a tank around the corner?"), and it answers in its two words.

Most of the parts exist:

- **The BIT program** (`public/bit`) listens with the browser's speech recognition and sends the question to Jev through our relay (`controller: 'bit'` in `shared/jev-protocol.js`), which answers yes, no or unsure with a confidence.
- **Bit in Clu's game** (`src/simulation/bit-guide.js`, `src/rendering/bit-guide.js`) flies out of the tank, leads the way, and has the shapes and sounds for both words.
- **Bit's own hints** (`src/simulation/bit-hints.js`) already work out empty dead ends, Recognizers closing in unseen, the sleeping super tank, and whether Clu is cloaked.

## Trial of Jev with game facts

The same 20 typed questions, on one made-up situation, through the local relay:

| Given to Jev | Right |
|---|---|
| Facts already worked out ("nearest enemy: Recognizer, 60 m, behind Clu") | 20 of 20 |
| Raw positions, headings and walls | 15 of 20 |

Median answer 77 ms, 90th percentile 130 ms, slowest 339 ms. About $0.00003 a question. So **the game does the geometry; Jev only interprets the question.** This is a small trial: real speech, with its mishearings, and more situations are still to be tried.

## To decide

Built with these suggestions; still open to change.

1. **How much may Bit give away?** Only what Clu could know, or more. Suggested: a little more than Clu, such as enemies within about 150 m even behind walls, so that it is worth asking; but never the whole map.
2. **Which button?** Suggested: hold T (it does nothing in Clu's game now) and, on a controller, the right stick click (not used by default). Both changeable under CONTROLS.
3. **RECOGNIZER too?** Suggested: after Clu's game works.

## Plan

### 1. Facts
- A new `src/simulation/bit-facts.js`: from the run, a short set of plain statements. No rendering, no network.
- First set: nearest enemy, its kind, distance and side (ahead, behind, left, right); whether it has seen Clu; what lies ahead, left and right (open, dead end, toward or away from the MCP); shields left and whether the beam is safe; health, cloak and turbo; nearest power-up, its kind and side; the super tank.
- Whatever the first decision rules out is left out here, so Jev cannot reveal it.
- Reuses the dead-end and line-of-sight code behind `bit-hints.js`.

### 2. The request
- An optional `facts` field on the Bit request in `shared/jev-protocol.js`, checked and limited in size. The BIT program goes on working without it.
- The local relay takes one request at a time, 600 ms apart, shared with the enemies' own Jev requests. A question must go first, or be tried again, rather than be refused.
- The public worker has to be deployed **before** the site that uses it.

### 3. Typed questions first
- A development-only text box, to tune facts and wording without a microphone.
- A fixed list of questions and situations with the right answers, run by hand against Jev and kept for comparison when the wording changes.

### 4. Listening
- Use the browsers' own speech recognition (Web Speech API, `SpeechRecognition` or `webkitSpeechRecognition`), as the BIT and MCP programs do. Chrome and Safari have it, Firefox has it off by default, Edge is listed as without it (caniuse, December 2026; try it). Detect it; never go by the browser's name.
- Where offered, use its newer options: recognition on the player's own computer (`processLocally`, after `available()` and `install()`; the language pack is a download) and a list of expected words (`phrases`: Recognizer, MCP, Clu, Bit, Sark). Which browser versions have them is not confirmed.
- Decided (December 27, 2026): only the browser's own recognition, no paid transcription service. Browsers without it do not get the feature. Keep listening in one small module (start, stop, text).
- Hold to talk. An open microphone would hear the engines, the cannon and Bit itself. Lower the game's sound while the button is held.
- Ask for the microphone on the first use only, never at the start of the game.
- Take over from the BIT program: closing the microphone before Bit speaks, ignoring its own "yes" or "no", and the wait for Bluetooth headsets to switch back.
- Where the browser has no speech recognition, offer nothing and leave the game as it is.
- The browser may send the recording to its maker's service to be recognized; say so where the microphone is first asked for.

### 5. Bit's manner
- On the button it comes out, or turns from leading the way, and hovers close; it leans in while waiting.
- Sure: "yes" or "no". Very sure: "yes yes yes", as in the film. Unsure, or no answer in about two seconds: it jitters and says nothing.
- Afterwards it returns to what it was doing. A question does not reset its visits or hints.

### 6. RECOGNIZER, if wanted
- Its own small set of facts (the way ahead, tanks, lifts and bridges); the same request, listening and manner.

## Risks

- **Confident wrong answers.** Jev may answer from a fact that is missing. State what is unknown, and count low confidence as unsure.
- **Speech recognition** differs between browsers, needs a connection in most, and will probably be the slowest part. Not measured yet.
- **The microphone can change the sound** on Bluetooth headsets while it is open.

## Checks

- Unit tests for the facts in known places of the maze, including that nothing ruled out is ever stated.
- Browser test with a stand-in for speech recognition: ask, answer, no answer, permission refused, restart in the middle of a question.
- Real play with speakers, wired and Bluetooth headphones. This needs a person.
