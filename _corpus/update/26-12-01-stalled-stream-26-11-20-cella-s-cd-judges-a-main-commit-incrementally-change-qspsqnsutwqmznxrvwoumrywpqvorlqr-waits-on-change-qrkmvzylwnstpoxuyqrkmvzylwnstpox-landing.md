---
title: "stalled: stream/26-11-20-cella-s-cd-judges-a-main-commit-incrementally change qspsqnsutwqmznxrvwoumrywpqvorlqr waits on change qrkmvzylwnstpoxuyqrkmvzylwnstpox landing"
---

## Happened

The dispatcher handed out change 2 (a push of main runs the scenarios reached since the last green commit, and the whole suite runs nightly) while change 1 (the feat check emits the reach map, and cella test e2e --since reads it) has not landed: the reviewer passed it at version 14 on 27 Nov, and no build of it is kept. Change 2's docs were brought up to date (the Gates doc's and operations' updated dates), the stream was rebased onto main at e09e4235 and pushed, and the gates passed at 016675ee6 with all 114 scenarios, since the diff touches corpus.toml. Its entry is left on the stream as a remark at version 21. corpus change release refuses it, because change qrkmvzylwnstpoxuyqrkmvzylwnstpox lands first.

## Next

Change 1's version, now rebased as the stream's version 21, is proposed and approved, and the merge queue lands it. Then the dispatcher hands out change 2 again, and its lane proposes it with the entry remarked on version 21. The dispatcher should not hand out a change whose lower change has not merged.

