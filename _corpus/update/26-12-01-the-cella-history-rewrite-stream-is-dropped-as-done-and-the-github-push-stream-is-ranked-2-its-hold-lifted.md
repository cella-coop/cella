---
title: The cella history rewrite stream is dropped as done and the GitHub push stream is ranked 2, its hold lifted
---

## Happened

The laptop's heartbeat at 23:42 CET on 30 Nov asked the planner to plan
the approved work ahead so the builders could fill ten lanes. Nothing
needed planning: every unheld stream on the architecture build, the
approved cella streams and corpus's fixes already has planned changes
waiting. Cella has seventeen ready, seven of them architecture streams
(its docs, core holding its feats, expense in its layers, plugins, the
reference index, installing a feat by motion, and one cella CLI), and
corpus has twenty-seven. Three builders running is not a planning
shortfall. The dispatcher is slow: `corpus agent worker next` and
`corpus agent report` each ran for more than two minutes on the box and
answered nothing. The fix is already planned at rank 1 in corpus,
[the dispatcher answers worker next in
seconds](https://corpus.pub/workshop/corpus/stream/26-11-28-the-dispatcher-answers-worker-next-in-seconds).

Two holds were left over from work that is now done. Each waited for
cella's main on the forge to descend from the public line at `d97d0eb`.
It has since the operator allowed the one rewrite (30 Nov ~20:15 CET:
"you can do a one time rewrite, yes"), so each hold's own default was
applied:

- [Cella's history is rewritten once onto its public
  line](https://corpus.pub/workshop/cella/stream/26-11-22-cella-s-history-is-rewritten-once-onto-its-public-line)
  is dropped as done. Its versions stay.
- [Cella's public repository on GitHub follows its main by a plain
  fast-forward
  push](https://corpus.pub/workshop/cella/stream/26-11-30-cella-s-public-repository-on-github-follows-its-main-by-a-plain-fast-forward-push)
  has its hold lifted and is ranked 2.

## Next

To reverse either one, message the planner about its stream. The
dropped stream comes back with `corpus stream restore`.
