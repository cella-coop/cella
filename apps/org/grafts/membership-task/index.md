+++
title = "membership-task"
updated = 2026-12-14
+++

Who does a task. A task without an assignee is unassigned, not invalid.
Declared by `task`.

## Schema

`membership_task` (`server/drivers/pg/`): `membership_task.assignment`, a task and its assignee,
by id and address, with no foreign key into either feat. A trigger refuses
a task that does not exist or an assignee who is not an active member
(SQLSTATE `09000`). A write over a task that does not exist, an assign
or an unassign, is refused by its handler before anything is written,
in the words of its guard, `membership_task.assigns`: `no task <id>`. The app role may select, insert, update and delete;
the guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `membership-task:task:assign` | confluent | `edit-task` | each item alone | the assignee is a register: the last writer wins; none unassigns |

`002-powers.sql` registers the power in `cella.power`, which core
circle-person's guard checks over the task's circle, the one the write
names.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/actions.ts` declares
`atomic`, as the table says: an assign of several tasks assigns each
one it can. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `assignTask`, its
verb and the entity it writes. Its read of each task's assignee takes
the ids it reads and answers one value for each, in their order, the
active members a task may go to read once for the call.

Its guard's condition is membership-task's rule, declared once as data
in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)):
the task is there. The driver, `server/drivers/pg/rules.ts`, lists the
guard with the column its rule reads, and
`_tests/conformance.test.ts` (`cella test conformance
membership-task`) holds its `WHEN` equal to the rule compiled, and
refusing and allowing as `decide` does over generated states.

## Folds

An assignment folds by `membership_task.fold_assign` (`server/drivers/pg/004-folds.sql`, [folds](../../../../_corpus/doc/architecture.md#folds)):
the task given to the member the entry names, or taken from whoever had
it where it names none. The graft's trigger judges the assignee again on
the entry's day, as it did when it was written.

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
and the form that gives it to someone.

## Code

Membership-task is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a task's assignee, its action and its rules; `./models` |
| `server/ports/` | interfaces | `Assignments`, what its handler needs of storage |
| `server/handlers/` | handlers | `assign`, taking a list, handed its port, and `assigning`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Assignments` port over `membership_task.assignment`, its reads of each task's assignee, and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice on tasks, its write bound to the pg driver, and its analytical contract; `./api` |
| `client/api/views/` | app | what it adds to tasks; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

Each task goes to a member of the circle that runs its project, Julien's
to the October close and the overdue Mauve invoice.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `membership_task.assignments` to the analytics shell: who each task is assigned to. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
