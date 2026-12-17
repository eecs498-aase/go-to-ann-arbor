# Unit tests

Unit tests for the landmark tours (`Web/js/tour-data.js` and `Web/js/tour-play.js`). They use Node's built-in test runner, so there is nothing to install. Node 20.6 or newer is needed.

From the repository root:

```sh
node --test
```

To run one file, or one test by name:

```sh
node --test tests/tour/tour-play.test.mjs
node --test --test-name-pattern="HOLD" tests/tour/
```

## What's here

| File | Tests |
| --- | --- |
| `tour/tour-data.test.mjs` | The tours against the city's data. Every stop is a real viewpoint and is named. Each fact fits its card. Each tour has 3 to 8 stops. Consecutive stops are farther apart than the arrival radius. |
| `tour/tour-format.test.mjs` | `distance()`, `clock()` and `resolveTour()`: the panel's feet and miles, the notices' times, and the lookup of stops in `city-config.js` |
| `tour/tour-play.test.mjs` | `TourPlay`, played frame by frame. Covers the Tours menu, starting, arriving, jumps, finishing and best times, quitting, the player's own route, saving and resuming, and `dispose()`. It also follows every tour's GPS route to the end. |

## How it works

The game's modules are meant to run in a browser, so `support/` stands in for what they expect:

- `support/env.mjs` is imported first by every test file. It registers the module hooks and installs the fake page. Test files then load the game's modules with `await import(...)`, so the hooks are in place first.
- `support/hooks.mjs` loads `Web/`'s `.js` files as ES modules. It also swaps in `lamp-game-stub.mjs` for `Web/lamp-game.js`, the Lamp runtime, which needs a browser window as soon as it loads.
- `support/lamp-game-stub.mjs` has the runtime's `log`, `save` and `load`, kept in memory, with `logs`, `store`, `saves` and `reset()` for the tests to inspect.
- `support/fake-dom.mjs` is the small slice of the DOM that TourPlay uses: elements, classes, text, `data-*` attributes, bubbling clicks with `AbortSignal`, simple selectors and a popover's open state.
- `support/tour-harness.mjs` provides `makeTour()`: a TourPlay with a fake player, map, notice, chime, menu and HUD. It also has helpers to wait, walk to a point, and follow the GPS route until the tour ends.
