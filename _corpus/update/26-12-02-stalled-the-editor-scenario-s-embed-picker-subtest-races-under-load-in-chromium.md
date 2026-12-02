---
title: "stalled: the editor scenario's embed-picker subtest races under load in Chromium"
---

## Happened

stream/26-11-19-production-runs-a-release-the-cella-cli-promotes-and-rolls-it-back-and-a-private-preview-follows-main change qyonmxwrtyvtzzpowsyqkkmvpxpxlvvo (the preview's smoke check looks for the Test accounts list) is built, amended and pushed at 538e98dcc, but its gates failed twice, both times only on e2e/editor, Chromium, subtest 'puts the caret after a picked embed, and browses its picker by arrow without picking' (editor.test.ts:808, 'the arrows reach a motion, which takes the focus': document.activeElement had no data-value after two ArrowDowns). The change touches only the CLI (release.rs; the stack below it refactors test.rs without changing behaviour), and its stack's cli.rs reaches every scenario, so the whole e2e runs on 3 workers. At the same commit, e2e editor alone passes 3 of 3 (117 passed each), and main's head 0f300461f passes the full e2e on 2 workers (33.2 min). The subtest is new on main (c31fb2642, 1 Dec) and asserts the focus right after two key presses with only settle() between, so it fails whenever the motions list has not loaded by then, as under the box's load (15 on 16 cores). Any change whose diff reaches every scenario hits it.

## Next

Make the subtest wait for the picker's list to hold a motion, and for the focus to reach one, before its assertion (editor.test.ts:801-808), as a fix on main; then the dispatcher hands this change back to gate and land.

