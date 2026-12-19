# Pet feature regression tests

Run from the repository root in a Python virtual environment.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium --only-shell
python3 tests/pet_picker.py
```

Each workflow starts with fresh Chromium storage. The test suite replaces
the city entry point with picker setup using the game's HTML, CSS, Lamp
storage and picker module. Touch uses a 390 × 844 viewport. The companion
checks exercise the controller, collisions and camera in a small scene
without starting the city renderer.
The console check ignores the optional Lamp build script missing from a
static checkout.

The suite runs six workflows.

- `regression` covers selection, persistence, and both HUD indicators.
- `failed_save` checks that switching or unequipping preserves the previous pet when a write fails.
- `touch` exercises the compact Pets toolbar using touch events.
- `models` validates the procedural models and poses.
- `companion` covers following, collision checks, walking transforms, cockpit visibility, and travel transitions.
- `sounds` covers call timing, passenger-seat positioning, silence while offscreen or unequipped, and offline audio rendering for each species.

Follow the [manual pet testing checklist](pets-manual-checklist.md) for the complete game and physical input devices.
