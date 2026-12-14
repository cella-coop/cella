+++
title = "meeting-motion"
updated = 2026-12-14
+++

Motions on an agenda: an item that tables a motion, and where the
motion stands. Declared by the `meeting` feat.

## Schema

`meeting_motion` (`server/drivers/pg/`): `meeting_motion.tabled`, an item by its
id and its meeting's, and the motion it tables, by theirs, with no
foreign key into either feat. An item tables one motion at most; a
motion may be tabled at several meetings, as one is discussed in
coordination before its assembly votes. A trigger refuses an item not on
its meeting's agenda, a motion that does not exist, and a motion its
member may not read, judged as the member reads it, never as the write's
transaction does, which sees every circle; the refusal names no title.
An item removed
leaves its row, which the reads no longer find. The app role may select
and insert; the guards role, `cella_guards`, may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): a tabling's is
its meeting's circle's, whatever circle owns the motion, so it is read
by whoever reads the meeting's agenda.

## Actions

Tabling is the meeting feat's `meeting:item:add`, run with the link in
one transaction under one verdict, as `project-timesheet` books time:
the item is titled as the motion unless named, its title read as the
member reads it, and the seat guard on the action judges who adds it.
It is a write of its own name, `table`, on a meeting's page, beside the
feat's `item`.

## Folds

The graft has no action of its own: it folds the meeting feat's
`meeting:item:add`, on which its write tables a motion, by
`meeting_motion.fold_add` (`server/drivers/pg/002-folds.sql`, [folds](../../../../_corpus/doc/architecture.md#folds)),
once the feat's fold has added the item. An entry that names a motion
tables it under the item and meeting the entry names; one that names
none writes nothing here. An item titled as the motion it tables keeps
the blank title its member signed, and its entry carries the motion's
title it took as `named`, which the feat's fold reads, so an agenda
line names the motion in the log as it does on the page. The
handler reads the title it takes as the member reads it, under the
trigger that refuses a motion they do not read; no fold can hold
`named` against the motion's title, a personal value a fold keeps only
as its commitment.

## Code

Meeting-motion is laid out ([laid out](../../../../_corpus/doc/architecture.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a tabled motion and its request |
| `server/ports/` | interfaces | `Tabling`, what its write needs of storage |
| `server/handlers/` | handlers | `table`, handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Tabling` port (`tabling.ts`), the motion's title as its member reads it and the tie of an item to its motion; and its reads of tabled motions |
| `server/api/` | api | its slice, its analytical contract, and its write bound to the pg driver (`writes.ts`); `./api` |
| `client/components/` | components | `Tabled` |
| `client/api/views/` | app | its extension of the meetings and motions collections, which the shell mounts; `./app` |

Its write reaches the database only through the `Tabling` port,
opened on the write's transaction
([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Under a meeting's agenda, the motions it tables, each by its item and
where it stands, open until its deadline or closed, and tabling an open
one while the meeting is scheduled; on a motion's page, the meetings it
is tabled at. The minutes' motions draw through core's embed socket, by
the motion feat's own plug
([embeds](../../../../_corpus/doc/architecture.md#embeds)); this graft
draws no embed.

## Lanterne

Coordination tabled the rate card, m-2026-011, on 12 and 19 October,
and Inès's admission, m-2026-012, on 19 October, once it was proposed;
the assembly of 31 October tables both. The assembly of 20 June tabled m-2026-006 and
m-2026-007. Operations tabled Brand's print buyer's mandate, m-2026-010,
on 5 October, and Web its accessibility floor, m-2026-017, on 20
October: nine tablings in all.

Slice tests: the trigger's two sides; the motion its member reads, in
a write and outside one; the row its meeting's circle's.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `meeting_motion.tablings` to the analytics shell: which motion each meeting's agenda item tables. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
