# Campus Skills acceptance record

Baseline at 5e93bc6, Chrome 158.0.8127.108, 1280 × 800, isolated profile at http://127.0.0.1:8498.

| Check | Status | Expected | Observed |
| --- | --- | --- | --- |
| Starter scene and vehicle | Pass | Scene loads and F exits car | Loading screen cleared, F changed CAR to PEDESTRIAN with Get in prompt on S Main St. |
| Physics baseline | Pass | 8.2 m/s, 800 N, 1.4 m/s cap | Starter controllers.js uses these forward target, push force and cap values. |
| Chase minimap source | Pass | One nearest pursuer | Single pursuer slot and one flashing police marker in city-map.js. |
