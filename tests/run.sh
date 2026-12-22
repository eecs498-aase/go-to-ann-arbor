#!/bin/bash
# Every test that runs in Node, in one go: ./tests/run.sh, or ./tests/run.sh name to run only the files whose path has
# `name` in it. Needs Node 22 or later. (The witch's and the vibe's run in Chrome: python3 run-tests.py. The squirrel's
# drives the whole game: diag-squirrel/test-squirrel.mjs.)
cd "$(dirname "$0")/.." || exit 1
NODE="${NODE:-node}"
want="${1:-}"
failed=()
passed=0

# run LABEL COMMAND...: said only when it fails
run() {
  local label="$1"; shift
  [[ -n "$want" && "$label" != *"$want"* ]] && return
  local out
  if out=$("$@" 2>&1); then passed=$((passed + 1)); echo "ok    $label"
  else failed+=("$label"); echo "FAIL  $label"; echo "$out" | grep -E "^✖|^not ok|Error|expected|actual" | head -12 | sed 's/^/        /'
  fi
}

for f in tests/*.test.mjs Web/js/*.test.mjs Assets/Tests/*.test.mjs; do run "$f" "$NODE" --test "$f"; done
for f in tests/quests/*.test.mjs; do run "$f" "$NODE" --test --import ./tests/quests/setup.mjs "$f"; done
for f in Assets/Tools/test-*.mjs; do
  # (the jets' and a few others' need the game's three.js, which native/host/run-node.mjs maps)
  if grep -q "from 'three" "$f" || [[ "$f" == *police-jet* ]]; then run "$f" "$NODE" native/host/run-node.mjs --test "$f"
  else run "$f" "$NODE" "$f"; fi
done

echo
echo "$passed files passed, ${#failed[@]} failed"
[[ ${#failed[@]} -eq 0 ]]
