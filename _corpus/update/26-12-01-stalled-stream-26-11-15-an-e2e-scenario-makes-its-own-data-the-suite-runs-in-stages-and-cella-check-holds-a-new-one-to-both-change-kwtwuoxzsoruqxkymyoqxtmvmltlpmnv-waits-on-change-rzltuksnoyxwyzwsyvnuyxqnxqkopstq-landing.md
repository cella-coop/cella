---
title: "stalled: stream/26-11-15-an-e2e-scenario-makes-its-own-data-the-suite-runs-in-stages-and-cella-check-holds-a-new-one-to-both change kwtwuoxzsoruqxkymyoqxtmvmltlpmnv waits on change rzltuksnoyxwyzwsyvnuyxqnxqkopstq landing"
---

## Happened

The dispatcher handed out change 2 (each scenario names its fixture) while change 1 (Lanterne's seed checked against the migrations), proposed on 30 Nov, has not landed. Change 2 was fixed (the own fixture now enables project in its assembly, which main's enabling guard requires) and gated green at 51c2c874 on main e33e8935, its entry left on the stream as a remark; corpus change release refuses it: change rzltuksnoyxwyzwsyvnuyxqnxqkopstq lands first.

## Next

Change 1's version is approved and the merge queue lands it; then the dispatcher hands change 2 again, and its lane gates it at its commit and proposes it with the entry remarked on the stream. The dispatcher should not hand out a change whose lower change is proposed but unmerged.

