---
title: The cella public-mirror stream no longer waits on GitHub keys, only on cella's main taking operator-authored commits
about: stream/26-11-30-cella-s-public-repository-on-github-follows-its-main-by-a-plain-fast-forward-push
---

## Happened

The stream in which cella's public repository on GitHub follows its main
by a plain fast-forward push was held until 8 Dec 11:00 CET on two
waits: the box's mirror keys back on GitHub, and where cella's private
mirror goes now cella-mirror is frozen. The operator answered both on
7 Dec, so the hold was residue and is cleared:

- the mirrors push as the forge-mirror GitHub App, all to cella-coop, in
  place of the keys GitHub refused ("I'd like all mirrors to go to this
  org from now on"); on 8 Dec at 10:35 CET every mirror on the box
  (aranea, cofounder, corpus, strata, workshop) last ran green;
- the frozen private mirror's unit is gone ("remove the unit"): cella
  reaches GitHub only by its public repository.

## Next

It is held again on one event, the one its why names: cella's main
taking only operator-authored commits (stream
26-11-30-cella-s-main-takes-only-commits-its-operator-authored, itself
waiting on corpus's review-jam fix landing). When that lands it goes out
at rank 2: landing `cella publish` pushes nothing, and the box's timer
that runs it with the App is a host change the operator approves. To
keep it held instead, tell the planner on this stream.
