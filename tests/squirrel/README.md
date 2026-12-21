# Squirrel rebuild checks

Run the deterministic regression suite from the repository root:

```sh
node --test tests/squirrel/runtime.test.mjs
```

It uses Node's built-in runner without dependencies. Node 22+ is recommended. The suite imports the actual rendering-independent movement, climbing, camera, and mission modules. It checks observable outcomes with a simple terrain/collision/rig adapter.

Run the real-browser integration suite on macOS with Chrome:

```sh
node tests/squirrel/browser-smoke.mjs
```

Set `CHROME_PATH` for a different Chrome executable. The browser script needs Node 22+ for built-in WebSocket support. It starts a localhost server on an available port, uses a fresh temporary Chrome profile, and closes it afterward. Screenshots default to the system temporary directory under `squirrel-rebuild-smoke`; set `SQUIRREL_TEST_OUTPUT` to choose another location. GPU rendering requires a compatible local Chrome/graphics setup.

The server exposes controller/camera/mission handles only in the served test response; production source files are unchanged. The test freezes automatic controller/camera/mission updates and advances them deterministically while the real scene still renders. It places the player at relevant test locations and triggers gameplay through actual updates. It is an integration check, not a claim that the full chase was played manually or that every input device was tested.

Browser coverage: mode entry, close chase preset, food mesh attachment, capture/retry/pause, animated pedestrian head perch/follow/leap/shake-off, tree escape, outward takeoff and camera orbit continuity in chase/action views, glide pullback and landing, three mission rewards/trophies, belly morph, reload persistence, replay, full reset, and visibility after switching to walking.

See the repository's `SQUIRREL-VERIFICATION.md` for the recorded result and limitations of the rebuild run.

For focused tree takeoff/glide/camera verification without unrelated mission and pedestrian scenarios:

```sh
SQUIRREL_CAMERA_ONLY=1 node tests/squirrel/browser-smoke.mjs
```
