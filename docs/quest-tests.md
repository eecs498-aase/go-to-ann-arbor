# Quests and conversations test plan

Run `node --test tests/*.test.mjs` from the repository root with Node 24 or later. The quest suite uses Node module hooks to substitute rendering and terrain dependencies. It drives the real quest definitions, dialogue handlers, progress records and tracker with simulated player positions and DOM events.

## Automated regression cases

1. Check the roster and identifiers. For every quest and ending, decline, accept, ask for a hint, complete each objective in order, return to the giver, claim the expected souvenir and revisit. Verify destinations, completed steps, dialogue and progress notifications. Reload serialized progress during the route and after completion.
2. At vehicle pins try the wrong mode, insufficient speed, excessive distance or height, a busy overlay and police pursuit. Each must leave progress unchanged. Resume movement and verify a single advance.
3. Talk to both locals without creating progress. Exercise keyboard filtering, controller selection and cancellation, touch prompts, facing, distance and obstructed sight. Interrupt dialogue and verify recovery without accidental acceptance.
4. Accept multiple quests. Switch tracking and check that destinations follow progress. Restore mixed valid and corrupt saves and reject impossible step orders or unearned rewards.

## In-game checks

Follow the [milestone checklists](quests-and-conversations-plan.md#implementation-milestones-and-review-checkpoints) on a running build. Check marker visibility, map pin selection versus teleport, manual waypoints, journal layout, actual controller and touch input, and persistence across a browser restart. Play each route from normal arrival through return on foot. Record the route, input device, expected result and observed issue for any blocked path, vehicle access, parking or docking problem. Simulated positions cannot establish physical reachability.
