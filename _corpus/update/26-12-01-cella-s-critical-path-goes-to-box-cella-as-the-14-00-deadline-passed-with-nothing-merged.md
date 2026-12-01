---
title: Cella's critical path goes to box / cella, as the 14:00 deadline passed with nothing merged
health: blocked
---

## Happened

The operator ruled on 1 Dec, about 09:50 CET ("yes, lets do that"), that
cella stays on corpus with a deadline: unless at least three architecture
changes merged through the queue by 14:00 CET, box / cella takes the
critical path directly (core and the axiom checks, then plugins and the
reference index), and corpus lanes keep the rest. None merged. Cella's
main has taken no merge from the queue for about 14 days.

The planner applied the ruling at about 16:15 CET. It held three streams
out of the corpus queue, so no lane builds them beside box / cella:

- [core holds its feats, grafts and shells, and the checks hold the five axioms](https://corpus.pub/workshop/cella/stream/26-11-30-core-holds-its-feats-grafts-and-shells-and-the-checks-hold-the-five-axioms)
- [plugins join feats through sockets and plugs](https://corpus.pub/workshop/cella/stream/26-11-30-plugins-join-feats-through-sockets-and-plugs-the-registry-wires)
- [core keeps a reference index](https://corpus.pub/workshop/cella/stream/26-11-30-core-keeps-a-reference-index-and-every-record-takes-embeds-attachments-and-fields)

The landing is what fails. The plan and the rank are fine. Version 12 of
[the architecture docs stream](https://corpus.pub/workshop/cella/stream/26-11-26-cella-s-architecture-docs-follow-the-new-model)
is version 7, which the operator approved, rebased onto main with every
patch identical. Its first change was built with the same patch, its gates
passed, and the lane reported it landed. Main never received it, and the
lane on its second change then stalled waiting for that landing. Five
other cella streams stalled the same way today. The doctor has the
evidence and is asked to find why an approved, built cella change never
reaches main.

## Next

The architecture docs stream stays first in the corpus queue: it is how
cella proves it lands through the queue again. Once it does, the three
holds lift, and the streams go back in the queue at their ranks. To undo
this, the operator can message the planner about any of those streams,
and the planner lifts its hold.
