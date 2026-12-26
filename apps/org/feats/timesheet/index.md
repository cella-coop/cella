+++
title = "Timesheet"
updated = 2027-01-02
+++

Time worked, by worker and day, member or not, and each worker's
timesheet, a month of it in each circle they work for, which they submit
and someone else approves. Approved time is what payslips hold and a
work share by time divides, and it is counted against projects' budgets.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| entry | `id`, `circle`, `member`, `day`, `minutes`, `billable`, `note` | the member's address; whole minutes, at most a day |
| period | `circle`, `member`, `month`, `submitted?`, `approved?`, `approver?` | `month` is `YYYY-MM`; one per circle, member and month |

A period is a **month**, not seedling's week: Lanterne's payroll, its
books and its retainers run by the month, and the work share by time
worked sums approved months (`returns-timesheet`).
A period is a member's month **in one circle**: time a member works for
Web and for Brand in October is two months, Web's and Brand's, each
submitted and approved apart, so approving Web's closes only Web's
entries to new time and Brand's month stays open.
A period is **open** until its member submits it, **submitted** until
someone approves it, and **approved** for good. Time is written in
minutes, since a signed request holds integers only, and shown in hours;
hours are typed with a comma or a point and read by string into whole
minutes by core's `minutes`, past two decimals refused, never through a
float.
The note says what the time was spent on, the org's work record, not
personal data (`003-personal.sql`): a log carries it as written and
its fold writes it again. An entry's minutes are personal data of class
`payroll`, registered by the member's address (`006-salted.sql`): a log
and a correction commit to them, and the vault keeps them, so the log's
digest confirms no guess at a colleague's time. Erasing a member who
has left restricts them; once their clock runs out `cella vault sweep`
redacts them to NULL, the one change an approved month's entries take
(`cella.redacting()`), and every sum passes them over.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `timesheet:entry:log` | confluent | `log-time` | each item alone | entries add up in any order |
| `timesheet:entry:correct` | confluent | `log-time` | each item alone | lowers the member's own entry, to none where none was worked: two corrections leave the lower in any order |
| `timesheet:period:submit` | confluent | `log-time` | each item alone | a flag the member sets on their own month; submitting again keeps the first day |
| `timesheet:period:approve` | ordered | `approve-time` | the caller's, all or nothing unless they ask | closes the month to new entries: it fixes which entries were approved |
| `timesheet:body:save` | confluent | `discuss` | all or nothing | an editor's save of the merged body: each save carries the whole snapshot, so the later receipt holds every edit before it |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: an entry, a correction and a submission
each stand alone, so a call of a week's entries applies each day that
stands and names each refused one; a call of approvals is approved
whole unless its caller asks each month alone; a body's save is all or
nothing. The api names each command's function by its verb, and by its
entity after it where that is not the timesheet: `logEntry`,
`correctEntry`, `submitPeriod`, `approvePeriod` and `saveBody`. Timesheet is held by
`tools/calls.mjs`, so `cella check feats` refuses one of them that takes
one item or answers a write's outcome. A call of several is one entry,
signed once; a call of one is the entry it always was. Its query by id,
`entry(db, ids)`, takes the ids it reads and returns their entries, each
with its month's sheet, the latest day first, one the reader cannot
read or that is not there left out; `sheet(db, periods)` takes the
months it reads, each a member's month in a circle, and returns their
sheets; `sheets(db, member)` returns every month of a member.

Each form declares its fields beside its reader, in
`server/api/forms.ts`, a body's save in `server/api/body.ts`, and a
command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a log's `day`,
a date, and `hours`, each required, `billable`, `internal` for the
org's own time, `note` and `circle`, `logged`, which
`project-timesheet` reads too; a correction's `hours`, required; a
month submitted or approved from a person's page its `month`,
required, `YYYY-MM/<circle>`, and from an entry's page none, its month
the entry's; and a body's save core body's `saved`, its `snapshot`,
`base` and each `contributor`. So `cella timesheet log --help` lists
them, and a flag or a field none declares is refused before anything is
signed.

