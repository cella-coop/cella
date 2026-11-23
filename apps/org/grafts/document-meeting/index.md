+++
title = "document-meeting"
updated = 2026-11-23
+++

A meeting's minutes, written as a document in the block editor.
Declared by the `meeting` feat.

## Schema

`document_meeting` (`sql/`): `document_meeting.minutes`, a meeting and
the document its minutes are, by their ids, with no foreign key into
either feat; one document a meeting, one meeting a document. A trigger
refuses either side not existing. The app role may select and insert;
the guards role, `cella_guards`, may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

Beginning the minutes is the meeting feat's `meeting:meeting:minute`,
which this graft replaces on a meeting's page with a write that also,
the first time, starts their document, the document feat's `creating`,
in one transaction under one verdict: `minutes-<meeting>`, its draft
opening on the meeting's card, a heading for who was present and one
for each item of the agenda, as the actor's edit. After that, the
minutes are the document already kept. From then on they are written as
any document is, live, by the `edit` write, and saved as versions.

## Guards

- `document_meeting.keeps`, on `meeting:meeting:minute`: a write naming
  a document names the meeting's own minutes.

Minutes bind as written unless their circle adopts them by motion
(the meeting feat's setting); then they are adopted as any document is,
by `document-motion`'s adoption of a version by its hash, cited by a
motion of the circle. This graft adds nothing to adoption.

## Folds

A minute folds by `sql/002-folds.sql`
([folds](../../../../_corpus/doc/architecture.md#folds)), at version 1, after the meeting feat's
fold of the same entry: the first time, the document the minutes are
kept in, started by the document feat's `document.fold_creating` from
the creation the entry carries, and the minutes tied to the meeting;
after that the entry carries no creation, and the fold writes nothing.

## Shell

- A meeting's overview holds its minutes in a panel after its body,
  its agenda in the tab after it: the minutes' draft read with the
  document feat's `Reader`, with the embeds the meeting's slices draw,
  this graft's meeting card and `meeting-motion`'s motion; how many
  versions they have and which is adopted; and a link to write them in
  the editor. Until they are begun, beginning them.
- The `meeting` embed: a meeting drawn inside a document as a card,
  composed of the UI core's own `Card`, `Chip`, `Value` and `Meta`
  ([the UI](../../core/ui/index.md#components)): its title a `Chip`
  linking to it, its circle, day and status; offered by every draft's
  slash menu. A document's page names the meeting it minutes.

## Lanterne

The minutes of the assembly of 20 June 2026, `minutes-ag-2026-06-20`,
version 1 saved on 22 June: the meeting's card, who was present, and the
2025 accounts and the internal rules each with the motion that decided
them, m-2026-006 and m-2026-007. The assembly adopts its minutes, and
none adopts them yet: the 31 October assembly has them on its agenda.

Slice tests: the junction's sides, and the guard.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `sql/analytics.sql`, publishes `document_meeting.minuted` to the analytics shell: which document holds each meeting's minutes. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `ts/src/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
