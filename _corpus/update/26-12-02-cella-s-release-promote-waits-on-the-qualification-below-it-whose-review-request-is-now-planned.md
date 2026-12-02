---
title: Cella's release promote waits on the qualification below it, whose review request is now planned
---

## Happened

A build lane's stall, which it could not commit to the workshop, recorded
here by the planner. The dispatcher handed out `cella release promote`,
`status` and `rollback` (change 2 of
[stream/26-11-19-production-runs-a-release-the-cella-cli-promotes-and-rolls-it-back-and-a-private-preview-follows-main](https://corpus.pub/workshop/cella/stream/26-11-19-production-runs-a-release-the-cella-cli-promotes-and-rolls-it-back-and-a-private-preview-follows-main)),
and its gates passed at 6befadb7e on main d2cdef9e3: cella-check,
cella-test (115 e2e scenarios, 17.9 min; the first run red on the
editor's embed-picker flake, `editor.test.ts:808`, the rerun green) and
site-check, with its release tests (promote refuses an unqualified
commit; promote then rollback leave a scratch flake's lock where it
began; 9 passed). Its release was refused: change 1 below it, the
release candidate's qualification, lands first. Change 1 was proposed at
@18 (1 Dec 22:41 CET) and @20 (2 Dec 03:42 CET) with no approve, and the
reviewer's request for changes of 22 Nov on @3 still stands in its code:
`release.rs`'s smoke check wants "Fixture members", which the sign-in
never shows ("Test accounts" under `CELLA_DEV`, "Demo members" in a
demo build), so `qualify --preview` fails a healthy preview. Tonight two
lanes gated change 2 for nothing.

The planner planned the request's answer as change 7, right above change
1 and below promote: the smoke check looks for the `Test accounts` list,
with a test on a fixture response
([the stream's plan](https://corpus.pub/workshop/cella/stream/26-11-19-production-runs-a-release-the-cella-cli-promotes-and-rolls-it-back-and-a-private-preview-follows-main)).

The lane also named a dispatcher gap: it hands out a stream's change
while the one below is proposed but not merged. That is by design
(`next_on` in corpus's `src/tickets/claims.rs`: the change above a
proposed one is built on top of it); the refusal comes when a turn's
rebase onto a moved main rewrites the change below and voids its
proposal, the case the doctor's diagnosis of 28 Nov 00:45 found. No
corpus work is planned from it here.

## Next

A lane gates change 1 and proposes it again, then builds change 7 on it;
the reviewer judges the version holding both, and the queue lands them
together once approved. Then promote is gated again and proposed.
