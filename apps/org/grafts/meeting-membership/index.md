+++
title = "meeting-membership"
updated = 2027-01-01
+++

Who came to a meeting, who was expected, the circle's seats on its day,
and whether it was quorate ([circles](#circles)). Declared by the
`meeting` feat.

## Schema

`meeting_membership` (`server/drivers/pg/`): `meeting_membership.attendance`, a member's mark
at a meeting, present, excused or absent, by their ids, the last mark
winning, with the day and who made it. A trigger refuses a mark at a
meeting no longer scheduled, since holding it fixes who came, reading the
meeting `FOR SHARE` by `meeting.pinned`, as the agenda's trigger reads
it, and a mark of anyone
who is not an active member on the verdict date (`membership.active`). The app role may select, insert and update;
the guards role, `cella_guards`, may select.

`attendance` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link a member to a meeting by their mark and are no records of their
own, so it keeps no circle of its own and declares its ends, `meeting =
meeting.meeting.id, member = membership.member.address`. It takes core's
policy `ends`, so a mark reads where the meeting and the member both
read, each under its own feat's row-level policies, in its own circle. A
mark's write names the meeting's circle, the one its power is asked
over. Its reads read it through core's `circle.linked` instead, the marks
either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a mark shows
to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

meeting-membership reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): meeting's `meeting.calendar` and `meeting.settings`, and membership's `membership.roster`, each reading as its reader, and `membership.active`, whether a person is an active member on a day. `meeting_membership.roll` and `meeting_membership.quorum` read as their reader too, so a meeting's roll and quorum show only to whoever reads the meeting. Its trigger reads the meeting by meeting's `meeting.pinned`, which locks its row FOR SHARE as its reader. Its guards read them as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

Its reads of a mark read it through `circle.linked`, so a mark shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its address, its name or its title, its status and its day the mark's own:

- the marks at a meeting, `marks`, show a member its reader cannot read as a Restricted row after the rest, its member, name and who marked it null; `present` counts each, as `marks` lists it;
- the roll, `meeting_membership.roll`, reads each seated member's mark to a reader of the meeting whether or not they read the member, so its quorum counts every seat present, and shows a guest they cannot read as a Restricted row, its member null; the attendance block draws it as Restricted, after the rest;
- the meetings a member was marked at, `attended`, on the member's page, show a meeting its reader cannot read in its Related as Restricted, a meeting, linking nowhere, its id, title and time null, after those they read.

Each reads only a mark whose own record its reader reads: a meeting's only of a meeting they read, a member's only of a member they read. `_tests/reads.test.ts` (`cella test slice meeting-membership`) holds each as a reader of the meeting alone, of the member alone and of both.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/meeting-membership/attendance.mark` | confluent | each item alone | a register per member, the last mark winning; fixed by the hold |
| `POST /api/meeting-membership/attendance.record` | confluent | each item alone | as mark |

- **mark** is a member's own: `mark-attendance`, a mandate the org grants, scoped to its holder (Lanterne: the members of `ag`).
  The op registers whose record it concerns, the member its payload
  names, read by `meeting_membership.whose(jsonb)` (`circle.lets_own`,
  `007-own.sql`), so core's guard on the power judges whose it is: a
  right, or a mandate scoped to its holder, covers only the actor's own
  mark, and the graft holds no guard of its own on it. A member not
  seated in the meeting's circle may mark themselves, and comes as a
  guest, counted in no quorum.
- **record** is the minutes' keeper's, for anyone expected: it needs
  `keep-minutes` by a mandate covering the meeting's circle, which its
  payload names for core's guard on every power, and `meeting-membership`
  refuses it for a member not seated there.

A mark is this graft's own record, in the circle of the meeting it is
at, and binds nothing past it but its member, which is no end, as a
person is: `001-meeting-membership.sql` declares each op's `member` by
`circle_person.register_unbound`. A mark registers no end; a record
registers the meeting, its record's own, the payload's `meeting` read
by `meeting_membership.owning(id)`, its circle through meeting's
`meeting.calendar`, by `keep-minutes`, so the keeper is judged over the
circle the meeting is in, not only the one the payload names
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`meeting-membership:attendance:mark` and
`meeting-membership:attendance:record` judge their power over the
meeting's own circle, read by
`meeting_membership.owning_meeting(jsonb)`, the one
`meeting_membership.owning(id)` reads, never over a circle their
payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: each mark is its member's own register, so
a call marks every member it can. A call of several is one entry,
signed once; a call of one is the entry it always was. Its api names
the writes `markAttendance` and `recordAttendance`, each its verb and
the entity it writes, and the meeting's actions are `plural`
(`@cella/org-db`). Its reads by id, `marks` of meetings and `attended`
of members, take the ids they read and answer one list for each, in
their order, read in one query.

Marking attendance declares its fields beside its reader, and a
command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a member marking their own reads `status`, one of
present, excused and absent, required; the minutes' keeper recording
another's reads it and `member`, required. So `cella
meeting-membership mark --help` lists them, and a flag or a field none
declares is refused before anything is signed.

## Folds

A mark and a record fold alike by `server/drivers/pg/005-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
the member's mark at the meeting, as the entry names it, the last
winning, made on the entry's day by its actor. The graft's trigger
judges it again as it folds, as it did when it was written.

Its evolve, `shared/models/evolve.ts`, makes the same marks from its own
domain event, `marked`, which a mark's entry and a record's both are,
read by the meeting and the member the entry names, with the status it
gives, on the entry's day by its actor, the last winning, and from the
marks the founding carried. Both ops' entries carry the version of
`marked`, registered in `005-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`mark` and `record` load, decide, evolve and append, as expense's grafts'
handlers do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)),
in `server/handlers/attend.ts`. Each loads the meeting the command
names, with its circle and where it stands, the member's mark at it and
who writes on the verdict date; refuses a meeting not there, or no
longer scheduled, in its trigger's words; reads the command as its
domain event, `marked`, by the actor on the verdict date, and evolves
the mark loaded by it; judges the mark evolve leaves by
meeting-membership's rules, refusing in the rule's own words; and
appends it. A mark is confluent, so the append checks no version. The
trigger, which alone reads whether the member is active, and the guards
judge the write again as the notary settles it, the authority.

## Code

Meeting-membership is laid out ([laid out](../../../../_corpus/doc/architecture/package.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | an attendance, a roll, its circles' reads, its labels, its rules and its evolve |
| `server/ports/` | interfaces | `Marking`, what its writes need of storage |
| `server/handlers/` | handlers | `mark` and `record`, each taking a list and handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Marking` port (`marking.ts`), a meeting and the member's mark at it loaded and the mark appended; its reads of attendance, rolls and the inbox; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slices, its analytical contract, its writes bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Attendance` |
| `client/api/views/` | app | its extension of the meetings and people collections, and its circles', which the shell mounts; `./app` |

Its writes reach the database only through the `Marking` port, opened on the reader's connection for what a write loads, an end not there or one its actor cannot read refused there in the words a missing one's refusal gives ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and on the write's transaction for the rest
([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

The meeting's page posts both, from `meeting-membership`'s attendance
block; the collection carries how many were present; a person's page
lists the meetings they were marked at, one its reader cannot read as
Restricted. A mark, a member's own or one the
minutes' keeper records, shows at once on the attendance block and the
quorum's badge, by `meeting-membership/circles`' extension's `intends`,
its own evolve over its own data on the meeting (`intended`); a
refusal, as of a meeting held, returns them to the marks last read and
says why. A guest marking themselves the first time, a row the roll
does not hold yet, shows once it settles ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

Slice tests: a mark as a register, fixed once held, only an active
member's, and a mark's record read as the member its payload names,
with no guard of the graft's on it. `_tests/evolve.test.ts` (`cella test
slice meeting-membership`): a fixture log folded by its folds and
replayed by its evolve gives the same marks, row for row, the last
winning, from the marks the founding carried.
`_tests/conformance.test.ts` also replays a fixture log holding
`marked` at every version through its upcaster chain into its evolve.
`_tests/intended.test.ts`: marking oneself or recording a member shows
the mark and the quorum at once, by its evolve, the last mark winning,
the read untouched for a refusal to return to; a member off the roll, a
status that is none, and any other write, predict none.

## Circles

Who is expected at a meeting, whether it is quorate, and who may act on
it: it reads core's seats, the membership feat for whether a seat
counts and what a power covers, the meeting feat for the quorum, and
this graft's marks (`003-roll.sql` and `004-seated.sql`, and in the
shell `meeting-membership/circles`, `api/circles.ts` and
`app/circles.ts`). It adds no table.

- `meeting_membership.roll`: for each meeting, the members seated in
  its circle on its day whose seat counts then, as core's
  `circle_person.counted` says whoever reads the roll, with
  their marks, then the members marked who are not, its guests: a
  member who has left, been excluded or is suspended on the meeting's
  day, though their circle membership of the root circle still runs,
  is on no roll and counts toward no quorum. It reads as its reader,
  its marks through `circle.linked`, so a guest its reader cannot read
  is a Restricted row, its member null.
- `meeting_membership.quorum`: each meeting's seats, the seated
  members present and how many must be, the circle's share of its seats
  rounded up. Guests count for nothing. It reads as its reader.

### Guards of the roll

- `meeting_membership.sits`, on `meeting:item:add`, `:move` and
  `:remove`: the actor holds a seat that counts in the meeting's circle
  on the verdict date (`circle_person.sits_in`): `discuss`, granted to
  the members of every circle in Lanterne, which
  `circle_person.may` finds on any seat, is held there.
- Whose meetings a power covers is the meeting's owning circle, which
  core's one guard on every power reads from the payload
  ([who may act](../../core/grafts/circle-person/index.md#who-may-act)):
  an attendance record names its meeting's circle, as the meeting feat's
  own writes do, so a lead's or secretary's `keep-minutes`, scoped to
  their own circle, covers it alone, and the manager's, on the whole
  org, every circle.
- `meeting_membership.records`, on `meeting-membership:attendance:record`:
  the member recorded is seated in the meeting's circle on its day and
  their seat counts then (`circle_person.sits_in`); any
  other member marks themselves, as a guest.

Each guard's conditions are meeting-membership's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
meeting is there, and an agenda's write has an actor. Whether one holds
a seat in the meeting's circle reads its seats, several records, and
is `sqlOnly`. Each guard says its rule's words, its reason and its
fix with the values it read, a `sqlOnly` rule's among them, the
meeting by the id the payload names, its circle and its day, and never
a member, so a refusal reads the same in the preview and from the
notary: `the member holds no seat in brand on 2026-10-26. Let them mark
themselves, as a guest.` A mark or a record of a meeting not there is
refused by its handler before its payload is built, in the same words,
`no meeting <id>. Name a meeting the org holds.` The driver,
`server/drivers/pg/rules.ts`, lists each guard with the columns its
rules read, and `_tests/conformance.test.ts` (`cella test conformance
meeting-membership`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does, in the same words, over generated states
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Quorum is a reading, not a refusal: a meeting held without it is held,
and reads as inquorate; what it decides is the motions' own guards.

### The roll in the shell

On a meeting's page whether it is quorate, and under its agenda the
attendance block: the roll, the acting member marking themselves and,
when their `keep-minutes` covers the circle, recording anyone expected.
In the acting member's inbox, each meeting still scheduled, from today,
that they are expected at and have not marked themselves for, naming its circle by name.

### The roll in Lanterne

Malik, coordination's secretary, records its attendance; he may not
record Thomas, who holds no seat there. Camille schedules coordination's
meetings and the assembly's from the assembly; Yusuf, Web's lead,
schedules Web's and no other's.

Slice tests: the roll on a meeting's day, the quorum, the keeper's guard
and the seat guard.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `meeting_membership.attendance_marked` to the analytics shell: who attended each meeting, as marked, and each end's circle, `circle`, the meeting's, and `member_circle`, the membership's. It is scoped by `circle`, so a mark shows in its meeting's circle, never always the assembly's. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
