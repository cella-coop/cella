---
title: The motion rename's docs fix is handed out again, its hold lifted at its default
about: stream/26-10-31-the-decision-feat-registers-motion-kinds-and-migrations-are-rewritten-until-launch
---

## Happened

The hold on [the decision feat stream](https://corpus.pub/workshop/cella/stream/26-10-31-the-decision-feat-registers-motion-kinds-and-migrations-are-rewritten-until-launch)
came due at 06:00 CET on 9 December with no answer, and the planner
applied its default: the hold is lifted, and the stream is handed out at
rank 1 again. The stream's next change brings `conflicts.md` up to date
with the motion feat's ops and grafts as the rename left them. It touches
docs only.

The hold kept cella's only ready change from taking the lane the corpus
review fix needed. That fix, reviews run on Sonnet or Opus by difficulty,
never on OpenRouter, with a daily floor, has landed in corpus (`c15f4bdf`),
so nothing now needs the hold. Lifting it can be undone.

The change still names its model as `claude-sonnet-5`, which no plan
serves; `claude:sonnet` is the name a plan serves. Correcting it rewrites a
pushed commit, which this session was not allowed to do, so the change
stands as it was planned. The remark on the stream says so.

## Next

A builder takes the change, which carries no code. If the dispatcher passes
it over because no plan serves its model, the doctor hands the stall back to
the planner, which then replans it as a new change naming `claude:sonnet`.
To hold the stream again, message the planner about it and the planner
plans that as the reversal.
