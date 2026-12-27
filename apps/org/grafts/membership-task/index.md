+++
title = "membership-task"
updated = 2026-12-24
+++

Who does a task. A task without an assignee is unassigned, not invalid.
Declared by `task`.

## Schema

`membership_task` (`server/drivers/pg/`): `membership_task.assignment`, a task and its assignee,
by id and address, with no foreign key into either feat. A trigger refuses
a task that does not exist or an assignee who is not an active member
(SQLSTATE `09000`). A write over a task that does not exist, or one its actor cannot read,
an assign or an unassign, is refused as its handler loads the task as
its reader, before the write's transaction, in the words of its guard
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), `membership_task.assigns`: `no task <id>. Name a task the coop holds.` The app role may select, insert, update and delete;
the guards role may select.

`assignment` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link a task to its assignee and are no records of their own, so it keeps
no circle of its own and declares its ends, `task = task.task.id, member
= membership.member.address`. It takes core's policy `ends`, so an
assignment reads where the task and the member both read, each under its
own feat's row-level policies, in its own circle. An assignment's write
names the task's circle, the one its power is asked over. Its reads read
it through core's `circle.linked` instead, the assignments either of
whose ends their reader reads ([reading](../../core/feats/circle/index.md#reading)),
so an assignment shows to a reader of either end, the other as
Restricted ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

membership-task reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): task's `task.worklist` and membership's `membership.roster`, each reading as its reader, with the member's name from core's `person.person`, and `membership.active`, whether a person is an active member on a day. Its guard reads them as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

Its reads of an assignment read it through `circle.linked`, so an assignment shows to a reader of either end, a member its reader cannot read, by `membership.roster` and `person.person`, as Restricted, by its role's words alone, never their address or their name:

- who does a task, on the task's page, shows such a member as Restricted, an assignee, linking nowhere, their address and name null; it reads only an assignment of a task its reader reads, so a reader of the member alone sees no assignee on a task they do not read;
- the tasks' Assignee column names such a member Restricted, with no address, so the task shows in no person's jump to their tasks.

`_tests/reads.test.ts` (`cella test slice membership-task`) holds each as a reader of the task alone, of the member alone and of both.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `membership-task:task:assign` | confluent | `edit-task` | each item alone | the assignee is a register: the last writer wins; none unassigns |

`002-powers.sql` registers the power in `cella.power`, which core
circle-person's guard checks over the task's circle, the one the write
names. An assignment binds no record past its task but a member, which
is no end, as a person is, so it is judged over the task's circle
alone, never the member's: its one end is the task, its record's own,
the payload's `task` read by `membership_task.owning(id)`, its circle
through task's `task.worklist`, by `edit-task`, so the task's circle is
judged as the task holds it, and `002-powers.sql` declares its
`member` a member (`circle_person.register_unbound`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`membership-task:task:assign` judges its power over the task's own
circle, read by `membership_task.owning_task(jsonb)`, the one
`membership_task.owning(id)` reads, never over a circle its payload
names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: an assign of several tasks assigns each
one it can. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `assignTask`, its
verb and the entity it writes. Its read of each task's assignee takes
the ids it reads and answers one value for each, in their order, the
active members a task may go to read once for the call.

Assigning a task declares its fields beside its reader, in
`server/api/index.ts`, and the command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): the `member`
who does it, empty to leave it unassigned. So `cella membership-task
assign --help` lists them, and a flag or a field none declares is
refused before anything is signed.

Its guard's condition is membership-task's rule, declared once as data
in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)):
the task is there. The guard says its rule's words, its reason and its
fix with the task the payload names, so a refusal reads the same in the
preview and from the notary. The driver, `server/drivers/pg/rules.ts`,
lists the guard with the columns its rule reads, and
`_tests/conformance.test.ts` (`cella test conformance
membership-task`) holds its `WHEN` equal to the rule compiled and its
`THEN` to its words, and refusing and allowing as `decide` does over
generated states, by the same rule and in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

An assignment folds by `membership_task.fold_assign` (`server/drivers/pg/004-folds.sql`, [folds](../../../../_corpus/doc/architecture/commands.md#folds)):
the task given to the member the entry names, or taken from whoever had
it where it names none. The graft's trigger judges the assignee again on
the entry's day, as it did when it was written.

Its evolve, `shared/models/evolve.ts`, makes the same assignees from its
own domain event, `assigned`, from the assignments the founding carried,
the last assignment of a task winning and one naming no member taking
it. Its op's entries carry the version of `assigned`, registered in
`004-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`assign` loads, decides, evolves and appends, as expense's grafts do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/assign.ts`. It loads the task the command names and its
assignee, with the verdict date, a task not there refused there in its
guard's words, "no task t-404. Name a task the coop holds."; reads the command as its domain event,
`assigned`, by the actor on the verdict date, and evolves the assignee
loaded by it; judges the task by membership-task's rules; and appends
the assignee evolve leaves, replacing whoever had the task, or deletes
its row where evolve leaves none. An assignment is confluent, the last
one winning, so the append checks no version. The guard judges the
write again as the notary settles it, the authority, and the trigger
refuses an assignee who is no active member.

## Tests

`_tests/folds.test.ts` (`cella test slice membership-task`): a task
folds assigned, reassigned and unassigned. `_tests/evolve.test.ts`: a
fixture log folded by its fold and replayed by its evolve gives the same
assignees, row for row, from the assignments the founding carried.
`_tests/empowered.test.ts`: an assignment is judged over the task's
circle, a task given again goes to its new assignee, one taken keeps no
row, and an assignee no active member is refused.
`_tests/conformance.test.ts` replays a fixture log holding `assigned` at
every version through its upcaster chain into its evolve.
`_tests/reads.test.ts`: who does a task, on its page and in the Assignee
column, read as a reader of the task alone, shows its member as
Restricted, their address and name null; as a reader of the member
alone, the task's page shows no assignee; and as a reader of both, or
read whole, shows the member whole.

## Invariants

- an assignment's task exists, and its assignee is an active member on the verdict date, as
  `membership.active` says.

A member who is suspended or exits keeps the tasks given to them until
someone reassigns them; nothing reassigns them by itself.

## Shell

Adds to each task its assignee, a person field by their address, which
the tasks' board shows as their chip on its cards and may group by, and
by which a person's page jumps in its Related to the tasks they do, the
tasks collection filtered to them; and to a task's Details, the assignee
and the form that gives it to someone. An assignee its reader cannot
read shows as Restricted, in the column and in the Details, linking
nowhere.

## Code

Membership-task is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a task's assignee, its action, its rules and its evolve; `./models` |
| `server/ports/` | interfaces | `Assignments`, what its handler needs of storage |
| `server/handlers/` | handlers | `assign`, taking a list, handed its port, and `assigning`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Assignments` port, the task and its assignee loaded and the assignee appended; its reads of each task's assignee; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice on tasks, its write bound to the pg driver, its analytical contract and `against`; `./api` |
| `client/api/views/` | app | what it adds to tasks; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

Each task goes to a member of the circle that runs its project, Julien's
to the October close and the overdue Mauve invoice.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `membership_task.assignments` to the analytics shell: who each task is assigned to. It shows each end's circle, `circle`, the task's, and `member_circle`, the membership's, and is scoped by `circle`, so an assignment shows in its task's circle, never always the assembly's. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
