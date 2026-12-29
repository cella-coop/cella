+++
title = "Task"
updated = 2026-12-26
+++

Assignable work items: the atomic unit of the coop's work. A task stands
alone or sits in a project; who does it and which project it is in are
the grafts'.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| task | `id`, `title`, `status`, `priority`, `due?`, `created`, `completed?`, `body?` | `id` is `t-<n>`, numbered by the server; `body` is its free-form content, a Loro snapshot ([body](../../core/libs/body/index.md)) |
| comment | `id`, `task`, `author`, `parent?`, `text`, `mentions[]`, `posted`, `resolved?` | `task` a foreign key into `task.task`, `author` into `person.person`; `parent` a root comment, never a reply, so replies are flat, one level; `resolved` only on a root |
| reaction | `comment`, `person`, `emoji` | one row per comment, person and emoji of core body's fixed set; toggled |

| Status | Meaning | Category |
|---|---|---|
| backlog | someday, not planned | backlog |
| next | planned, not started; a new task's, unless it names another | unstarted |
| active | under way | started |
| review | made, waiting on someone's check: a draft, a proof, a sign-off | started |
| done | completed, on its day | completed |

The statuses are the task's lifecycle, `status` in its models
(`shared/models/status.ts`), which `cella check feats` holds equal to
`task.task`'s CHECK, and the UI kit draws as the `status` kind
([statuses](../../core/libs/ui/index.md#statuses)): each its category's
glyph and tone, review's circle fuller than active's. They run in that
order, which the board's columns and the list's groups follow. Every
status but done is open: a project's tasks open count backlog, next,
active and review alike, by their categories; a card dropped in an open
column is a move, in Done a completion.

Priorities are `urgent`, `high`, `normal` and `low`. Seedling's
`cancelled` and subtasks are left out: a task no one will do goes back to
the backlog, and subtasks wait for a need.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `task:task:create` | confluent | `edit-task` | each item alone | a fact; numbered by the server until rung 2 gives devices ids of their own |
| `task:task:move` | confluent | `edit-task` | each item alone | the status is a register: the last writer wins |
| `task:task:complete` | confluent | `edit-task` | each item alone | sets the status done with its day; the last writer wins |
| `task:task:set` | confluent | `edit-task` | each item alone | the priority and the due day are registers: the last writer wins; the entry carries what it changed, and a due day of null clears it |
| `task:body:save` | confluent | `discuss` | all or nothing | an editor's save of the merged body, signed by its device: each save carries the whole snapshot, so the later receipt holds every edit before it |
| `task:comment:post` | confluent | `discuss` | each item alone | a fact: comments are appended, each numbered by receipt |
| `task:comment:resolve` | confluent | `discuss` | each item alone | resolving a root or reopening it is a register: the last writer wins |
| `task:comment:react` | confluent | `discuss` | each item alone | a toggle: one reaction per comment, person and emoji, the last writer wins |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: every write of a task's registers and of
its comments is confluent, so a call of several applies each item that
stands and names each refused one; a body's save is all or nothing.
The api names each command's function by its verb, and by its entity
after it where that is not the task: `create`, `move`, `complete`,
`set`, `saveBody`, `postComment`, `resolveComment` and
`reactComment`. Task is held by `tools/calls.mjs`, so `cella check
feats` refuses one of them that takes one item or answers a write's
outcome. A call of several is one entry, signed once; a call of one is
the entry it always was. Its query by id, `task(db, ids)`, takes the
ids it reads and returns their tasks, one the reader cannot read or
that is not there left out; `tasks(db)` returns every one.

Each form on the tasks' pages declares its fields beside its reader, in
`server/api/forms.ts`, a custom field's definition in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a new task's
`title`, required, its `priority`, one of urgent, high, normal and low,
and its `due` day, a date; a move's `status`, or `to`, the board's
column a card was dropped in; a change's `set`, required, `priority` or
`due`, and the value it names; a comment's `text`, required, and the
`parent` it replies to; a resolve's `comment`, required, and
`resolved`; a reaction's `comment` and `emoji`, each required, and
`on`; and a completion none, its record the task. A body's save
declares core body's fields, `saved`: its `snapshot`, required, the
`base` it was edited from and each `contributor`; a custom field's
value, core field's `filling`: its `field` and its `type`, each
required, and its `value`; and a custom field's definition its `name`
and its `type`, one of core field's types, each required. So `cella
task create --help` lists them, and a flag or a field none declares is
refused before anything is signed.

Each field is its own register: a move and a change of priority both
stand, and two moves of one task resolve to the later receipt. A write
over a task not there, or a comment not there, or over one its actor
cannot read, is refused by its handler as it loads it, before its
payload is built, in the same words, the guards': `no task <id>`,
`no comment <id>. Name a comment of the task.`, so a refusal never tells
that a task exists. A move
sets any status short of done, and moving a done task back reopens it;
done is a completion, which records its day and keeps the first one.
A body is saved by an editor's browser, signed by its device, at a pause
and on leaving the body: it posts `task:body:save` with the merged
snapshot, and its entry names who contributed since the last save, as
core body's session tells it, each holding `discuss` in the task's
circle, which the feat's guard checks of each at the save as the
session does at every update. The saver reads the task, by the
terms of its row-level policy, but for the whole state a write's
transaction sees (`task.legible`), so `discuss` in its circle alone
saves no body its holder cannot read. Its `base` names the saved body the
browser merged, and the guard `task.based` refuses a save whose base is
not the hash of the body the task held, which the handler reads under
the row's lock as `replaced`, so a stale snapshot never erases another
editor's save ([the live
session](../../core/libs/body/index.md#the-live-session)).

A comment is a root or a reply to one: a reply to a reply is refused,
naming the root to reply to. Only a root is resolved, which folds its
replies away and reopens with a new reply. A comment's text is free
text, the author's to keep personal data out of
([trust](../../../../_corpus/doc/trust.md#personal-data)); a mention
is a structured reference to a core person, `@[address]` in the text
and a row of `task.mention` for each person it names, in the order
given: the person's address, the pseudonym every entry names them by,
never their name, which the thread draws as it stands, so erasing the
person's name erases what it reads. A reaction is refused where the
task's circle has `reactions` off, read by `circle.setting_of`, the
refusal naming the circle and the rule that turned it off.
Nothing a task write changes is read by an ordered write's guard, so none
waits. `002-powers.sql` registers the power in `cella.power`, and the
membership feat checks it.

Each of a task's handlers loads, decides, evolves and appends, as
expense's do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)).
A move, a completion and a change load the task the command names as
their reader, before the write's transaction, under every row-level
policy they read by; inside it they read the write's verdict date, read
the command as the domain event its
entry will be, on that date and by the actor, and evolve the task by
task's own evolve; a move to done is refused before evolve, a
completion's to make. Task's rules judge only its comments, so what
evolve leaves goes to the append as it is, and the guards still judge
the write as the notary settles it. The append writes the status and
completion day evolve left, and the priority and due day only where
evolve changed them, so a change of one register leaves another a
concurrent write set; it applies only where the task is still in the
status it was loaded in, its version, so an append over a task another
write moved since changes no row and is refused, `<id> moved on since
it was read`. A creation has no task to load: inside the transaction
it reserves its number and names the assembly's circle, and the append
inserts the task evolve makes from none, created on the verdict date,
its title the command's own. A body's save and a comment stay writes of
their own; each loads the task or the comment it names as its reader
first, and what it writes it reads again inside the transaction. Each
command maps each item to its write and runs them as one call (core
db's `call`), the atomic its label declares: item by item, each in its
own savepoint. Each item loads before the call's transaction, so no
item's load sees what another wrote, and a second move of one task in a
call is refused as an append over a task moved since its load. The spec `creating`, one item's write, is what `project-task`
wraps with its filing. The collection's actions call each command with
one item through core db's `plural`, so a form's post is the write it
always was, and a client's call of several is one call.

The handlers reach the database only through two ports (`server/ports/`,
[ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
each opened on the reader's connection for a load and on the write's
transaction for the rest: `Tasks`, to reserve a task's number, load a
task as evolve holds it, as its reader reads it, read who writes and
the verdict date, append what evolve left, and lock and save its body;
and `Threads`, to post a comment with its mentions, resolve or reopen a
root, read a comment's task and circle or a task's circle, and turn a
reaction on or off. Their pg driver, `server/drivers/pg/tasks.ts` and
`server/drivers/pg/threads.ts`, holds their SQL; the api binds each
handler to it (`server/api/writes.ts`), so `creating`, as
`project-task` calls it, takes no port.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `task:task:create`.

## Fields

A task takes custom fields through its field socket, `fields('tasks',
['text', 'number', 'money', 'date'], 'edit-task')`
(`shared/models/fields.ts`), core field's
([field](../../core/feats/field/index.md)): whoever holds
`arrange-features` over a circle defines one on its tasks, core's admin
power, and field's own command, `field:value:fill`, sets its value on a
task, allowed to whoever holds `edit-task` in the task's circle. Its
SQL plugs the socket, `field.lets_fields('tasks', ARRAY['text',
'number', 'money', 'date'], 'edit-task', 'task.holding(text)', 'task')`
(`server/drivers/pg/008-fields.sql`), its holder giving a task's circle, so a
field of another type, `ref`, is never defined on a task; task writes no fill command, guard or fold of
its own. A task's page reads its fields by `field.fields`, which serves
them only where it finds the viewer reads the task, its holder giving
the circle the task is in now, so one who cannot read the task reads
none of them.

## Powers

| Power | Lanterne |
|---|---|
| `edit-task` | every member, by the mandate on the members of the assembly (`{members: ag}`) |
| `discuss` | the members of the task's circle, every seat in it, by the mandate on the members of every circle ([circle](../../core/feats/circle/index.md#the-members-of-a-circle)) |

## Invariants

- a task is done exactly when it has its completion day;
- its status and priority are among the known ones.

That a task's project exists is `project-task`'s; that its assignee is an
active member, `membership-task`'s.

## Schema

`task` (`server/drivers/pg/`): `task.task` and `task.number`, the sequence its ids
take. The app role may select, insert and update; the guards role may
select. A task's `body` is a Loro snapshot with a canonical form, which
its column checks by `cella.document_canonical`, so bytes with none are
refused. A save's guard, `task.contributed` (`server/drivers/pg/006-body.sql`),
asks circle-person's `may` whether each contributor its entry names
holds `discuss` in the circle the entry names, which its handler read
from the task, and says who does not.

`task.comment` holds each comment under its receipt, in its task's
circle, copied as it is made; `task.mention` each person a comment's
text names, `(comment, n, person)`, `n` its place in the text. The app
role may select and insert both, and update a comment's `resolved`.
`server/drivers/pg/007-comment.sql` holds their guards: `task.posts` refuses a
post that is not the actor's own or names otherwise than its row, and
a reply to a reply, naming the root to reply to, and a reply's parent
is a comment of the same task by its key; `task.resolves` refuses
resolving a reply, naming its
root. Who may post or resolve is the `discuss` power's, in the circle
the payload names, which the handler read from the task.

Each comment guard's conditions are task's rules, declared once as data
in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
the order each guard tries them; `task.reacts` refuses a reaction that
is none of core body's six, one where the comment's circle has
`reactions` off, and one not on or off as its payload names. That a
comment's mentions, in order, are those its payload names compares two
`text[]`, which the builder has no term for, so it is a `sqlOnly` rule
at its place, its own `WHEN` with the same refusal. The guards stay
hand-written SQL, the authority, and each says its rule's words, its
reason and its fix with the values it read, the comment by the id the
payload names, its parent and its root, the emoji, and the circle and
the rule that turned reactions off, so a refusal reads the same in the
preview and from the notary. The
driver, `server/drivers/pg/rules.ts`, lists each guard task registers,
its comments' three with the columns their rules read and its body's
two, `task.contributed` and `task.based`, `sqlOnly`, and
`_tests/conformance.test.ts` (`cella test conformance task`)
holds each guard's `WHEN`s equal to its rules compiled and its `THEN`s
to their words, and refusing and allowing as `decide` does over
generated states, by the same rule and in the same words; and the
readers it names, whom a mention of a task may name, `readers`, equal
to those row-level security lets read it (`unread`) ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules),
[conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

Moving, completing and setting a task, `task:task:move`, `complete` and
`set`, judge their power over the task's own circle, read by
`task.owning(jsonb)`, the body's save's, never over a circle their
payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

A task's title may name a person, so it is personal data of class
`profile`, erased when asked, its subject the task, since no column
names whose it is (`server/drivers/pg/004-personal.sql`): a write commits to it
in the log, the vault keeps it, and the analytical contract shows it
commented personal.

## Folds

Each action folds by `server/drivers/pg/005-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
a task created under the id its entry names, its title as its
commitment, its priority, due day and status as its entry carries them,
on the entry's day; a move to the status its entry names, reopening a
done task; a completion on the entry's day, keeping the first;
a change of priority or due day, setting only what its entry carries, a due
day of null clearing it; a body's save, setting `body` to the snapshot its entry carries; a
comment's post, under the receipt its entry names, by its actor on its
day, with the mentions it names, a reply reopening its root;
and a resolve, setting the root resolved on the entry's day or reopening it.
A custom field's fill is core field's, and folds by its fold.

Its evolve (`shared/models/evolve.ts`) makes a task from its
create, in the status its entry names, on the entry's day, its title as
the commitment the log keeps; a move sets the status short of done and
clears the completion day, a completion sets it done on the entry's
day, keeping the first, and a change sets the priority or the due day
its entry carries; an erasure of the task's profile data takes its
title's commitment. Its lifecycle declares no moves, every open status
reached from every other, so no step moves it; evolve refuses a move to
done, as the table's CHECK refuses it, a create of a task there and an
event on one not. Its circle, which its entries name for the guards,
the assembly's where a create makes it, its body, which a body's save folds
apart, and its comments, mentions and reactions, rows of
their own, it leaves out. It replays a log from the tasks its founding
carried, each event upcast from the version its entry was written at,
as the notary stamped it (`$v`), to the latest before evolve sees it
([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `task.task`,
row for row ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
Its handlers run it to make each create, move, completion and change
they append; the folds stay the replay's engine.

## Shell

The `tasks` collection opens as a board grouped by status, its columns
backlog, next, active, review and done, each card naming its priority, due day,
assignee, a person, and project. Dragging a card into backlog, next, active or review is the
`move`, into done the `complete`, posted with the column entered and
signed as the acting member; a refused move leaves the card where it
was. The board also groups by priority, assignee or project. A task's
page, its header's crumb its id, completes it in its header (`complete`),
whose result the page shows at once, done on the day the page read it,
predicted by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's answer
reads the task again; refused, the task returns as read. Its status,
priority and due day each changed in the popover of its property (a status
of done is the completion), and each custom field defined on its
tasks in its circle a property under them, drawn and edited by core
field's engine, filled by field's `field:value:fill`; one who holds
`arrange-features` over its circle defines another below them
(`define`, the form core field offers);
its assignee and project are set in its Details, and its main area
opens on its body in core body's editor over the live session, read-only
for one who may read the task and not discuss it. Under it, past a
hairline, Activity: the task's events from the log and its threads, oldest
first, in core body's `Thread`, with the box that posts a comment and
its mention picker; one who may not discuss the task reads the threads
and has no box. A mention of a person is a row of their Inbox until
they reply in its thread or it is resolved ([the
inbox](../../core/feats/person/index.md#shell)). Its page is laid out as
`body` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)), and
it has no tab of its own.

## Code

Task is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the task, its comments, its actions, its lifecycle, its evolve and its rules; `./models` |
| `server/ports/` | interfaces | `Tasks` and `Threads`, what its handlers need of storage |
| `server/handlers/` | handlers | `create`, `move`, `complete`, `set`, the body's `saveBody`, and a comment's `post`, `resolve` and `react`, each taking a list and handed its port, and the spec `creating` |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Tasks` and `Threads` ports over `task.*`, its reads of `task.*`, its comments' and its Inbox's mentions, its rules compiled to its guards' SQL, and its folded tasks compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its forms, its published query and its analytical contract; `./api` |
| `client/components/` | components | `Comments`, `Complete` and `Create` |
| `client/api/` | bindings | the handle of its `tasks` collection, in `collections.ts`, by which other slices extend or list it and its views mount it; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `tasks` collection, its page and its card, which the shell mounts by spec; `./app` |

Its migrations kept their names and order as they moved from `core/sql/`,
and so their ids, `org:task/001-task.sql` and on.

## Lanterne

Thirty-seven tasks across the projects and the coop's own work, each
its circle's, its project's where it is filed in one, so each circle's
lens shows its own, and most given to a member of that circle: the Halles shop's
launch checklist and its care (Yusuf, Thomas, Amina, Léa), Ferrand's
proofs and press check (Hugo), Terres Vives's microsite (Léa, Amina),
Nuvola's newsletter and social calendar (Chloé, Malik), Julien's
October close, the amendments the assembly drafts (Camille, Chloé) and
coordination's staffing plan (Yusuf). Every status holds some: three
wait in review on someone's check, the microsite's wireframes, the
amendment on members who live abroad and Nuvola's 2027 retainer
proposal. The payment provider's go-live
checklist, `t-1`, has a body, the steps before go-live and on the day,
which the founding carries in with the task, as it carries a
document's versions, so a seeded Lanterne's log is its founding alone.
It carries in its thread too: Yusuf asks whether the payout account is
checked, and Amina replies, mentioning him, so the mention waits in
Yusuf's Inbox until he answers.

## Tests

- Slice tests (`_tests/`): the tasks' registers and the folds,
  a body's save setting the column to its entry's snapshot, a body with
  no canonical form refused, and a save naming a contributor with no
  `discuss` in the task's circle refused, naming them; a comment's post
  and resolve folded, a reply reopening its root; a reply to a reply,
  resolving a reply, and a post naming otherwise than its row refused,
  naming the root; and a mention reading its person's name, and erased
  once their name is.
- `_tests/task.test.ts` (`cella test slice task`): each
  handler writes the task evolve leaves, which its entries replay to,
  row for row; a change of the due day leaves the priority a write
  between its load and its append set; a move to done and a write over
  a task not there are refused before the append; and an append over a
  task another write moved since its load is refused, the other write
  standing; a call of several moves is one entry, applying
  each item that stands and naming each refused one by its place, a
  call where nothing applied is no entry, and each command declares
  whether a call is atomic.
- `_tests/evolve.test.ts` (`cella test slice task`): a log
  folded by task's folds and replayed by its evolve gives the same
  tasks, row for row, each title's commitment as the fold applies it;
  evolve refuses a move to done, as the CHECK does, a create of a task
  there and an event on one not; replay starts from the tasks the
  founding carried, and an erasure of a task's profile data takes its
  title's commitment.
- `_tests/against.test.ts` (`cella test slice task`): the
  replay comparison names a task the replay misses, one it holds and
  the fold does not, a changed column and a changed title's
  commitment, and none where the two agree.
- `_tests/intended.test.ts` (`cella test slice task`):
  completing it shows the task a page shows done on the day, its title,
  body and threads untouched; one done already keeps its first day, as
  evolve keeps it; a move, a change, a body's save and a comment are
  predicted by none.
- `_e2e/custom-fields.test.ts` (`cella test e2e custom-fields`): Yusuf, who
  arranges Web, defines an estimate, a number, on its tasks, and one of
  a type not core's is refused; Léa fills it on a task of Web's, and
  its page shows it; a value not a number, and a fill of a field not
  defined in the task's circle, are refused; Hugo defines a print
  budget on Brand's tasks and Sofia fills it on one; Inès, who reads no
  task of Brand's, reads neither that task nor its fields.
- In Chromium, Firefox and WebKit (`_e2e/completed.test.ts`, the
  shell's): Thomas presses Complete on his task while its post is held
  back, and it reads done at once, completed on the coop's day the page
  read, not the browser's, before anything reaches the log; let through,
  it settles on that day, with no mark.
- In Chromium, Firefox and WebKit (`ts/_e2e/thread.test.ts`): Léa posts
  on a task of Web's, mentioning Thomas through the picker, and the
  mention waits in Thomas's Inbox; Thomas replies and it leaves; Léa
  resolves the thread, which folds its replies away; a reply to a reply
  is refused, naming the root; and the founding's thread on `t-1` waits
  in Yusuf's Inbox; screenshots light and dark. No one at Lanterne reads
  a task without discussing it, since Lanterne grants `discuss` to the
  members of every circle, so the box withheld from such a reader is not walked.
- In Chromium, Firefox and WebKit (`ts/_e2e/body.test.ts`): Léa and
  Thomas edit one of Web's tasks in two tabs, each seeing the other's
  edits; each browser saves at its pause, signed by its device, the
  entries naming both; a reload opens on the save, and Camille, seated
  in other circles, opens it on the save too, since Lanterne grants
  `discuss` to the members of every circle; screenshots light and dark.
- In Chromium (`ts/_e2e/body.test.ts`): Léa and Thomas, on a task
  whose body was never saved, save from one base at once; the save that
  lands second is refused for its base and its browser merges the saved
  body, so the column and a reload hold both members' edits, and every
  entry replaced the body its base names.

## Queries

Its published query ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/009-queries.sql`, `task.worklist`, reads each task, its circle, title, status, priority and days, as its reader reads it, under its row-level policies. A graft joining the task feat reads it only through it, never its table ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): membership-task and project-task, their guards as `cella_guards`, who reads the whole, so task publishes no guard query. It is declared among its calls, in `server/api/queries.ts`, and the web shell serves it as any query.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `task.tasks` to the analytics shell: each task, its status, priority and days. It is scoped by `circle`, the circle that owns the task. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside it, `task.readable`, in `server/api/readable.ts`: each task its reader reads, its id and its circle, reading as its reader, by which a command that names a task loads it as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
