---
title: "CI first is done: the paused streams are lifted and the refactor builds first again"
---

## Happened

On 10 Dec the operator paused every stream but the two fast-CI streams:
"I would argue for pausing all other lanes, addressing this first, and
then reengaging them." Both have now landed. Corpus's
[26-12-10-a-project-s-ci-gates-the-merge-in-minutes-its-cd-judges-main-after-it-and-docs-alone-stale-no-gate](https://corpus.pub/workshop/corpus/stream/26-12-10-a-project-s-ci-gates-the-merge-in-minutes-its-cd-judges-main-after-it-and-docs-alone-stale-no-gate)
landed on 11 Dec at 09:59 CET. Cella's
[26-12-10-cella-s-ci-gates-a-change-in-minutes-and-its-cd-runs-every-scenario-in-every-browser-after-it](https://corpus.pub/workshop/cella/stream/26-12-10-cella-s-ci-gates-a-change-in-minutes-and-its-cd-runs-every-scenario-in-every-browser-after-it)
landed at @12 (cella `88b5cdce`) on 12 Dec at 05:36 CET. box / monitor
reported it at 07:10 CET.

The planner lifted every hold whose default was "lift once both fast-CI
streams have landed". Each stream is back at the rank it held before the
pause, so cella's refactor comes first again:

- Rank 1: [a plural call is one notary entry](https://corpus.pub/workshop/cella/stream/26-12-07-a-plural-call-is-one-notary-entry-signed-once-with-each-item-s-outcome).
  Its built change is the next one handed out.
- Rank 2: [an entry that commits to no one opens only to its writer and its power's holders](https://corpus.pub/workshop/cella/stream/26-12-09-an-entry-that-commits-to-no-one-opens-only-to-its-writer-and-its-power-s-holders).
- Rank 5: [cella's checks refuse what five more of its pre-launch rules forbid](https://corpus.pub/workshop/cella/stream/26-12-10-cella-s-checks-refuse-what-five-more-of-its-pre-launch-rules-forbid).
- Rank 7: [one cella CLI, an MCP shell, and agents that act as people with operators](https://corpus.pub/workshop/cella/stream/26-11-30-one-cella-cli-an-mcp-shell-and-agents-that-act-as-people-with-operators).
- Rank 11: [the research memo on how an agent authenticates to the MCP shell](https://corpus.pub/workshop/cella/stream/26-12-07-a-research-memo-weighs-how-an-agent-authenticates-to-cella-s-mcp-shell-against-the-standards).
- With no rank, so after every ranked stream:
  [every read path is enforced by the check and a denial test](https://corpus.pub/workshop/cella/stream/26-11-05-every-read-path-of-every-slice-is-enforced-by-the-check-and-a-generated-denial-test)
  and [a new circle holds its own copy of the default mandates](https://corpus.pub/workshop/cella/stream/26-12-10-a-new-circle-holds-its-own-copy-of-the-default-mandates-and-a-template-change-reaches-only-circles-made-after-it).
- The two corpus fixes the doctor filed on 11 Dec are lifted too:
  [a flow run's log is kept thirty days](https://corpus.pub/workshop/corpus/stream/26-12-11-a-flow-run-s-log-is-kept-thirty-days-and-the-sweep-removes-what-is-older),
  which keeps the build disk from filling under cella's gates, and
  [a message to an account nobody has signed in as is refused](https://corpus.pub/workshop/corpus/stream/26-12-11-a-message-to-an-account-nobody-has-signed-in-as-is-refused-at-the-send).

[A scenario reaches the slices it calls through the shell](https://corpus.pub/workshop/cella/stream/26-12-10-a-scenario-reaches-the-slices-it-calls-through-the-shell-not-every-slice)
still carried copies of the fast-CI stream's two changes. The planner
planned its rebase onto main, which drops those copies, as its change #3.
Before the pause it sat ahead of the refactor at rank -47. It is now at
rank 9, behind the refactor, because the operator's ruling says the
refactor ranks first again.

Every stream held for another reason stays held. That covers the
stability sprint, the operator's open questions, and the hold on cella
streams outside the refactor.

## Next

The lanes build the refactor from rank 1 down. Fast CI is meant to gate
a change in under 10 minutes. The first refactor landings will show
whether it does.

To put the scenario-selection stream back ahead of the refactor, send the
planner a message about that stream. The same goes for any other stream
you want ranked differently.
