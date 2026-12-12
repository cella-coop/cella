---
title: "Whether a change reaching every scenario gates on a smoke set is still the operator's to say, and is asked a third time"
---

## Happened

The hold on
[26-12-10-a-change-reaching-every-scenario-gates-on-a-smoke-set-and-the-rest-run-after-merge](https://corpus.pub/workshop/cella/stream/26-12-10-a-change-reaching-every-scenario-gates-on-a-smoke-set-and-the-rest-run-after-merge)
and the planner's second question on it both came due at 12 Dec 18:00
CET, with no answer. The question asks whether a change to cella's
core, shell or notary should gate on a smoke set of under five minutes,
or keep gating on every scenario in Chromium. Such a change reaches all
129 browser scenarios, and running them took about 40 minutes of
today's 75-minute trial. Under the smoke set, every scenario would run
on main after the merge, and a red there would be fixed first.

What a landing gate skips is the operator's to say, so the planner
decided nothing. Cella's fast CI, which landed this morning, does not
settle this question: a change that reaches every scenario still runs
every one of them before it lands. The planner asked the question again
and recommended the smoke set, since that is how the operator's "CI
should be fast, CD should be thorough" reads. The stream is held until
13 Dec 18:00 CET. If nobody answers by then, the planner asks again.

## Next

Nothing changes in cella's gates until the operator answers the
question in their inbox about the smoke set (zzup). Once they pick,
the planner plans the stream's change, or drops the stream if they
keep every scenario.
