---
title: "stalled: stream/26-11-26-cella-s-architecture-docs-follow-the-new-model change nlkytvmksxqvzqrstnmsrpyytyqzsznp waits on change lrpsttpppklqywyutmroktpynuuxroso landing"
---

## Happened

The dispatcher handed out the architecture docs stream's change 2 (a command decides and its events evolve the state, and an agent is a user with an operator). It is built, rebased onto main 1756a73c, and its gates pass at 89a29c31 (cella-check, cella-test, site-check), but corpus change release --entry refuses it: change 1 (lrpsttpppklqywyutmroktpynuuxroso, an app is core, feats, grafts and plugins, held by five axioms) lands first, and it is planned and unclaimed. The stream is pushed at 148b6508; the claim on change 2 is released without a version.

## Next

Hand change 1 (stream/26-11-26-cella-s-architecture-docs-follow-the-new-model change lrpsttpppklqywyutmroktpynuuxroso) to a lane first, or have the dispatcher skip a change whose stack below it is unlanded; change 2 then proposes as it stands.

