+++
title = "meeting-motion"
updated = 2026-12-22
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

`tabled` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link an agenda item to a motion and are no records of their own, so it
keeps no circle of its own and declares its ends, `item =
meeting.item.id, motion = motion.motion.id`. It takes core's policy
`ends`, so a tabling reads where its item and its motion both read,
each under its own feat's row-level policies, in its own circle.

Its reads read it through core's `circle.linked` instead, the
tablings either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a tabling
shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

meeting-motion reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): meeting's `meeting.calendar` and `meeting.agenda`, and motion's `motion.docket`, each reading as its reader; its trigger, judging a write as its member reads (`circle.reads`), reads the docket too.

Its reads of a tabling read it through `circle.linked`, so a tabling shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its title:

- the motions a meeting's agenda tables, on the meeting's page, show a motion its reader cannot read as Restricted, by its item alone, never its id, its title or its circle, in its Motions tabled and in its Related;
- the meetings a motion is tabled at, on the motion's page, show a meeting its reader cannot read in its Related as Restricted, a meeting, linking nowhere, every field null, one for each such meeting, after those they read.

Each reads only a tabling whose own record its reader reads: a meeting's only of an item they read, a motion's only of a motion they read. An item is in its meeting's circle, and one removed leaves its tabling: a reader of the meeting finds no item and reads nothing of it, and a reader of the motion alone, who cannot tell a removed item from one standing, reads its meeting as Restricted. `_tests/reads.test.ts` (`cella test slice meeting-motion`) holds each as a reader of the meeting alone, of the motion alone and of both.

## Commands

Tabling is the meeting feat's `meeting:item:add`, run with the link in
one transaction under one verdict, as `project-timesheet` books time:
the item is titled as its member names it, never as the motion, so
neither the item nor its entry carries a copy of the motion's title, and
the seat guard on the action judges who adds it. A tabling its member
leaves untitled is refused, saying to name the item. Before the write's
transaction, tabling loads as its reader: the meeting by the meeting
feat's own load, and the motion through the graft's port, by the motion
feat's query `motion.readable`, which reads as its reader; a motion not
there, or one they cannot read, is refused there, `no motion <id>`, in
the same words ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)).
It is a write of
its own name, `table`, on a meeting's page, beside the feat's `item`.

Tabling takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: its command is the
meeting feat's, atomic as its label declares, `false`, so a call tables
every motion it can. Its api names the write `addItem`, the meeting
feat's command it runs, and its action is `plural` (`@cella/org-db`).
Its reads by id, `onMeeting` of meetings and `sittings` of motions,
take the ids they read and answer one value for each, in their order,
the motions' summaries read once for the call.

Tabling a motion declares its fields beside its reader, and a command's
flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): the agenda item's, as the meeting feat declares them
(`forms.added`), and `motion`, required. So the help of the command
it runs lists them, and a flag or a field none declares is refused
before anything is signed.

## Folds

The graft has no action of its own: it folds the meeting feat's
`meeting:item:add`, on which its write tables a motion, by
`meeting_motion.fold_add` (`server/drivers/pg/002-folds.sql`, [folds](../../../../_corpus/doc/architecture/commands.md#folds)),
once the feat's fold has added the item. An entry that names a motion
tables it under the item and meeting the entry names; one that names
none writes nothing here. The entry names the motion by its id alone,
and its item by the title its member gave it.

Its evolve, `shared/models/evolve.ts`, makes the same tablings from its
own domain event, `tabled`, which an add's entry is where it names a
motion, by the item, the meeting and the motion it names, and from the
tablings the founding carried; an item tabled twice it refuses, as the
table's key does. The add's entries carry the version of `tabled`,
registered in `002-folds.sql` beside meeting's `added` ([domain events
over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`table` loads, evolves and appends, as expense-file's handlers do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/table.ts`. It refuses an item its member gave no
title, runs the meeting feat's own add, `adding`, which loads,
evolves and appends the meeting's agenda, then reads the command as its
domain event, `tabled`, evolves the item's tabling from none, the item
being new, and appends it. Meeting-motion has no rules to decide by;
its trigger judges the write again as the notary settles it, the
authority.

## Code

Meeting-motion is laid out ([laid out](../../../../_corpus/doc/architecture/package.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a tabled motion, its request and its evolve |
| `server/ports/` | interfaces | `Tabling`, what its write needs of storage |
| `server/handlers/` | handlers | `table`, taking a list and handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Tabling` port (`tabling.ts`), whether its member reads the motion and the tabling appended; its reads of tabled motions, each motion resolved as its reader; and its replay equality, `against` |
| `server/api/` | api | its slice, its analytical contract, its write bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Tabled` |
| `client/api/views/` | app | its extension of the meetings and motions collections, which the shell mounts; `./app` |

Its write reaches the database only through the `Tabling` port,
opened on the write's transaction
([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Under a meeting's agenda, the motions it tables, each by its item and,
resolved as its reader through the motion feat's own read, by its id
and title, its circle and where it stands, open until its deadline or
closed; a motion the reader does not read shows as Restricted, by its
item alone, never its id, its title or its circle, as a Ref resolves
([references](../../../../_corpus/doc/architecture/feats.md#references)).
While the meeting is scheduled, an open motion is tabled as a new item,
named by its member. Tabling one is a create, an agenda item the server
numbers, so it shows once it settles and the extension declares no
`intends` ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)). On
a motion's page, the meetings it is tabled at, in its Related, one its
reader cannot read as Restricted. The minutes' motions draw through core's embed socket, by the
motion feat's own plug
([embeds](../../../../_corpus/doc/architecture/shells.md#embeds)); this graft
draws no embed.

## Lanterne

Coordination tabled the rate card, m-2026-011, on 12 and 19 October,
and Inès's admission, m-2026-012, on 19 October, once it was proposed;
the assembly of 31 October tables both. The assembly of 20 June tabled m-2026-006 and
m-2026-007. Operations tabled Brand's print buyer's mandate, m-2026-010,
on 5 October, and Web its accessibility floor, m-2026-017, on 20
October: nine tablings in all.

Slice tests: the trigger's two sides; the motion its member reads, in
a write and outside one, one they do not refused as one not there; the link reading where both its ends read; and
core's `circle.linked` naming each item's motion to a reader of the item
alone. `_tests/reads.test.ts`: a meeting's tabled motions and a motion's
meetings, read as a reader of the meeting alone, show the motion as
Restricted, as a reader of the motion alone show each meeting as a
Restricted row, a removed item's too, and as a reader of both show each
whole, a removed item's meeting not at all.
`_tests/evolve.test.ts` (`cella test slice meeting-motion`): a fixture
log folded by its fold and replayed by its evolve gives the same
tablings, row for row, from the tablings the founding carried.
`_tests/conformance.test.ts` (`cella test conformance meeting-motion`)
holds that it registers no guard, so no refusal of its says words of
its own ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)),
and replays a fixture log holding `tabled` at every version through
its upcaster chain into its evolve.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `meeting_motion.tablings` to the analytics shell: which motion each meeting's agenda item tables, and each end's circle, `circle`, the meeting's, which owns its item, and `motion_circle`, the motion's. It is scoped by `circle`, so a tabling shows in its meeting's circle, never always the assembly's. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
