+++
title = "project-task"
updated = 2026-12-24
+++

Which project a task is in, and which of its milestones. A task in no
project stands alone, which is not invalid. Declared by `task`.

## Schema

`project_task` (`server/drivers/pg/`):

- `project_task.filing`: a task, its project and, if any, the number of
  one of its milestones, with no foreign key into either feat. A trigger
  refuses a task or a project that does not exist, a project that is
  archived, or a milestone the project does not have (SQLSTATE `09000`).
  A filing loads its task and its project as its reader before the
  write's transaction, and a creation within a project its project, and
  one not there, or one its actor cannot read, is refused there in the
  trigger's words, `no task <id>`, `no project <id>`
  ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)).
- `project_task.count`: each project's tasks and how many are done,
  counting what `tasks` lists: a task its reader cannot read is one of
  its tasks, and never one done. It reads as its reader.
- `project_task.tasks`, a query ([queries in
  SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): each
  filed task of a project its reader reads, with its project, title,
  status, priority, due day, its milestone's title and `n`, its place in
  its project's list, open ones first, then by priority, due day and
  id. It reads as its reader, the filings through core's
  `circle.linked`, so it shows a filing to a reader of either end
  ([reading](../../../core/feats/circle/index.md#reading)): a task whose
  circle its reader does not read is a Restricted row, its id, title,
  status, priority and due day null, its milestone's title kept, the
  filing's own, after the tasks they read.

The app role may select, insert and update; the guards role may select.

`filing` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows link a
task to its project, and to one of its milestones, and are no records of
their own, so it keeps no circle of its own and declares its ends, `task
= task.task.id, project = project.project.id`. It takes core's policy
`ends`, so a filing reads where the task and the project both read, each
under its own feat's row-level policies, in its own circle. A filing's
write names the task's circle, the one its power is asked over.

## Reads

project-task reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): project's `project.portfolio` and `project.phases`, and task's `task.worklist`, each reading as its reader, and its trigger reads them too. `project_task.tasks` and `project_task.count` read its filings through `circle.linked`, the filings either of whose ends their reader reads, so a project's reader reads every task filed under it, one whose circle they do not read as Restricted, since `task.worklist` shows them no row of it; a reader of a task alone reads no row of its project's list, which only a reader of the project reads ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). A filing keeps neither end's circle, so a task that moves to another circle stays filed, and each read judges it again against the circle it holds now. Its binding, `project_task.bound`, reads the project's circle from `project.portfolio`, as `cella_guards` where a guard calls it, whom project's row-level policies let read the whole.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `project-task:task:file` | confluent | `edit-task` | each item alone | the filing is a register: the last writer wins; a task is in one project |
| `task:task:create`, on a project's page | confluent | `edit-task` | task's | the task feat's creation and the filing, in one transaction under its verdict |

`002-powers.sql` registers the power in `cella.power`, and the
membership feat checks it. A filing binds its project too, and so does
a task created on a project's page, the task feat's creation naming its
`project`, so each also needs `manage-project` over the project's
circle: `002-powers.sql` registers that end on both ops, the payload's
`project` read by `project_task.bound(project)`, the project's owning
circle, with `circle_person.register_binding`, and core's guard on the
power judges both circles, the task's first ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
A task created in no project names none, and binds nothing.

`project-task:task:file` judges its power over the task's own circle,
read by `project_task.owning_task(jsonb)`, never over a circle its
payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Its own command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a filing of several tasks files each one
it can, and a task named twice in a call ends filed as its later item
says. A call of several is one entry, signed once; a call of one is
the entry it always was. Its api names the write `fileTask`, its verb
and the entity it writes. A task made on a project's page, `within`,
is task's creation, one task at a time while task's own calls take one.
Its reads of where each task is filed and of each project's tasks take
the ids they read and answer one value for each, in their order, the
places one may file under read once for the call.

Each form declares its fields beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a filing's
`place`, required, `project` or `project#milestone`; and a task made on
a project's page task's own new task's fields, `created`, which task's
api exports beside its reader, its `title`, required, `priority` and
`due`, and the `milestone` it is made under, its project the page's.
So `cella project-task file --help` and `cella task create --help`
list them, and a flag or a field none declares is refused before
anything is signed.

## Folds

Both writes fold by `server/drivers/pg/003-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
a filing as the task, project and milestone its entry names, filed again
moving it; and a creation on a project's page, once the task feat's fold
has made the task, as the project and milestone its entry carries beside
the task's. A creation that names no project writes nothing here.

Its evolve, `shared/models/evolve.ts`, makes the same filings from its
own domain event, `filed`, from the filings the founding carried: a
filing's, and a creation's where it names a project, the last filing of
a task winning. Both ops' entries carry the version of `filed`,
registered in `003-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the folds over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`file` and `within` load, evolve and append, as expense's grafts do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/file.ts`. Each loads the task and its filing, with the
verdict date, a task not there refused there, "no task t-404"; reads the
command as its domain event, `filed`, by the actor on the verdict date,
and evolves the filing loaded by it; and appends the filing evolve
leaves, moving the task from any project it was under. `within` makes
the task first by the task feat's `creating`, its own load, decide,
evolve and append, then files it in the same write. Project-task
declares no rules: its trigger judges the append as the notary settles
it, refusing an archived project or a milestone the project lacks. A
filing is confluent, the last one winning, so the append checks no
version.

## Tests

`_tests/folds.test.ts` (`cella test slice project-task`): a creation on
a project's page folds filed, one in none filed nowhere, and a filing
folds moving it. `_tests/reads.test.ts`: a project's tasks and its
count read as a reader of the project alone show its task of another
circle as a Restricted row and count it, as a reader of both show it
whole, and as a reader of the task alone show nothing of the project;
and `circle.linked` reads a filing to a reader of either end, none to a
reader of neither, and refuses a table that is no link.
`_tests/moves.test.ts`: a task that moves to another circle, written as
a fold would write it, since no command moves one, stays filed under its
project; its list then shows it Restricted to a reader of its old circle
alone and whole to a reader of its new one, and `circle.linked` reads
its filing to a reader of the new circle and no longer to one of the
old ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
`_tests/evolve.test.ts`: a fixture log folded by its
folds and replayed by its evolve gives the same filings, row for row,
from the filings the founding carried. `_tests/file.test.ts`: a task is
filed and moved, one made on a project's page is filed in the same
write, and a task not there or an archived project is refused, leaving
nothing filed. `_tests/enabling.test.ts`: a filing is refused until its
circle enables project and task. `_tests/conformance.test.ts` holds
that it registers no guard, so it says no words of its own, and replays
a fixture log holding `filed` at every version through its upcaster
chain into its evolve.

## Invariants

- a filing's task and project exist, the project is not archived, and its
  milestone is one of the project's.

## Shell

Adds to each task its project's title, a field the tasks' board shows on
its cards and may group by; to a task's Details, its project and milestone
and the form that files it; and its project's id, a hidden field by
which a project's page jumps in Related to its tasks. On a project's
page it fills the Tasks tab its owner gives it: the tasks collection
scoped to the project by that id (`scoped`, [record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)),
its board, filters and grouping as on its page, and under it a new task
already in the project, under one of its open milestones if chosen. A
task filed under the project that its reader cannot read shows in the
project's Related, as a Restricted Ref does, quiet and linking nowhere:
Restricted, a task, by those words alone.
Filing a task is its Project property, which the kit shows at once as
it is picked; adding one is a create, a task the server makes, so it
shows once it settles and the extension declares no `intends`
([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Import

Tasks from a spreadsheet or Asana's task export (`Name`, `Projects`,
`Due Date`, `Completed At`): the importer `tasks`, each created in the
project it names by title or id, or in none. A task done before the
switch, or in a project the coop does not hold, is refused
([import](../../feats/import/index.md)).

## Code

Project-task is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a task's place and a project's tasks, its action and its evolve; `./models` |
| `server/ports/` | interfaces | `Filings`, what its handlers need of storage |
| `server/handlers/` | handlers | `file`, taking a list, and `within`, each handed its port, and `filing`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Filings` port, the task and its filing loaded and the filing appended; its reads of where each task is filed and each project's tasks; and its replay equality, `against` |
| `server/api/` | api | its slice on tasks and projects, its writes bound to the pg driver, its import of tasks, its analytical contract and `against`; `./api` |
| `client/components/` | components | `Tasks`, a project's Tasks tab |
| `client/api/views/` | app | what it adds to tasks and projects; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

Thirty-three of the thirty-seven tasks are in a project, most under a
milestone: the Halles shop's launch checklist under Launch, its training
and handover under Care and handover, and closing October's books under
the books' move into cella. A few of the coop's own, such as Inès's
onboarding as a member, are in none.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `project_task.filings` to the analytics shell: which project, and which of its milestones, each task is filed under. It shows each end's circle, `circle`, the task's, and `project_circle`, the project's, and is scoped by `circle`, so a filing shows in its task's circle, never always the assembly's. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
