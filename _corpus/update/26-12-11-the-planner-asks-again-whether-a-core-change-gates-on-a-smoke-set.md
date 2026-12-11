---
title: The planner asks again whether a core change gates on a smoke set
about: stream/26-12-10-a-change-reaching-every-scenario-gates-on-a-smoke-set-and-the-rest-run-after-merge
---

## Happened

Three deadlines came due at 18:00 CET on 11 Dec, and two of them are one question.

- **What a change to cella's core gates on**
  ([the stream](https://corpus.pub/workshop/cella/stream/26-12-10-a-change-reaching-every-scenario-gates-on-a-smoke-set-and-the-rest-run-after-merge)).
  The question asked on 10 Dec got no answer: does a change that reaches every browser scenario gate
  on a smoke set of under five minutes, with the rest run on main after the merge, or on every
  scenario in Chromium? The hold and the ask both came due. This was not decided by default. What a
  landing gate skips decides what reaches main unjudged, so the answer is the operator's, and the
  hold's default says to ask again. The planner asked again, with the same options and the same pick
  (the smoke set, with the rest after the merge). It added today's evidence: the first green cella
  trial still took about 75 minutes, about 40 of them the scenario run. The stream stays held until
  12 Dec 18:00 CET.
- **Approving corpus's CI stream**
  (`26-12-10-a-project-s-ci-gates-the-merge-in-minutes-its-cd-judges-main-after-it-and-docs-alone-stale-no-gate`).
  This deadline is no longer live. The operator approved version 9 by record on 11 Dec at about
  09:30 CET, and the stream landed in corpus at 09:59 CET (f00ea1a5). Its stream is pruned, so
  nothing was applied and nothing was remarked.

## Next

The operator answers the smoke-set question in their inbox, or by a message to the planner about the
stream. "Smoke set" becomes the stream's planned change. "Every scenario" means the stream is dropped,
saying why. Until then a core change keeps gating on every scenario in Chromium.
