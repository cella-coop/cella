---
title: The e2e-data stream is back in the queue at rank 4, its rebase next
about: stream/26-11-15-an-e2e-scenario-makes-its-own-data-the-suite-runs-in-stages-and-cella-check-holds-a-new-one-to-both
health: on-track
---

## Happened

- **What fired.** The hold on [An e2e scenario makes its own data, the suite runs in stages, and cella check holds a new one to both](https://corpus.pub/workshop/cella/stream/26-11-15-an-e2e-scenario-makes-its-own-data-the-suite-runs-in-stages-and-cella-check-holds-a-new-one-to-both) came due at 01:00 CET today. It held this tech-track stream while the review backlog kept cella's builds to one worker, so the seven streams ranked ahead of it went first. Its default: lift the hold at rank 4, its rebase next.
- **Decided: the hold is lifted**, and the stream stands at rank 4. This is the hold's default, and only its place in the queue changes, so it can be undone.
- **Its next change is already planned**: a rebase onto main through the conflict in `apps/org/core/shells/cli/src/test.rs` and `apps/org/rs/index.md`. Of its other changes, the seed check has passed its gates once; the fixture rule, the staged suite and the two `cella check` rules wait behind the rebase.

## Next

- A lane takes the rebase when the streams ranked ahead of it leave a worker free; nothing is ready for you to review until it lands.
- **To reverse this**, send me a message about this stream, for example to hold it again until the backlog drains. I will plan that as the reversal.
