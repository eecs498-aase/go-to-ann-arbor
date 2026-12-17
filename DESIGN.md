# Echo the Carillon

## What the player does

Walk to Burton Memorial Tower. For a repeatable arrival, select **Walk** first, then choose **Teleport → Burton Memorial Tower**. Within 30 meters of the arrival point, choose **Play the bells** or press **U** when the button is visible and the map is closed. Four labeled pads represent the tower’s G, F, E♭, and B♭ bells. Watch the pads light up in order, then repeat the sequence by clicking, tapping, or using Tab and Enter. Press **Esc** to close the panel. Each cue has a visible flash and a short bell tone, so the game is playable with sound off.

Each run generates one five-note pattern. Round 1 previews its first three notes, round 2 previews its first four, and round 3 previews all five. After clearing either of the first two rounds, choose **Next round** to start its preview. There is no response timer. A wrong note ends the run and shows the expected note and how many rounds you cleared. Clearing all three rounds shows a success message. After either result, **Play again** generates a fresh pattern and starts at round 1.

## How it fits the game

- Use the configured `TELEPORT_LOCATIONS.burton` point and the player’s horizontal position in `Web/js/main.js` for the 30-meter check. Show the entry button in Walk mode and exclude bus passengers. Handle **U** in the city’s existing shortcut handler and show it on the button. Use a native dialog in `Web/index.html` and preserve native Tab and Enter inside it. On open, clear world input and zero the walker’s horizontal speed at their current position. On close, restore world input and require a fresh press for any keyboard key held through the handoff.
- Keep the round logic in `Web/js/carillon-challenge.js`. A run holds one five-note pattern, the current round, the next answer index, and the phase (watch, answer, round passed, or finished). The dialog shows the current phase and accepts answers only after the preview. Preview cues have a brief gap so consecutive strikes on the same pad remain distinct.
- Put the single-note helper in `Web/js/burton-bells.js`. It uses the cached quarter-bell sample and the tower’s G, F, E♭, and B♭ pitches. `CityAudioSystem` sends the mini-game’s short strikes through the existing mix and master volume. It plays only while sound is enabled and the audio context is running. Muted or unavailable sound skips a strike without queuing it. The visual preview and answer timing run independently of audio.
- The mini-game has its own note voice, separate from the tower’s scheduled chimes. Each flash and each pad press during the answer phase plays its note. A new strike replaces the previous mini-game note. Closing the panel, leaving range, or resetting cancels pending previews, stops the active mini-game note, and clears the run. The audio lifecycle also stops that note on mute, tab hide, or disposal.

## Build and verify

1. Get one three-note round playable with visual cues. Opening the panel immediately previews G → F → F. The dark gap between the Fs must be visible. Keep the result visible until **Close**. Reopening previews the same sequence from its first cue. In Chrome, use **U**, Tab and Enter, and **Esc** to complete the round without a mouse. Open while holding **W** and confirm the walker stops at their current position. Keep holding **W** through **Esc**, then release and press it again to verify movement resumes on the fresh press. Check ignored input during preview, distinct outcomes, and cancellation when closing and reopening mid-preview.
2. Add the three rounds and replay with visual cues. In Chrome, complete a full keyboard run and check that each preview extends the same pattern. Replay and fail in round 2 to verify the one-round result. Close during a later preview and check that its cues stay canceled and normal movement resumes.
3. Add bell audio. In Chrome, check the pitches of preview and answer notes with sound on, complete a round muted, then close mid-preview and reopen to check that the old strike stops and its remaining cues stay canceled.

Listening remains unverified. The Chrome master-mix recording covers G and E♭ in preview and answer playback. Before the final PR, have someone with audio listen in Chrome for distinct pitches and clean decay on G, F, E♭, and B♭, and check for clicks or abrupt cutoffs during quick note replacement and a mid-preview close.
