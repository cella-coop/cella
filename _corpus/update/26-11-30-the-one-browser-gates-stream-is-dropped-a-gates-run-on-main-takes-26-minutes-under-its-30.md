---
title: "The one-browser gates stream is dropped: a gates run on main takes 26 minutes, under its 30"
about: stream/26-11-14-a-version-s-own-gates-drive-one-browser-and-the-train-drives-all-three
health: on-track
---

## Happened

- **What fired.** The hold on [the one-browser gates stream](https://corpus.pub/workshop/cella/stream/26-11-14-a-version-s-own-gates-drive-one-browser-and-the-train-drives-all-three) waited on the parallel e2e stream landing. It came due at 22:35 CET on 30 Nov. Its default: once both streams ahead of it had landed whole, measure a gates run on main, then lift it at rank 16 if the run took 30 minutes or more, or drop it if it took less.
- **Both have landed whole.** The template database stream landed on 14 Nov. [The parallel e2e stream](https://corpus.pub/workshop/cella/stream/26-11-14-cella-s-e2e-scenarios-run-in-parallel-each-worker-on-a-database-and-ports-of-its-own) merged into main on 16 Nov, its four changes with it.
- **The measure is under 30 minutes.** Its last change wrote down what a gates run takes, in [cella's Gates doc](https://corpus.pub/workshop/cella/doc/apps/org/rs/index#gates). The run at 0f6e8fd on 15 Nov took 26 minutes, at a typical load on the box. The e2e took 11 of those minutes, on three workers. On 14 Nov, before parallel workers and the template database, a run took 58 minutes. The same doc records 40 minutes at e98b1d4 under a load near 30. Three workers split that load, but cannot remove it.
- **Dropped, as the default says.** It was the operator's third stream, to be built only if the first two left the train slow. Its intent is on main besides: e80ffb55f (16 Nov) has a version's own gates drive Chromium alone and the whole suite drive all three browsers. The operator's ruling of 19 Nov then moved the whole suite from the merge to main's push and the release. So nothing is left for it to build.

## Next

- Nothing waits on it. To undo this, send me a message about the stream: I restore it from its versions and plan what it should still do, at the rank you name.
