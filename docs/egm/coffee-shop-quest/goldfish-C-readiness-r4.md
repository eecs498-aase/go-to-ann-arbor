NOT-READY

1. What happens when the initial preparation write or activation write fails: does preparation immediately terminate, or remain locked for Retry saving? If retry may continue preparation, which substates resume, and how are targets and the attempt counter preserved? (§4, `quest-profile.js` and `quest-system.js`; §2, “Money and durable progress”)

2. After `clock_changed`, how can another attempt become available? Must the page reload, may a fresh Start establish new clock origins, or must the original adapter recover? Retaining the specified baselines can cause every subsequent sample to fail after a performance reset or sustained backward wall-clock adjustment. (§4, `shop-hours.js` and `main.js`)

3. What exact name-normalization algorithm defines grouping and persistent destination identity? The document requests NFKC/case/whitespace/punctuation/accent fixtures but does not specify punctuation removal versus replacement, accent folding, or operation order. (§4, `drink-quests.js` and `tests/drink-quests.test.mjs`)

4. What constitutes a “well-formed archival ID,” including its serialization and escaping rules? The document specifies destination-ID components but no grammar against which historical IDs can be validated without consulting the current catalog. (§4, `quest-profile.js` and `drink-quests.js`)

5. If temporary bodies occupy every otherwise valid start candidate, should preparation wait and rescan until clearance or timeout, or immediately fail `unsafe_spawn`? “Temporary obstruction of the start keeps control locked” conflicts with the bounded scan’s unconditional “no valid point” failure unless structural failure and temporary occupancy have separate outcomes. (§2, “Destination selection and navigation”; §4, `drink-quests.js`)

6. During hot reattachment before initial foot placement, should the player retain their existing transport mode? Main’s instruction that hot restoration “retains person mode” does not explain this substate, where placement has not occurred and preparation may still be cancelled while preserving transport. (§2, “Starting and ending a run”; §4, `quest-system.js` and `main.js`)
