---
title: Four stale UI kit streams are dropped and the create forms build again
---

## Happened

The laptop's heartbeat at 23:18 CET asked the planner to plan enough for
ten builders. Planning was not what held them: cella has nine streams
with built-ready changes and nothing holding them (the architecture's
core layout, expense in its layers, plugins, the reference index,
installing a feat by motion, the one cella CLI, the architecture docs,
the expense claim's mandates and the production release), and corpus
about ten more. That six builders run and not ten has another cause than
an empty queue.

What the planner found was residue. Five cella streams waited on the
landing of a UI kit stream that no longer exists: the kit landed on main
by hand between 22 and 25 Nov, so their holds could never fire. Four of
them plan what main already holds, and are dropped as stale, as the
operator ruled on 30 Nov ("drop it, stale work can go"):

- `stream/26-11-19-a-feat-s-states-each-have-one-of-five-categories-and-the-interface-reads-them`:
  every feat declares its states by category in `models/status.ts`, the
  kit draws their glyph, and `tools/states.mjs` holds them to the SQL
  CHECK.
- `stream/26-11-19-the-money-and-time-feats-and-their-grafts-draw-only-the-kit-s-components`
  and `stream/26-11-19-motion-membership-meeting-and-circle-draw-only-the-kit-s-components`:
  ui-check refuses a slice that draws anything but the kit's components,
  no slice exempted, and main passes it.
- `stream/26-11-19-ui-check-refuses-a-slice-that-draws-anything-but-the-kit-s-components`:
  its rules, tests and enforcement rows are on main (597ad90de,
  17dfae4ae, 565ed9637).

The fifth, `stream/26-11-19-a-create-form-names-a-circle-by-its-id-and-free-text-takes-the-kit-s-combobox`,
still has work of its own (project's and meeting's create forms post a
circle by its name), so its hold is lifted and it builds at rank 8.

## Next

The operator reverses a drop by a message to the planner about the
stream, which `corpus stream restore` brings back. The idle builders are
the pace's or the wake's to answer, not the queue's.
