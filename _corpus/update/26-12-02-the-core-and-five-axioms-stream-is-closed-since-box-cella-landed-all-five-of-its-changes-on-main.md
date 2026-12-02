---
title: The core and five-axioms stream is closed, since box / cella landed all five of its changes on main
about: stream/26-11-30-core-holds-its-feats-grafts-and-shells-and-the-checks-hold-the-five-axioms
health: on-track
---

## Happened

What happened, linking the tickets and changes it speaks of.

## Next

What comes next, and what stands in its way.


## Happened

- **What fired.** The hold on [Core holds its feats, grafts and shells, and the checks hold the five axioms](https://corpus.pub/workshop/cella/stream/26-11-30-core-holds-its-feats-grafts-and-shells-and-the-checks-hold-the-five-axioms) came due at 01:00 CET on 2 Dec. It had given the stream to box / cella by your ruling of 1 Dec ("yes, lets do that"), and its default was to keep it there until cella lands through the queue again, then put it back in the queue at rank 1.
- **Decided: the stream is closed, not put back in the queue.** Box / cella built all five of its changes straight onto main on 1 Dec, under the same change ids:
  1. feat-check finds a graft's smaller grafts by name, not by folder;
  2. core's feats, grafts and shells sit in `core/feats/`, `core/grafts/` and `core/shells/`;
  3. a feat imports only core, and every feat sits flat in `feats/`;
  4. each feat's `feat.toml` names its category and the feats it must be installed with;
  5. a graft imports only its feats' contracts and the smaller grafts among them.
  The branch held only the older copies of them, so putting it back in the queue would have sent a builder into a conflict with main over work that is already there. Nothing is left to build, so the default's condition no longer matters.
- **Not decided: membership.** Step 2 of the v94 migration (membership split out of core) was never on this stream. It gets its own stream once it is planned, and its question on membership in core is asked then.

## Next

- Nothing waits on this stream. Box / cella keeps the rest of the critical path: plugins and the reference index.
- **To reverse this**, send me a message about this stream. Its versions are kept and it can be restored, though main already holds what it planned.
