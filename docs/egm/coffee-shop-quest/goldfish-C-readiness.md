---
feature: coffee-shop-quest
reviewer: C
round: 1
date: 2026-12-17
status: complete
design_doc_path: docs/designs/coffee-shop-quest.md
original_verdict: NOT-READY
disposition: all-13-suggestions-accepted-and-applied
---

# Goldfish C: implementation-readiness report, round 1

The report below is the original response from this chat, before the user accepted all 13 proposed dispositions and requested the design update and C R1 completion. Completion records the review and its accepted dispositions; it does not replace the original verdict with a fresh READY verdict or resolve the overall human review gate. The prompt and numbered dispositions are recorded in GOLDFISH.md.

NOT-READY

1. Which raw-storage API and namespace must the profile adapter use to match `save('questProfile', ...)`, including Lamp previews? The document requires raw reads but does not establish that contract. (doc: §4, `Web/js/main.js`)

2. How does persistence recover after a failed write: automatic retries, an explicit Retry action, or a reload? If terminal persistence failed, what must successfully commit before money actions become available again? (doc: §2 “Money and durable progress”; §4, `Web/js/quest-profile.js`)

3. What determines whether a purchase committed strictly before the deadline when validation occurs before expiry but the storage write returns afterward? Should that purchase count, and how is an already-written success reconciled otherwise? (doc: §2 “Timing, leaving, and development edits”; §4, `Web/js/quest-system.js`)

4. What happens when the purchase record commits but saving the player’s position fails? May the purchase be acknowledged despite the position-survival requirement, or must another recovery mechanism handle this partial save? (`Web/js/main.js`, `savePlayerState()`; doc: §4, `Web/js/main.js`)

5. What exact name-normalization, 12 m grouping, and canonical-member rules define destination identity? For example, do three matching signs form one group when successive pairs are within 12 m but the endpoints are farther apart? (doc: §4, `Web/js/drink-quests.js`)

6. Which entrance and business number govern a deduplicated venue when its source signs resolve to different owned bays? Existing bays derive business numbers from sign indices, so grouped signs can have different opening thresholds. (`Web/js/shop-types.js`, `bizNumber()` and `shopWallRow()`; doc: §4, `Web/js/drink-quests.js`)

7. Does any unresolved entrance disable its entire quest catalog, or may resolved venues remain selectable? Does an unresolved venue that is currently closed still block starting? The document requires explicit catalog faults but does not define their runtime scope. (doc: §4, `Web/js/drink-quests.js` and `Web/js/quest-ui.js`)

8. What supplies each destination’s broad area label, and what fallback applies when that source has no matching area? (doc: §2 “Destination selection and navigation”; §4, `Web/js/drink-quests.js`)

9. What exterior doorway offset and geometry-clearance test define a valid purchase point? Should clearance consider only building walls, or also other colliders and the player’s body width? (doc: §4, `Web/js/drink-quests.js`, “small exterior offset” and “injected geometry checks”)

10. Which explicitly referenced geography, address, and storefront-shader files establish the catalog fixtures, 318 S State anchor, door dimensions, and rendered opening comparator? Those implementation claims cannot all be verified from the named integration files. (doc: §4, `Web/js/drink-quests.js`, `Web/js/shop-hours.js`, and `tests/drink-quests.test.mjs`)

11. During a hot edit while preparation awaits readiness, does the replacement presentation restart readiness or inherit the pending operation? How are callbacks from the disposed presentation rejected when the retained attempt still has the same run ID? (doc: §2 “Timing, leaving, and development edits”; §4, `Web/js/main.js` and `Web/js/terrain.js`)

12. While the quest panel is open, are keyboard purchases and other world interactions suspended alongside movement? Controller and touch suspension are specified, but the keyboard purchase path’s behavior is unspecified. (doc: §4, `Web/js/quest-ui.js`, `Web/js/gamepad-controls.js`, and `Web/js/main.js`)

13. When the quest panel opens over the full map, what is the exact Escape/controller Back behavior and focus destination: close only the panel and restore map input, or close both overlays? (doc: §4, `Web/js/quest-ui.js`, “according to whether the map remains open”)