A log or a correction and an approval of its month do not commute:
logged or corrected first, the entry is in what was approved as it then
stands; approved first, it is refused. Approval is therefore ordered, as
closing a period of the books is, and every log and correction stays
confluent. At rung 1 the entry's triggers read its period `FOR SHARE` and
the approval updates it, so Postgres serialises them. A correction of
an entry not there, or of one its actor cannot read, is refused by its
handler as it loads it, before its payload is built, in the same words,
its guard's: `no entry <id>. Name an entry the org holds.`, so a
refusal never tells that an entry exists. Every other refusal before the
append is said below.

Each of timesheet's handlers loads, decides, evolves and appends, as
expense's do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)).
A log, inside the write's transaction, reserves the id its entry takes,
names its circle, the one it names or the root's, and loads its
member's month of its day in that circle; a correction loads the entry
it names and its month, and a submission and an approval the month they
name, as their reader, before the write's transaction, under every
row-level policy they read by, a month its reader cannot read loading
as none. Inside the transaction each reads the write's verdict date and
its actor, a submission the month's entries with time in them, reads the command as the domain event its
entry will be, and evolves what it loaded by timesheet's own evolve.
What evolve would refuse is refused before it, in the words of the
trigger or the guard that refuses it: a log into an approved month,
`the member's <month> in <circle> was approved on <day>: it takes no new
entries`; a correction of no entry, `no entry <id>. Name an entry the
org holds.`, and of one in an
approved month, `…: its entries stand`; a submission of an approved
month, `the member's <month> in <circle> was approved on <day>`, as an
approval of one is; and an approval of a month not there, `the member
has no timesheet for <month> in <circle>. Name a month its member logged
time in.`, or not submitted, `the member's <month> in <circle> is not
submitted`. Timesheet's rules then judge what evolve leaves, before
anything is written, in the rule's words, its reason and its fix with
the values it read, the day, the month and its circle, or the entry:
an entry on a day that has come, a month submitted with time in it,
approved by someone other than its member once it is over, and an entry corrected by its worker. The
guards and the triggers still judge every write as the notary settles
it. A month's version is its approval day as loaded, none for a month
open, submitted or not there, since approval is the one ordered write:
the append reads it first, locking the month's row for an update where
the write moves it and sharing it where it does not, as the entry's
triggers read it, and changes nothing where it moved, refused as
`<what> moved on since it was read`, so a log, a correction and a
submission stay confluent with one another and none passes an approval
made since its load. The append inserts the entry evolve added with
the minutes the command names, its trigger making the member's month
where none is there, brings the entry evolve corrected down to the
minutes given, keeping it where it holds fewer, makes or keeps the
first day of a month evolve submitted, and approves a month evolve
approved, by its actor. An entry's minutes are personal, so evolve
holds only that the log commits to them, and the append takes them
beside it, as expense's takes a claim's label. A body's save stays a
write of its own; it loads the entry it names as its reader first, and
what it writes it reads again inside the transaction. Each command maps
each item to its write and runs them as one call (core db's `call`),
the atomic its label declares: item by item, each in its own savepoint.
Each item but a log loads before the call's transaction, so no such
item's load sees what another wrote, and a second approval of one month
in a call is refused as an append over a month approved since its load. The specs `logging`, `correcting` and
`submitting`, one item's write, are what a graft wraps in a write of
its own, as `project-timesheet` files an entry under a project. The
collection's actions and core's people's call each command with one
item through core db's `plural`, so a form's post is the write it
always was, and a client's call of several is one call; the grafts
that log the feat's own time, `employment-project-timesheet`'s week and
its imports, call `logEntry` with one item through core db's `single`.

The handlers reach the database only through one port, `Timesheets`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: to claim a new entry's id and load its month,
load an entry and its month or a month, as its reader reads them, read
who writes and the verdict date, count a month's entries with time in
them, append what evolve left, and lock and save its body. Its pg
driver, `server/drivers/pg/timesheets.ts`, holds their SQL; the api
binds each handler to it (`server/api/writes.ts`), so `logging`,
as `project-timesheet` calls it, and every write a graft or a test
calls take no port.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `timesheet:entry:log`, `timesheet:period:approve` and `timesheet:period:submit`.

## Powers

| Power | Lanterne |
|---|---|
| `log-time` | the members of the working circles, by the circle membership each hire gives (Lanterne's grant), member or not |
| `approve-time` | the circle leads, finance and the manager |

Logging and submitting register whose time they concern, the member
the payload names (`circle.lets_own`, `011-own.sql`), and core's guard
on `log-time` judges it: a mandate scoped `holder` covers only the
actor's own, and a mandate over a circle's records may log or submit
another member's time there. A correction names only its entry and
registers no person but its record as its actor's own
(`circle.lets_actor_own`, `011-own.sql`), so core's guard takes it as the
actor's under `log-time`'s default, scoped to its holder
(`tools/whose.mjs` lists it),
and a correction is the member's own by `timesheet.corrects`; approving never is (`timesheet.approves`).
`002-powers.sql` registers the powers in `cella.power`, and the
membership feat checks them; that a lead approves only the time
of those seated in their circle is `membership-timesheet`'s.
`log-time` is a mandate default of the legal form's that names no
grantee, granted to whom the founding motion names: Lanterne grants it to the
members of Web, Brand, Marketing and Operations, each of them, and a
hire makes its worker a member of its working circle from the first
day of the contract to its last, member of the org or not
([legal mandates](../../core/feats/circle/index.md#legal-mandates)). Whose time an entry
is on its day, within the worker's employment and no suspended or former
member's, is `employment-timesheet`'s and `membership-timesheet`'s.

## Invariants

- an entry is on a day that has come (`timesheet.logs`), its member
  the actor where a mandate scoped `holder` covers it (core's guard on `log-time`, by
  `circle.lets_own`);
- an entry is logged as more than no time (`timesheet.some_time`) and
  is at most a day;
- an entry changes only by lowering its time, to none at the least, and
  is the actor's own (`timesheet.lowers`, `timesheet.corrects`);
- an entry's month is its circle's, the month of its circle, member and
  day (`timesheet.open_period`);
- no entry goes into an approved month, nor is corrected in one
  (`timesheet.open_period`, `timesheet.lowers`, SQLSTATE `09000`);
- a month is submitted by the write and holds time of its circle
  (`timesheet.submits`), its member the actor where a mandate scoped `holder` covers it
  (core's guard on `log-time`, by `circle.lets_own`);
- a month is approved once it is over, only once submitted, by someone
  other than its member, and stays approved (`timesheet.approves`,
  `timesheet.stays_approved`).

A day of more than 24 hours across entries is not refused, since two
entries logged apart can each pass and together exceed it; the fixture
check keeps Lanterne's days plausible. A mistake is corrected before
the month is approved: an entry typed too high is lowered, to none where
none was worked, and the log keeps what it was logged as and each
correction; time missed is an entry of its own. Once the month is
approved its entries stand, and correcting one then is not built.

Each guard's conditions are timesheet's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): an
entry is on a day that has come; a month is submitted by the write,
with time in it; it
is approved, by the write's actor on the verdict date, by someone other
than its member, once it is over; and an entry is corrected by its
worker. The guards stay hand-written SQL, the authority, and each says
its rule's words, its reason and its fix with the values it read, a day,
a month and its circle, the first day after a month, and an entry by
the id the payload names, and never the member, so a refusal reads the
same in the preview and from the notary; the driver,
`server/drivers/pg/rules.ts`, lists
each guard timesheet registers, its four with the columns their rules
read and its body's three `sqlOnly`, and `_tests/conformance.test.ts`
(`cella test conformance timesheet`) holds each guard's `WHEN`s equal
to its rules compiled and its `THEN`s to their words, and refusing and
allowing as `decide` does over generated states, by the same rule and in
the same words ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules),
[conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)). The triggers, that an entry has time, lowers it alone
and goes into no approved month, and that a month stays approved, stay
SQL's: they are no guard.

## Schema

`timesheet` (`server/drivers/pg/`): `timesheet.entry`, `timesheet.period` and
`timesheet.sheet`, each month's hours, billable hours, entries and state,
summed over the entries of its circle, member and month.
The app role may select and insert entries, draw an entry's id from
its sequence, update their minutes, and update periods; the guards role may select. A month's `entries` counts
those with time in them.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
An entry names the circle its time is worked for (`circle` in its log),
and its month is that circle's: the first entry of a member's month in a
circle makes the month there, so a month of Web's holds Web's time and
no other circle's. Every write on a month, its submission and its
approval, names the month's circle in its request and its payload,
which core's guard on every power reads a mandate's scope against: a
lead approves their own circle's months and is refused another's, the
refusal naming the circle
([who may act](../../core/grafts/circle-person/index.md#who-may-act)).

`timesheet:entry:correct` judges its power over the entry's own circle,
read by `timesheet.owning_entry(jsonb)`, never over a circle its
payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
A month's submission and approval stay keyed by the circle they name,
and judged over it.

## Folds

Each action folds by `server/drivers/pg/007-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
an entry under the id the entry names, its note as written and its minutes as their
commitment, the feat's trigger making the member's month as it did. An
entry is logged with its time, so its minutes fold as one, the least an
entry holds, as a carried number that takes no null does. A correction
keeps the commitment to the minutes it brought the entry to; a month
folds submitted, keeping its first day, and approved by the entry's
actor, on their entries' days.

Its evolve (`shared/models/evolve.ts`) makes an entry from its
log, under the id the entry names, its note as written, its minutes as
the fold writes them, one, and each commitment to them the log keeps
by its member, its log's and each correction's; the log makes its
member's month in its circle where none is there, and an entry into an
approved month is refused, as the trigger refuses it. A correction keeps
its commitment and leaves the column as it is; a submission makes the
month or keeps its first day; an approval sets its day and its
approver, the entry's actor, and is refused for a month not there, not
submitted or approved already, as the trigger refuses it. Timesheet
declares no lifecycle, so no step moves a month: evolve sets its days
as its folds do. An erasure of a member's `payroll` data takes their
entries' minutes and the commitments to them. An entry's body, which a
body's save folds apart, it leaves out. It replays a log from the
entries and months its founding carried, a carried entry's minutes
none, each event upcast from the version its entry was written at, as
the notary stamped it (`$v`), to the latest before evolve sees it
([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `timesheet.entry`
and `timesheet.period`, row for row ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
Its handlers run it to make each log, correction, submission and
approval they append, and the browser runs it to predict what a form's
write leaves (see [Shell](#shell)); the folds stay the replay's engine.

`_tests/evolve.test.ts` (`cella test slice timesheet`) folds a
fixture log by timesheet's folds and replays it by its evolve, and
finds the same entries and months, row for row, each commitment to an
entry's minutes as the fold applies it; evolve refuses an entry into an
approved month and an approval of a month not submitted, as the
triggers do, an entry logged twice and a correction of one not there;
replay starts from the rows the founding carried, and an erasure of a
member's `payroll` data takes their minutes and commitments.
`_tests/against.test.ts` holds the replay comparison to name an
entry the replay misses, one it holds and the fold does not, a changed
column, a changed month and a changed commitment, and none where the
two agree.

`_tests/timesheet.test.ts` (`cella test slice timesheet`) holds
that each handler writes the entries and months evolve leaves, which its
entries replay to, row for row, a correction lowering alone; that a
write over an entry or a month not there, over an approved month, or
that the rules refuse is refused before the append; and that an append
over a month another write approved since its load is refused, the
other write standing; that a call of a week's entries is one entry,
applying each day that stands and naming each refused one by its place;
that a call where nothing applied is no entry; that a call of approvals
is approved whole unless its caller asks each month alone; and that each
command declares whether a call is atomic.

`_tests/intended.test.ts` (`cella test slice timesheet`):
submitting and approving move the month an entry's page shows, and the
entry's standing with it, as their events evolve it, dated by the day
given and approved by its actor, its hours and entries untouched; a
month submitted again keeps its first day; a log, a correction and a
body's save are predicted by none, nor what evolve refuses from the
month shown, an approval of a month open or approved and a submission
of one approved.

## Reads

Who reads time is a row-level policy (`server/drivers/pg/004-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)): a member reads their own entries, months and sheets; whoever holds `approve-time`, `prepare-payroll` or `distribute-surplus` reads those of the circles their mandate covers, so Web's lead reads Web's time and the Treasurer everyone's; `read` opens none of it, since the feat's own policy replaces core's; no one signed in reads any. `timesheet.sheet` reads as its reader. A write's transaction reads every row.

## Shell

The `timesheets` collection lists every entry in a table grouped by where
its month stands, open, submitted (the approval queue) and approved, the
latest day first, with its worker, a person, their name a hidden field
to group and chart by, and its project from the grafts. Its New form is the
acting worker's week (`employment-project-timesheet`): a project to a row,
the org's own time last, and a day to a column, each cell adding the
hours typed into it, the feat's log, booked to the row's project by
`project-timesheet`; the feat's own one-entry form, with a note, is what
that replaces. Each row names the circle its time is worked for, chosen
by the worker among the circles they sit in, and its hours log in that
circle's month: a project's row offers the project's circle first where
the worker sits in it, and the org's own time the root's, so time
logged from the shell lands in the month of the circle it was worked
for and is approved by whoever holds `approve-time` over that circle. An entry's page is titled by its note, or without one its hours and day,
its header's crumb its id, and opens on its worker's month, a panel, then
its Notes, its body (`panels`, [record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)), with
no tab; in its
header, it lets its worker correct the entry's hours down while the month is not approved,
and submits the entry's month, its circle's, while open or approves it
once submitted, whose result the page shows at once, its month's
standing and the day it was submitted or approved (the approver is
predicted too, but the page does not draw it), predicted by its evolve (`intended`,
[immediate intent](../../core/libs/ui/index.md#immediate-intent)) until the
write's answer reads the entry again; refused, the entry returns as
read. A correction's hours are personal, which evolve holds only as
their commitment, so the page shows them once the correction settles.

On core's people the feat serves a person's months, a row for each
circle's, the latest first, each with who approved it by name, and the
same writes, submitting one's own and approving someone else's, each
month named as its row is keyed, `YYYY-MM/<circle>`. It draws none of
it there itself: its `./bindings` offers `hoursFor`, a plug of the months with
their Submit or Approve, which the `timesheet-employment` plugin plugs
into employment's `panels` socket, drawn on a worker's Work tab with the
months timesheet served ([plugins](../../../../_corpus/doc/architecture/plugins.md#how-a-plugin-acts)).

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
A period's tone is its own map, `stateTone` in `shared/models/timesheet.ts`,
never a literal in a block's markup.

## Code

Timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the entry, the period and the sheet, its actions, its body's save, its evolve and its rules; `./models` |
| `server/ports/` | interfaces | `Timesheets`, what its handlers need of storage |
| `server/handlers/` | handlers | `log`, `correct`, `submit` and `approve`, and the body's `saveBody`, each taking a list and handed its port, and the specs `logging`, `correcting` and `submitting` |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Timesheets` port over `timesheet.*`, its reads of entries and sheets, its body's reads, its rules compiled to its guards' SQL, and its folded entries and months compared for replay equality |
| `server/api/` | api | its slice, its extension of core's people with a person's months, its writes bound to the pg driver, its forms, its body's mount, its published queries and its analytical contract; `./api` |
| `client/components/` | components | `Log`, `Period`, `Sheet` and `HoursFor` |
| `client/api/` | bindings | `hoursFor`, the plug a person's months fill, offered by `offer` and drawn by `HoursFor`, which stays its own; the handle of its `timesheets` collection, in `collections.ts`, by which other slices extend or list it and its views mount it; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `timesheets` collection and its page, which the shell mounts by spec, and beside them, `extensions`, its extension of core's people, declared so a person's page reads their months as timesheet's own part, which employment's `panels` hands `hoursFor`; `./app` |

Its migrations kept their names and order as they moved from `core/sql/`,
and so their ids, `org:timesheet/001-timesheet.sql` and on.

## Lanterne

Timesheets began on 1 September 2026. Every worker logs seven hours a
working day, the 35-hour week of the internal rules, under a third of it
billable, in line with what the invoices bill at the 80 € hourly rate.
Each works for one circle, so each has one month a month, which the
fixture names with its circle as it names their entries', but for the
last week of October, when Camille gives part of hers to coordination
and the assembly and Julien an hour a day to the assembly's accounts.
September is submitted by everyone and approved: each lead approved their
circle's, Julien in finance the leads and Inès, who is no member yet
and sits in Web, and Camille as manager Julien. Inès logs hers by the
grant to Web's members, as each worker does by their working circle's. October is open, but for Sofia's, submitted
early for Hugo to approve. October's months are approved by the same
hands: Camille as manager approves each worker's, Sofia's once it is
submitted already, and Julien as treasurer approves Camille's own in
coordination and the assembly, which no lead's mandate reaches, since
a lead's `approve-time` holds on their own circle alone.

## Queries

Its published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/009-queries.sql`, read as their reader reads them, under the tables' own row-level policies: `timesheet.logged`, each entry, its member, day, minutes and whether it is billable, its note left out; `timesheet.periods`, each member's month in a circle and the days it was submitted and approved; and `timesheet.sheet`, `001-timesheet.sql`'s, each period's hours and where it stands. A graft joining the timesheet feat reads it only through them, never its tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): membership-timesheet, payslip-timesheet, project-timesheet and returns-timesheet, their guards as `cella_guards`, who reads the whole, so timesheet publishes no guard query; returns-timesheet's division, which divides every worker's approved time, reads them as its owner. They are declared among its calls, in `server/api/queries.ts`, and the web shell serves each as any query. project-timesheet's sums of a project's time, which a page reads through the port, read its contract, `timesheet.entries`, never its tables.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `timesheet.months` to the analytics shell: each month's time in minutes, summed over every entry. An entry is its member's, so no row is one member's time. It is shared by `month`. Each month is counted: `timesheet.months_contributions` holds each person's minutes in it, all of them and the billable, which only the port reads, to withhold a month from a reader where open books does not share it ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)).

For the grafts that know what an entry was for, it publishes `timesheet.entries`, each entry's time by its day and whether it is billable, the grain project-timesheet sums by project. An entry is its member's, so it is counted too, each cell one entry: `timesheet.entries_contributions` holds whose each entry is, its circle and its minutes, under a default floor of 5 contributors, the largest at most 50 % and the two largest at most 80 %, the disclosure study's, so a cell reads only to whoever's powers read the entry. A graft's contributions read it for each person's part of what they sum, as no report does, and a graft's counted view summing an entry's minutes draws on `timesheet.months_contributions`, whose values hold a person's time wherever it is summed ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

## Body

An entry keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `timesheet:body:save` (`server/drivers/pg/008-body.sql`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`timesheet.legible`), and `based` refuses one that did not merge the body it replaces.

`timesheet.lowers` leaves the body free: an update that changes no other column, keys included, passes once the record is fixed and when repeated, and one that changes another column beside it is refused as that column alone is.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, and is refused with another column beside it, and by one who does not read the record.
