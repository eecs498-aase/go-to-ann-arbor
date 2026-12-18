NOT-READY

1. What are the audited physical cafe/bar counts, complete source-group memberships, explicit alias/grouping overrides, representative entrances/opening identities, and required defect corrections? §4 explicitly makes this audit an implementation-readiness blocker but provides only the raw 39/23-sign baseline. (doc: §4 introductory audit requirement; `Web/js/drink-quests.js`)

2. What exact spawn coordinates, sidewalk-facing heading, supporting surface, and collision evidence have been verified within 20 m of (598, 106) on full and streaming tiers? The document states that this required evidence remains outstanding. (doc: §2 “Starting and ending a run”; §4 `Web/js/drink-quests.js`; “Implementation validation and completion criteria”)

3. Which elapsed-clock source is qualified for browser and Lamp preview, and what measured suspension behavior and wall-clock-discontinuity tolerance should its implementation use? The document requires qualification before availability but supplies neither a chosen source nor qualification results. (doc: §2 “Timing, leaving, and development edits”; §4 `Web/js/main.js`; reference: `Web/lamp-game.js`)

4. What are the browser and Lamp preview persistence qualification results, including actual storage context/session isolation and false/throw-without-mutation behavior? Source inspection establishes the localStorage mapping, but the required host evidence remains explicitly outstanding. (doc: §4 source-contract table and `Web/js/main.js`; reference: `Web/lamp-game.js:70`)

5. What precisely makes two supporting surfaces a “compatible continuous exterior walking surface/floor”? For example, should adjacent pavement, sidewalk, and entrance steps qualify together, and what continuity criteria distinguish them from another floor? Existing `getGroundHeight` selects heights without returning the surface identity or compatibility relationship required by the proposed adapter. (doc: §4 `Web/js/drink-quests.js`, purchase geometry contract; reference: `Web/js/controllers.js:2434`)

6. How should the cylinder sweep handle supporting-ground contact and changes in support height along slopes or steps: does its base follow the walking surface or interpolate directly between endpoint heights, and which support contacts are permitted? “Every solid collider” and “Treat contact as blocked” do not resolve this, despite requiring unobstructed sloped/stepped entrance success. (doc: §4 `Web/js/drink-quests.js`, `clearExteriorSegment` contract; `tests/drink-quests.test.mjs`; references: `Web/js/controllers.js`, `Web/js/building-collision.js`)

7. What minimum host coverage is required to accept the feature as complete? The document permits each unqualified host to remain unsupported, while requiring playable quests; it does not say whether browser support, Lamp preview support, or both must ultimately pass qualification. (doc: §4 `Web/js/main.js`; “Implementation validation and completion criteria”)
