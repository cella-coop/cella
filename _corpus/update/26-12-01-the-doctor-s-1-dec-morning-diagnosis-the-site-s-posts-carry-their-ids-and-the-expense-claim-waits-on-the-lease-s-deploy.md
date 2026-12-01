---
title: "The doctor's 1 Dec morning diagnosis: the site's posts carry their ids, and the expense claim waits on the lease's deploy"
---

## Happened

The doctor's pass of 1 Dec 10:45 UTC, recorded here by the planner: the
workshop's feed refuses both lanes' records, since the lanes take only
cella and corpus.

- **Fixed on the box**: nothing.
- **Prepared**: the two host changes the planner asked for, each gated
  green by the box's checks on the deployed corpus 2af4b14f and strata
  5a5761a9, and kept as a bundle and a patch in the doctor's lane, since
  the workshop refused its push: the workers' ports reserved out of the
  ephemeral range (484d477), and cella's 80 and corpus's 20 shares of the
  builders, so corpus is never starved (3ef562e). The laptop has the
  paths; both are fixes of what was agreed, so they land without asking
  (the operator, 30 Nov).
- **The site's new posts and pages** could not be claimed: none of its 43
  commits carried a Change-Id. Answered since: the stream was re-authored
  with an id on each, as
  `26-12-01-the-site-s-posts-and-pages-go-live-each-change-named`, ranked
  0, which lands through the merge path.
- **Two host versions came back from the landing pass**, since they touch
  files outside `infra/dev/bacillus/`, which the host tier does not hold:
  - `host/the-box-s-forge-releases-the-site-to-production@2` (12 Nov) is
    stale: the workshop's main has carried the production host's site
    release user since dd4ab00 (20 Nov). It goes by the operator's
    30 Nov word, "drop it, stale work can go"; the workshop refuses the
    planner's drop, so the laptop drops it.
  - `host/cooptech-repo@1` (97207a9, 30 Nov: the forge hosts cooptech,
    the State of Coop Tech survey's service, and `just init` clones it)
    adds a service to the box: an approve by record, which the planner
    has asked of the operator.
- **A claim held since 28 Nov**: build-qfoukrtm holds three cella
  claims, the oldest the expense-claim stream's change 4, taken 28 Nov
  04:41 CET, with no commit since 28 Nov 04:55 CET. Its holder is alive,
  so the doctor's rule does not read it dead. Corpus's main has carried
  the lease since 1 Dec 09:47 CET (215874402: a claim lapses after two
  hours with no progress, and a lane idle three turns lets its claims
  go), but the box runs corpus 2af4b14f, which predates it. Once corpus
  deploys, the claim lapses by itself.
- **A health line that never clears**, `reading claude/five_hour: none
  fresh since 31 Oct`, seen a third time: it is the Claude plan's
  five-hour reading, which corpus's stream
  `26-12-01-claude-s-plan-is-paced-by-its-week-alone` retires, so the
  line goes when that lands.

## Next

Corpus's deploy of its main brings the lease, and the expense-claim
stream's change 4 is handed out again two hours after its last progress.
The laptop lands the doctor's two host changes and drops the stale
site-release version; cooptech waits on the operator's approve.
