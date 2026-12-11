---
title: "Three approval asks came due: two were already approved and landed, and cella's fast CI is rebased before it is asked again"
---

## Happened

On 10 Dec the planner asked the operator to approve three built and
reviewed versions, each recommending "not yet". All three came due at
11 Dec 21:45 UTC (22:45 CET) with the asks still unacked.

- **Corpus's fast CI**, [26-12-10-a-project-s-ci-gates-the-merge-in-minutes-its-cd-judges-main-after-it-and-docs-alone-stale-no-gate](https://corpus.pub/workshop/corpus/stream/26-12-10-a-project-s-ci-gates-the-merge-in-minutes-its-cd-judges-main-after-it-and-docs-alone-stale-no-gate):
  the operator approved it and it landed at @11 (corpus `f00ea1a5`). This
  deadline is dead, so the planner did nothing.
- **Cella's short socket path for a throwaway cluster**, [26-12-10-a-throwaway-cluster-s-sockets-sit-under-a-short-path-so-a-scenario-starts-under-any-tmpdir](https://corpus.pub/workshop/cella/stream/26-12-10-a-throwaway-cluster-s-sockets-sit-under-a-short-path-so-a-scenario-starts-under-any-tmpdir):
  the operator approved it and it landed at @5 (cella `c02476a0`). This
  deadline is dead too.
- **Cella's fast CI**, [26-12-10-cella-s-ci-gates-a-change-in-minutes-and-its-cd-runs-every-scenario-in-every-browser-after-it](https://corpus.pub/workshop/cella/stream/26-12-10-cella-s-ci-gates-a-change-in-minutes-and-its-cd-runs-every-scenario-in-every-browser-after-it):
  nobody approved @4. The pick was "not yet", so nothing was approved.
  The approval stays the operator's. @4 could not land anyway, because
  moving it onto main conflicts in `apps/org/core/shells/cli/index.md`.
  Main changed that file after @4 was cut: cella's gates and test flows
  landed there, along with the socket fix and approval by policy for
  minor passes. The planner therefore planned a third change,
  "Rebase … onto main through the conflict in
  apps/org/core/shells/cli/index.md". The builder keeps both sides,
  drops anything main's flows already say, and proves it with a timed
  gate on a change to one feat. The stream is ranked first in cella.

## Next

A lane builds the rebase. Once the reviewer passes the new version, the
planner asks the operator to approve it, unless the reviewer classes it
minor, in which case cella's new approval by policy for minor passes
lands it. To approve @4 as it stands, or to drop the stream, the
operator sends the planner a message about this stream.
