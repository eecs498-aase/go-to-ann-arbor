# Round 2 suggestions and dispositions

Date: 2026-12-17. Authorization: the user requested suggestions based on the three reports, acceptance/application, completion of A/B/C, and an assessment of another round.

The independent reports remain unchanged in `goldfish-A-comprehension-r2.md`, `goldfish-B-critic-r2.md`, and `goldfish-C-readiness-r2.md`. After all three reports were saved, the existing C session received a follow-up allowing those three reports as additional sources solely to propose amendments. This was a report-based synthesis, not another independent review. The twelve grouped recommendations below summarize that response rather than reproduce it verbatim. Exact applied old/new passages are preserved in `goldfish-r2-applied-changes.md`; the reviewed baseline is `design-reviewed-r2.md`.

## Suggestions accepted

| Suggestion | Findings addressed | Disposition and concrete design amendment |
| --- | --- | --- |
| 1. Retain state through real hot edits | B1 | Accepted. Main retains plain session data through stable `keep(..., { lasting: true })`, without changing dependencies. Current manager/profile implementations and adapters rebind to it; obsolete closures do not survive. Added actual-module-edit verification rather than treating fake reattachment as proof. |
| 2. Define support compatibility and sweep trajectory together | B2–3, C5–6 | Accepted. Descriptors include provider, stable owner, support kind, floor/deck, and geometry revision. Resolve the support actually carrying the player. A straight local supported connection, continuous slope trajectory, stationary 0.6 m step allowance, and conservative cylinder sweep determine compatibility; equal keys alone do not. Gaps, disconnected floors, and ambiguous supports refuse purchase. Supporting contact is allowed; obstacle contact remains blocked. |
| 3. Enumerate collision sources without invoking movement | B4 | Accepted with coverage clarification. Controllers expose pure queries over current walking sources, including colliders/buildings, parked bodies, loose boats, own car/trailer, and trains. Main supplies additional person-obstacle providers used outside controllers; the audit must verify complete coverage. Mutating movement/collision callbacks cannot serve as purchase queries. |
| 4. Separate structural defects from temporary occupancy | B5 | Accepted. Structural entrance failure blocks its category; a temporary vehicle/boat/train obstruction merely refuses the affected purchase, keeps the timer running, and never rerolls targets. Start obstruction cannot unlock an unsafe player. |
| 5. Specify remote resolution on streaming tiers | B6 | Accepted as an explicit contract requiring audit proof. Persistent ownership/floor/collision/terrain/support records establish remote structural validity without requiring distant attached meshes. Local purchase actions require current nearby readiness and dynamic clearance. Missing meshes alone prove neither validity nor a defect. |
| 6. Make unlock a precise sampled transition | B7 | Accepted. Expensive checks precede a revision-bound validity certificate. The final sampled synchronous transition checks clock health, expiry, revisions/state, and a certified interval, then immediately enables control and establishes the 240-second deadline. No storage, traversal, rendering, or subscriber callbacks occur between that sample and enabling control. |
| 7. Close native popovers before opening quests | B8 | Accepted. Dismiss native top-layer popovers through existing main behavior, suppress their pending/held activation, then establish modal ownership and focus restoration to the current quest opener. Do not reopen dismissed popovers. |
| 8. Provide semantic touch purchasing | B9 | Accepted with a correction to the scope rationale. `touch-controls.js` is already one of the twenty scoped files. It gains suppression of the existing transport pointerdown action; a quest-owned semantic click-only button in index/UI/main handles taps, keyboard, and assistive activation through the same manager operation. Added duplicate-input integration checks. |
| 9. Exclude rejected purchases from pending terminal persistence | B10 | Accepted. Pending persistence contains failure-status replacements only. A failed third-purchase success/reward is never queued or retried; later failure is constructed from the last committed record. Successful terminal success cannot queue another reward after cleanup/position faults. |
| 10. Test production clock calculations directly | B11, C3 in part | Accepted. Production world-hour math, dated segments, fixed projections, and pure health comparisons belong in the already scoped `shop-hours.js`. Main supplies host samples/read-only helpers and synchronizes rendering. Tests import these production functions, separately from supplied schedule-segment fixtures. Host suspension qualification remains outstanding. |
| 11. Treat numeric exhaustion as availability | B13 | Accepted. Nonnegative safe-integer balances/counters require representable next-counter and possible balance transitions before Start. The current completion delta is +3,500 cents. Refusal preserves the record and exploration and is distinct from a storage fault. |
| 12. Keep evidence and host-policy choices outstanding | B12, B14, C1–4, C7 | Accepted as explicit blockers, not fabricated results or silently chosen product policy. Added browser storage-context sharing expectations, separation across projects/installations, outstanding preview-sharing and minimum-host decisions, and explicit missing catalog/spawn/elapsed/storage evidence. Out-of-scope corrections still require an amendment. |

No gameplay requirement was rejected or changed: both day/night definitions, open-through-window selection, wallet rules, guidance, start location, and accepted route difficulty remain as agreed. The touch-control rationale was corrected against the actual existing scope. No extra modules, feature implementation, or fabricated audit results were added.

## Convergence and unresolved work

A accurately recovered the intended gameplay and lifecycle; no material comprehension mismatch required a gameplay change. A, B, and C independently distinguished checked source facts from missing rendered or host evidence. B and C independently identified the support/clearance contract as underspecified. These are substantive findings, not wording nits.

The written support and sweep contracts now answer C5–6, subject to fresh review and implementation feasibility evidence. C1–4 remain open: complete grouped physical counts/overrides/entrance audit, bounded spawn coordinates/heading/support proof, measured elapsed-source behavior/tolerance, and browser/Lamp storage qualification. C7 remains a product decision: whether release requires qualified browser alone or both browser and Lamp preview. B12 additionally requires deciding preview wallet sharing across plays/reloads/instances. The doc now identifies these choices instead of inferring them from runtime source or comments.

Evidence owner: the implementer/audit operator records actual full/streaming observations and correction ownership. Product-policy owner: the user/design owner selects minimum host coverage and preview wallet lifetime. This documentation pass has no running-game/preview qualification results and does not claim any. Injected tests cannot substitute for those results.

## Completion and next round

- Goldfish A, round 2: **complete**; raw comprehension report saved.
- Goldfish B, round 2: **complete**; all fourteen findings dispositioned.
- Goldfish C, round 2: **complete**; NOT-READY report and subsequent suggestion synthesis processed.
- Round 2 reviews and dispositions: **complete**. Post-amendment independent validation: **not performed**.
- Design readiness: **not-yet**. Human review gate: **pending**, unchanged.

**Another round is needed.** First resolve the host-policy choices and record the catalog/spawn/host audit results (amending scope if needed); then review the amended document with fresh A/B/C sessions. This round made substantive changes, so its initial reports cannot certify the new document. Do not run another automatic round now: the user requested an assessment after these three, and repeating reviews before the missing inputs are available would consume usage without resolving those blockers.
