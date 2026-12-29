+++
title = "Commands"
updated = 2026-12-23
+++

What every command a slice declares carries (`@cella/org-commands`): its
label, the power or check that allows it, its permission and its
outcome, as types and their builders, with no data and no SQL. A slice
declares its commands in its `shared/models/commands.ts`, and `cella
check feats` refuses a label or `Commands` imported anywhere else
([commands](../../../../../_corpus/doc/architecture/commands.md)).

- `Command`, one of `Confluent`, `Bounded` or `Ordered`, by its `label`
  ([conflicts](../../../../../_corpus/doc/conflicts.md)), each made by
  its builder: `confluent(grant)`; `bounded(right, grant)`, which spends
  a right granted in advance; `ordered({ decide, base, … })`, which waits
  on a motion's outcome where it names `decide`, `consent` or `majority`,
  and on the state `base` names staying unchanged.
- `Grant`, what allows it: the `power` it needs, the payload field
  holding the `amount` a mandate's limit caps, or, for a command no power
  allows, the `check` that does, `first` for the log's first entry and
  `host` for a core feat's command through a socket; and whether a call
  of several items is `atomic`, `true`, `false` or `'caller'`
  ([plural calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).
- `Permission`, a command's id, `<feat>:<entity>:<verb>`, served as
  `POST /api/<feat>/<verb>`, and `Commands`, a slice's commands by their
  permission, which its `commands.ts` `satisfies`.
- `Outcome`, what a command answers by its label: `Settled` or `Refused`,
  and for an ordered one `Pending` too, until its verdict.
- `words(op)`, how a command reads to a person from its id alone: what it
  does, as a button says it (`Approve expense`), and what it did, as a
  state (`Approved`); `past(verb)` and `noun(op)` are its parts, which
  Activity and a write's outcome say an entry by.

A command's transaction, and the form a page posts to it, `Command` of
`@cella/org-db`, are [db](../db/index.md)'s.
