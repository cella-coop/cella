+++
title = "Project"
updated = 2026-12-24
+++

The coop's initiatives: a piece of work a client commissioned, or one of
its own, with its milestones and its budget. A project is the container
the work is planned and counted in; its tasks, its time, its client and
the shares of its budget are the grafts'. Its body is its free-form
content, and its threads the comments on it, which `cella scaffold body
project` and `cella scaffold comments project` wrote as the task's are
([threads](../../core/libs/body/index.md#threads)).

## Entities

| Entity | Fields | Notes |
|---|---|---|
| project | `id`, `title`, `circle?`, `summary`, `started`, `due?`, `currency`, `budget?`, `archived?`, `body?` | `id` is a slug of the title; `budget` in the minor units of `currency`, the project's, the coop's base unless it says otherwise, which a budget's entry carries; `body` a Loro snapshot of core body's blocks |
| milestone | `project`, `n`, `title`, `due?`, `completed?` | numbered in the order added |
| comment | `id`, `project`, `author`, `parent?`, `text`, `posted`, `resolved?` | numbered by its write's receipt; a reply's `parent` is a root of the same project |
| mention | `comment`, `n`, `person` | each person a comment's text mentions, in order |
| reaction | `comment`, `person`, `emoji` | one of core body's six, while it is on |

`circle` names the circle that runs the project by its id, a key into
core's circles, the assembly's where a new project names none, which
its New form offers as a select of the circles its reader reads, by
name (`offered`). A project is **done** once it
has milestones and every one is complete, and **active** otherwise; an
archived project is hidden from lists, kept for the books and frozen.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `project:project:create` | confluent | `manage-project` | each item alone | a fact; a taken id is refused, never overwritten |
| `project:milestone:add` | confluent | `manage-project` | each item alone | appended, numbered under the project's lock |
| `project:milestone:complete` | confluent | `manage-project` | each item alone | idempotent: the first completion's day stands |
| `project:project:budget` | ordered | `set-budget`, capped by its limit on `amount` | all or nothing | sets the pot the shares spend; ordered against them |
| `project:project:archive` | confluent | `manage-project` | each item alone | archiving twice changes nothing |
| `project:project:icon` | confluent | `manage-project` | each item alone | a cosmetic setting, apart from what it manages; the last writer wins |
| `project:body:save` | confluent | `discuss` | all or nothing | each save carries the whole merged snapshot |
| `project:comment:post` | confluent | `discuss` | each item alone | a fact: comments are appended, each numbered by receipt |
| `project:comment:resolve` | confluent | `discuss` | each item alone | resolving or reopening a root is a register |
| `project:comment:react` | confluent | `discuss` | each item alone | a toggle per comment, person and emoji |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: every confluent write of a project, its
milestones and its comments stands alone, so a call of several applies
each item that stands and names each refused one; a call of budgets
moves money between pots and is set whole or not, and a body's save is
all or nothing. The api names each command's function by its verb, and
by its entity after it where that is not the project: `create`,
`budget`, `archive`, `icon`, `addMilestone`, `completeMilestone`,
`saveBody`, `postComment`, `resolveComment` and `reactComment`. Project
is held by `tools/calls.mjs`, so `cella check feats` refuses one of
them that takes one item or answers a write's outcome. A call of
several is one entry, signed once; a call of one is the entry it always
was. Its query by id, `project(db, ids)`, takes the ids it reads and
returns their projects, one the reader cannot read or that is not there
left out; `projects(db)` returns every one.

Each form on a project's page declares its fields beside its reader,
in `server/api/forms.ts`, `body.ts` and `comments.ts`, and a command's
flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a new project's
`title`, required, and its `circle`, `summary` and `due`, a date; a
milestone's `title`, required, and `due`; a completion's `n`, a number,
required; a budget's `amount`, money typed in the base currency,
required; an icon's `icon`, empty for none; a body's save core body's
`snapshot`, required, `base` and each `contributor`; a comment's
`text`, required, and `parent`; a resolve's `comment`, required, and
`resolved`; a reaction's `comment` and `emoji`, each required, and
`on`; and an archive none, its record the project. So `cella project
budget --help` lists them, and a flag or a field none declares is
refused before anything is signed.

Setting a budget is ordered because a share spends it: a budget lowered
while a share is granted could leave the shares above it, which the
`membership-project` graft's guard refuses. Every other write commutes.
A write over a project not there, or a milestone it has not, or over one
its actor cannot read, is refused by its handler as it loads it, before
its payload is built, in the same words, its guard's: `no project <id>`,
`<project> has no milestone <n>`, a budget's in its rule's, `no project
<id>. Name a project the coop holds.`, so a refusal never tells that a
project exists.
`002-powers.sql` registers each power in `cella.power`, and the
membership feat checks it; `005-body.sql` and `006-comments.sql`
register the body's and the threads'.

Each of a project's handlers loads, decides, evolves and appends, as
expense's do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)).
A milestone's add and completion, a budget, an archive and an icon load
the project the command names, with its milestones, as their reader,
before the write's transaction, under every row-level policy they read
by; inside it they lock the project's row and read its milestones again
under the lock, and the write's verdict date, read the command as the
domain event its entry will be,
on that date and by the actor, and evolve the project by project's own
evolve. A write over an archived project, but an archive, is refused
before evolve in its trigger's words, `<id> was archived on <day>`, a
milestone's adding `: its milestones change no more`. A budget is in
the project's currency, one naming another refused before evolve,
`<id> is budgeted in <currency>, and this budget is in <currency>`; it is
judged by project's rules over what evolve leaves, before anything is
written, in the rule's words, its reason and its fix; the guards still
judge every write as the notary settles it. Since the milestones are
read under the project's lock, a milestone added takes the number after
the last there, and two added at once take two. The append writes the budget, the icon and the archive
day only where evolve changed them, inserts the milestone evolve added
and sets the completion day evolve gave; it applies only where the
project is still as archived as it was loaded, its version, so an
append over a project another write archived since changes nothing and
is refused, `<id> moved on since it was read`. A creation has no
project to load: inside the transaction its claim reads whether the id is taken, names the
circle the command names by its id or the assembly's, and the coop's base
currency; a circle named by anything but the id of one there is, its
name among them, is refused, `no circle <it>: a project names its circle
by its id`, and the append inserts the project evolve makes from none,
started on the verdict date. A body's save and a comment stay writes of
their own; each loads the project or the comment it names as its reader
first, and what it writes it reads again inside the transaction. Each
command maps each item to its write and runs them as one call (core
db's `call`), the atomic its label declares: each item in its own
savepoint. Each item loads before the call's transaction, so no item's
load sees what another wrote, and a second archive of one project in a
call is refused as an append over a project archived since its load. The collection's actions call each command with one item
through core db's `plural`, so a form's post is the write it always
was, and a client's call of several is one call; the importer calls
`create` with one line's item, so each line stands or is refused
alone.

The handlers reach the database only through two ports
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
each opened on the reader's connection for a load and on the write's
transaction for the rest: `Projects`, to claim a new project's id,
load a project as evolve holds it, as its reader reads it, lock it and
read its milestones with who writes, the verdict date and the coop's
base currency, append what evolve left, and lock and save its body; and
`Threads`, to post a comment with its mentions, resolve or reopen a
root, read a comment's project and circle or a project's circle, and
turn a reaction on or off. Their pg driver,
`server/drivers/pg/projects.ts` and
`server/drivers/pg/threads.ts`, holds their SQL; the api binds
each handler to it (`server/api/writes.ts`), so the shell, the
importer and every write a test calls take no port.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `project:project:budget`.

## Powers

| Power | Lanterne |
|---|---|
| `manage-project` | the circle leads and the manager |
| `set-budget` | the leads up to 15 000 €, the manager up to 50 000 € |
| `discuss` | every seat, in every circle |
| `charge-project` | each project member over the project they hold the role for, and finance over every project, by m-2026-005 |

`charge-project` is the power to file a record onto a project: an
expense rebilled to it (expense-project's `expense-project:expense:rebill`)
or an invoice charged to it (invoice-project's
`invoice-project:invoice:link`). No command of the project's own needs
it: each graft registers the project its op binds with it
(`circle_person.register_binding`, the end's kind `projects`), so core's
guard on the power judges it over the project's circle beside the
power over the record's own
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
Who holds it is the coop's, granted by motion: a mandate scoped `held`
on the project member role covers the one project its holder holds the
role for and no other of the same circle
([mandates](../../core/feats/circle/index.md#mandates)), and one scoped
to the coop every project. `003-reads.sql` names it among the powers
that read projects, so its holder over a circle reads that circle's
projects, as `manage-project`'s does; a mandate scoped `held` opens no
rows.

## Invariants

- a project's id is a slug, unique in the scope;
- an archived project changes no more: no budget, no milestone added or
  completed (`project.stays_archived`, `project.live`, SQLSTATE `09000`);
- a budget is set by the write that names it (`project.budgets`); that it
  covers the shares granted from it is `membership-project`'s guard on the
  same action;
- a body's save names only contributors who discuss in its circle
  (`project.contributed`), is by a saver who reads the project, by the
  terms of its row-level policy (`project.legible`), and replaces only
  the body its `base` names, the hash the handler read of it under the
  row's lock (`project.based`); a reply answers a root, a mention names a
  person the coop knows, and only a root is resolved (`project.posts`,
  `project.resolves`); a reaction is one of the six, refused where the
  circle turned reactions off (`project.reacts`). An archived project's
  body is frozen with the rest.

Each guard's conditions are project's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
the order its guards try them; that a mention names someone the coop
knows, that a comment's mentions are those its payload names, that its
circle has reactions on and that a reaction is on or off as its payload
names read several records and are `sqlOnly`. The guards stay
hand-written SQL, the authority, and each says its rule's words, its
reason and its fix with the values it read, the project and the comment
by the ids the payload names, a comment's parent and its root, the
emoji, and the circle and the rule that turned reactions off, so a
refusal reads the same in the preview and from the notary. The driver,
`server/drivers/pg/rules.ts`, lists each guard project
registers, its four with the columns their rules read and its body's
two `sqlOnly`, and
`_tests/conformance.test.ts` (`cella test conformance project`)
holds each guard's `WHEN`s equal to its rules compiled and its `THEN`s
to their words, and refusing and allowing as `decide` does over
generated states, by the same rule and in the same words; and the
readers it names, whom a mention of a project may name, `readers`, equal
to those row-level security lets read it (`unread`) ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules),
[conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## What it does not know

Project knows no contacts, tasks, members or time. Whom a project is for is
`contact-project`'s; its tasks, `project-task`'s; its time, what it spent
of the budget and its spend at completion, `project-timesheet`'s; the
shares of its budget, `membership-project`'s; its margin and whether it is
watched, the `report` feat's project margins. Quotes and invoicing by milestone are not built.

## Schema

`project` (`server/drivers/pg/`): `project.project`, `project.milestone` and
`project.progress`, each project's milestones, how many are complete and
the next open one. The app role may select, insert and update; the guards
role may select. It reads as its reader.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`project.project.circle` is the circle that runs the project; its
milestones are in its circle, which `project.in_its_circle` copies into
each as it is made, as `project.in_its_thread` copies it into each
comment, mention and reaction.

`project:project:archive`, `project:project:budget`,
`project:project:icon`, `project:milestone:add` and
`project:milestone:complete` judge their power over the project's own
circle, read by `project.owning(jsonb)`, the one the body's save
registers, never over a circle their payload names
(`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Each write on a project, a milestone, its budget or its archive names
the project's circle in its payload, which core's guard on every power
reads a mandate's scope against, so a lead runs their own circle's
projects alone ([who may act](../../core/grafts/circle-person/index.md#who-may-act)).

Project keeps the kind `projects` (`cella.lets_refer('projects',
'project')`), so a project is named by its Ref, `projects/<id>`, as a
tenure held for it names it
([seats](../../core/feats/circle/index.md#seats)).

## Folds

Each action folds by `server/drivers/pg/004-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
a project under the id its entry names, in its circle, with the title,
summary and due day it was started with and the day it started, which
its entry carries; a milestone under the number its entry names, with
its title and due day, the feat's trigger putting it in its project's
circle as it did; a completion on the day its entry names, keeping the
first; a budget set to the amount its entry names; and an archive on
the day its entry names, archiving twice changing nothing. A body's
save, a comment, its resolving and a reaction fold by
`server/drivers/pg/005-body.sql` and `server/drivers/pg/006-comments.sql`: the body set to
the snapshot its entry carries; the comment under its receipt, with its
mentions, a reply reopening its root; the root resolved on its day or
reopened; the reaction on or off.

Its evolve (`shared/models/evolve.ts`) makes a project and its
milestones from its domain events as its folds do: started under the id
its entry names, in its circle, with its title, summary, start and due
day, in the coop's base currency with no budget; a milestone added
under its number in its project's circle, with its title and due day;
complete on the day its entry names, keeping the first; the budget and
its currency its entry names, the base where it names none; the icon it
names, or none; archived on the day it names, archiving twice changing
nothing. It refuses what the folds and triggers refuse: a project or a
milestone made twice, and a budget, an icon, or a milestone added or
completed on an archived project. It refuses too an event on a project
or a milestone that is not there, which the folds would pass over. Its body,
which a body's save folds apart, and its comments, mentions and
reactions, rows of their own, it leaves out. It replays a log from the
projects and milestones its founding carried, each event upcast from
the version its entry was written at, as the notary stamped it (`$v`),
to the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario
folded holds it equal to `project.project` and `project.milestone`, row
for row, the budget in its currency's minor units
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
Its handlers run it to make each creation, milestone, completion,
budget, archive and icon they append; the folds stay the replay's
engine. `_tests/evolve.test.ts` (`cella test slice project`) folds a
fixture log by these folds and replays it by evolve, and finds the same
projects and milestones; `_tests/against.test.ts` holds that the
comparison names a project the replay misses, one it holds alone and a
changed column. `_tests/project.test.ts` (`cella test slice
project`) holds that each handler writes the project evolve leaves,
which its entries replay to, row for row; that a write over a project
or a milestone not there, or over an archived project, is refused
before the append; that an append over a project another write
archived since its load is refused, the other write standing;
that a call of several milestones is one entry, applying each item that
stands and naming each refused one by its place; that a call of budgets
one item of which is refused applies none and is no entry; and that
each command declares whether a call is atomic.

## Shell

The `projects` collection opens as a list grouped by circle, the soonest
due first, each row naming its contact, its milestones done of all, its
due day and its state; its gallery cards name its contact,
its milestones, its budget and what its time spent of it (the root picks
these fields, which come from three slices). A project's page,
its header's crumb its id, holds its summary under its title, then
whom it is for (`contact-project`) and its Activity; its circle, its
next milestone and its days are its properties, and its budget and,
where it has milestones, those done of all its figures, `Stat`s of the overview's Figures
panel beside what the grafts spend of it, set on its Budget tab. The
data central to it is in three tabs after the first,
which this feat chooses: Tasks, the tasks collection scoped to it,
which `project-task` lists; Milestones,
completing one and adding the next; and Budget, its budget, what is
spent and left of it, and beside it its shares (`membership-project`),
its time (`project-timesheet`), its expenses (`expense-project`) and
its invoices (`invoice-project`). Its tasks and its time are jumps in
Related too, each collection filtered to it. Archive is the
header's write (`archive`), whose result the page shows at once,
archived on the day the page read it, predicted by its evolve
(`intended`, [immediate intent](../../core/libs/ui/index.md#immediate-intent))
until the write's answer reads the project again; refused, the project
returns as read. Set budget and Complete answer at once too, each
predicted from its form's fields: Set budget shows the amount typed,
read as its command reads it, in the coop's base currency's minor
units, and an amount its command would refuse predicts nothing, its
answer shown once it settles; Complete shows the milestone its form
names done on the day the page read, keeping the first day of one done
already, its milestones done of all, its next milestone and its state
following, and a milestone the project lacks predicts nothing. Add
milestone shows its result once it settles, its number the server's.
`_tests/intended.test.ts` (`cella test slice
project`) holds that archiving shows the project archived on the day,
all else as read, one archived already keeping its first day; that a
budget shows its amount and a bad amount predicts none; that a
completion dates its milestone and its progress follows, a milestone
not there predicting none; and the other forms predicted by none. In
Chromium, Firefox and WebKit `_e2e/budgeted.test.ts` (`cella test e2e
budgeted`) has Hugo set a project's budget and complete its first
milestone, each post held back: the figure and the milestone read as
written at once, before anything reaches the log, and settle the same,
with no mark; in Chromium, Firefox and WebKit
(`_e2e/archived.test.ts`, the shell's, `cella test e2e archived`) Hugo
presses Archive on a project of Brand's while its post is held back,
and it reads archived at once, on the coop's day the page read, not the
browser's, before anything reaches the log; let through, it settles on
that day, with no mark. Its page is laid out as `body` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)): its
Overview opens on its body, edited live over core
body's session and saved by each editor's browser, and its threads sit
under its Activity, a mention of a person waiting in their Inbox until
they answer it.

## Import

Projects from a spreadsheet, a CSV with the columns `title` and, if it
has them, `circle`, `summary` and `due`: the importer `projects`, each
line a `project:project:create` as the importing member
([import](../import/index.md)).

## Code

Project is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the project, its milestones, its body, its comments, its actions, its domain events and their evolve, and its rules; `./models` |
| `server/ports/` | interfaces | `Projects` and `Threads`, what its handlers need of storage |
| `server/handlers/` | handlers | `create`, `addMilestone`, `completeMilestone`, `budget`, `archive`, `icon`, the body's `saveBody`, and a comment's `postComment`, `resolveComment` and `reactComment`, each taking a list and handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Projects` and `Threads` ports over `project.*`, its reads of `project.*`, its body's, its comments' and its Inbox's mentions, its rules compiled to its guards' SQL, and its folded projects and milestones compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its forms, its importer, its body's and its threads' mounts, its published queries and its analytical contract; `./api` |
| `client/components/` | components | `Archive`, `Budget`, `Comments`, `Create` and `Milestones` |
| `client/api/` | bindings | the handle of its `projects` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `projectsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `projects` collection, its page and its card, which the shell mounts by spec; `./app` |

## Lanterne

Eleven projects: eight, one for each piece of work its clients
commissioned, and three of the circles' own, for no client:

| Project | Circle | Budget | Milestones |
|---|---|---|---|
| Les Halles Paysannes, online shop | web | 48 000 € | design, build, launch done; care and handover open |
| Ville de Clairval, town website | web | 24 000 € | lots 1 and 2 done |
| Nuvola Énergie, marketing retainer | marketing | 57 600 € | Q3 review done; Q4 review and renewal open |
| Compagnie Mauve Horizon, season posters | brand | 6 200 € | posters and brochure done |
| Vélo Solidaire, brand identity | brand | 3 300 € | concepts, identity and guidelines done |
| Maison Ferrand, packaging | brand | 14 000 € | range concept and print-ready files done; print supervision open |
| Fondation Terres Vives, annual report and microsite | brand | 18 000 € | report design done; microsite open |
| Atelier Ondine, online shop | web | 9 500 € | delivered; archived on 1 September |
| The statutes, revised for 2027 | ag | none | draft amendments done; members' comments and the extraordinary assembly open |
| Pipeline and staffing for 2027 | coordination | none | client review done; rate card and staffing plan open |
| The books move into cella | operations | none | chart and opening balances, pay runs and expenses done; October's close open |

## Queries

Its published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/008-queries.sql`, read as their reader reads them, under the tables' own row-level policies: `project.portfolio`, each project, its circle, its days, its budget and currency, and the day it was archived, `project.phases`, each milestone of a project by its number, and `project.progress`, `001-project.sql`'s, how many of a project's milestones are complete and the next one open. A graft joining the project feat reads it only through them, never its tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): contact-project, expense-invoice-project-timesheet, expense-project, invoice-project, membership-project, project-task and project-timesheet, their guards as `cella_guards`, who reads the whole, so project publishes no guard query. A write that must count against a project's budget one after another, as a share of it does, reads the project by `project.pinned(id)`, the project as `project.portfolio` shows it, its row read FOR UPDATE as its reader, since a row is locked through a view only by a role that may update the view. They are declared among its calls, in `server/api/queries.ts`, and the web shell serves each as any query.

The grafts joining project call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `project.pinned`, the project read FOR SHARE. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `project.projects` and `project.milestones` to the analytics shell: each project with its circle, days and budget, and its milestones. Both are scoped by `circle`, the circle that owns the project or the milestone. Each of its views is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside them, `project.readable`, in `server/api/readable.ts`: each project its reader reads, its id, its circle and the day it was archived, reading as its reader, by which a command that names a project loads it as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
