# Echo the Carillon

## What the player does

Walk to Burton Memorial Tower or use its existing Teleport entry and switch to Walk. Within 30 meters of the arrival point, a **Play the bells** button opens a small panel. Four labeled pads represent the tower’s G, F, E♭, and B♭ bells. Watch the pads light up in order, then repeat the sequence by clicking, tapping, or using Tab and Enter. Each cue has a visible flash and a short bell tone, so the game is playable with sound off.

Each run starts with three notes. Clearing a round adds one note to the same sequence, up to five. There is no response timer. A wrong note ends the run and shows the expected note and how many rounds you cleared. Clearing all three rounds shows a success message. **Play again** starts a fresh sequence.

## How it fits the game

- Use the Burton entry in `TELEPORT_LOCATIONS` and the player’s horizontal position and travel mode in `Web/js/main.js` to show the entry button. Use a native dialog in `Web/index.html` and suspend world controls while it is open, following the full-map input handling in `main.js`.
- Keep the round logic in `Web/js/carillon-challenge.js`. A run holds one five-note pattern, the current round, the next answer index, and the phase (watch, answer, round passed, or finished). The dialog shows the current phase and accepts answers only after the preview. Preview cues have a brief gap so consecutive strikes on the same pad remain distinct.
- Add a single-note playback helper to `burton-bells.js` using the existing bell sample and pitches. Route it through the game’s audio mix so mute still works. Keep the run in memory. Closing the panel, leaving range, or resetting cancels pending cues and clears the run.

## Build and verify

1. Get one three-note round playable with a fixed sequence and visual cues. Check entry on foot near Burton, correct and wrong answers, and ignored input during preview.
2. Add the longer rounds, replay, and sound. In Chrome, finish all three rounds with sound on and off. Close mid-preview and reopen, check that old cues stay canceled, and verify that normal movement resumes.
