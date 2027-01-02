+++
title = "project-timesheet"
updated = 2027-01-01
+++

Time against a project, what it spent of the budget, what it cost the
org, and where the budget lands at the pace so far. An entry booked
to no project is the org's own time, not invalid. Declared by
`timesheet`.

## Schema

`project_timesheet` (`server/drivers/pg/`):

- `project_timesheet.booking`: an entry and its project, with no foreign
  key into either feat. A trigger refuses an entry or a project that does
  not exist, or a project that is archived (SQLSTATE `09000`).
- `project_timesheet.rate`: the hourly rate billable time spends a budget
  at, from a day on, in the minor units of its `currency`, the org's base,
  which it is held to (`rate_in_base`) until foreign exchange is built,
  so the time it prices sums in one currency. It is a parameter, seeded with the org's
  rate card; a write to it, and a rate per project or per client, are not
  built.
- `project_timesheet.cost`: what an hour of the org's time costs it,
  from a day on, in the minor units of its `currency`, the base as the
  rate's (`cost_in_base`): pay and the employer's contributions over the
  hours worked. A parameter as the rate is; a cost per member, or one
  read from the pay runs, is not built.
- `project_timesheet.costed`: each booked entry with the rate and the
  cost in force on its day and its minutes, as its reader reads the
  entry.
- `project_timesheet.elapsed(…)`: how far through its span a project is
  on a day, 0 on the day it starts, 1 on its due day, once archived or
  once every milestone is complete, unknown without a due day, which its
  analytical contract's forecasts read.

A project's burn and forecast are its analytical contract's, read
through the port ([analytics](#analytics)).

The app role may select and insert bookings; the guards role may select.

The rate and the cost are records of their own, commented `'record:
…'`: each names its owning circle, `circle`, a foreign key into core's
circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)), the root's, the
assembly's, unless the write that makes it names another. `booking` is a
link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows link an entry to
the project its time is for and are no records of their own, so it keeps
no circle of its own and declares its ends, `entry = timesheet.entry.id,
project = project.project.id`. It takes core's policy `ends`, so a
booking reads where the entry and the project both read, each under its
own feat's row-level policies, in its own circle. Its reads of an
entry's project and of a project's latest entries read it through
core's `circle.linked` instead, the bookings either of whose ends their
reader reads ([reading](../../core/feats/circle/index.md#reading)), so a
booking shows to a reader of either end, the other as Restricted
([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Commands

| Action | Label | Power | Why |
|---|---|---|---|
| `timesheet:entry:log`, on a project's page | confluent | `log-time` | the timesheet feat's log and the booking, in one transaction under its verdict |

The feat's guards judge the entry, the graft's trigger the booking. An
entry is booked when it is logged; moving it to another project is not
built. `booking` (`./api`) books the entry a write logs, under that
write's op: this graft's `logEntry` over the feat's log, which needs
`log-time`, a mandate the org grants (Lanterne: each working circle's
members, a member there by their hire), member or not; the week
`employment-project-timesheet` builds books each project's cell through
it.

Logging time on a project's page declares its fields beside its reader,
in `server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): the timesheet
feat's entry's, its `logged`, which its api exports beside its reader,
a `day`, a date, and `hours`, each required, `billable`, `note` and
`circle`; the project is the page's. So `cella project-timesheet log
--help` lists them, and a flag or a field none declares is refused
before anything is signed.

## Calls

Its write, `logEntry` (`./api`), named as the timesheet feat's command
it serves, takes a list of entries, each booked to its project, and
answers `Called`, `{ applied, refused, entry }`: each item alone, as
timesheet's label for `timesheet:entry:log` declares, so an entry on an
archived project is refused by its place and the others stand, in one
entry signed once. Its read of a project's time, `time`, takes the
projects it reads and answers one for each, in their order, the org's
rate, today and the actor's seats read once for the call: each circle
they have sat in, with the spans they sat in it, so the form offers the
circles of whichever day it names. It
is held by `tools/calls.mjs`, which holds its api for the command it
serves ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Invariants

- a booking's entry exists, and its project exists and is not archived.

## Folds

A booking folds by `project_timesheet.fold_log` (`server/drivers/pg/004-folds.sql`,
[folds](../../../../_corpus/doc/architecture/commands.md#folds)), on `timesheet:entry:log`, once
the timesheet feat's fold has logged the entry: the entry booked to the
project its entry names, where it names one, the graft's trigger judging
the project again, as it did. An entry that names none is the org's
own time. The rate and the cost are parameters no action writes, which
the founding carries.

Its evolve, `shared/models/evolve.ts`, makes the same bookings from its
own domain event, `booked`, from the bookings the founding carried: a
log's where it names a project, an entry booked once. The log's entries
carry the version of `booked`, registered in `004-folds.sql` ([domain
events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`booking` loads, evolves and appends, as expense's grafts do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/book.ts`. Once the write it wraps has logged the entry,
by the timesheet feat's own load, decide, evolve and append, it loads
the entry's booking, with the verdict date; reads the log as its domain
event, `booked`, by the actor on the verdict date, and evolves the
booking loaded by it; and appends the booking evolve made. `book`, the
handler of its `logEntry`, wraps the feat's `logging` so for each item
of its call. Project-timesheet declares no rules: its
trigger judges the append as the notary settles it, refusing an
archived project. An entry is booked once, as it is logged: its evolve
refuses a second booking of an entry it holds, as the booking's key
does, so the append checks no version.

## Tests

`_tests/folds.test.ts` (`cella test slice project-timesheet`): an entry
folds booked to its project, one naming none left the org's own, and
its spend and cost sum by minutes before they round.
`_tests/evolve.test.ts`: a fixture log folded by the folds and replayed
by its evolve gives the same bookings, row for row, from the bookings
the founding carried, and refuses a second booking of an entry it
holds. `_tests/book.test.ts`: time logged against a
project is logged and booked in one write, and time against an archived
project is refused, leaving no entry; a call of two, one on an
archived project, books the other alone in one entry and refuses it by
its place. `_tests/time.test.ts`: `time` read for a member whose seat
moved from one circle to another answers both seats with their spans,
so a day before the move offers the circle seated then and today the
new one. `_tests/conformance.test.ts` holds that it registers no
guard, so it says no words of its own, and replays a fixture log
holding `booked` at every version through its upcaster chain into its
evolve. `_tests/reads.test.ts`: a project's
latest entries, read as a reader of the project alone, show an entry of
another circle as a Restricted row after the one they read, every field
null, and its hours by member only the member they read; the Project
column, read as a reader of the entry alone, names its project
Restricted, with no id, and the project's page shows them no entry; and
a reader of both, or read whole, reads each whole.

## Reads

`costed` reads as its reader, each booked entry as its time does, through the booking's own policy, `ends`, so an entry or a project its reader cannot read is none of what it holds (`server/drivers/pg/002-cost.sql`, `server/drivers/pg/003-reads.sql`); a project's burn, its time at the org's rates summed over every member, is its analytical contract's `burn`, which the project page reads through the port as its reader ([analytics](#analytics)).

Its reads of a booking read it through `circle.linked`, so a booking shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id, its title or its time:

- the timesheets' Project column names a project its reader cannot read Restricted, with no id, so the entry shows in no project's jump to its time;
- a project's latest entries, on the project's Budget tab, show an entry its reader cannot read as a Restricted row after those they read, its id, member, day, hours and kind null, drawn as Restricted, linking nowhere, and in the page's Related as Restricted, an entry. Having no day, such a row is never among the latest of those they read: the twenty rows are those they read, latest first, then Restricted ones while room is left.

A project's time reads only bookings of a project its reader reads; its hours by member read `costed`, so they sum only the entries its reader reads; its hours, billable hours and spend read `burn` through the port. `_tests/reads.test.ts` (`cella test slice project-timesheet`) holds each as a reader of the project alone, of the entry alone and of both.

project-timesheet reads the feats it joins only through what they publish, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): project's `project.portfolio` and timesheet's `timesheet.logged`, each reading as its reader, so a booked entry shows only to whoever reads it, and its trigger judges a booking by them as its writer. Its analytical contract reads as its owner, through project's and timesheet's contracts, `project.projects`, `project.milestones` and `timesheet.entries`, and its contributions through timesheet's, `timesheet.entries_contributions`, which only the port reads, as it reads the graft's.

## Shell

Adds to each entry its project's title, a field the timesheets group
and filter by, Restricted where its reader cannot read the project; to
each project the hours of the entries its reader reads and what they
spent, a card field of the projects' gallery, and its project's id, a hidden field by
which a project's page jumps in Related to its time. On a project's Budget
tab it adds: the hours, billable hours and what they spent, read
through the port as the page's reader reads them, exact where they read
every entry in them, where open books shares them otherwise, and said to
be withheld where it does not, or not read, with why, where the port
cannot answer, as on a server with no analytics shell, the rest of the
tab drawn all the same; the hours by member, the latest entries,
an entry its reader cannot read Restricted, and logging time against the project as the acting
member, for the circle they name among those they sat in on the day the
entry names, the project's offered first where they sat in it, so the
entry goes into their month of that circle. The form offers the circles
of the day its Day field holds, today until the member picks another,
and offers again as the day changes, from the seats `time` read, with
no request of its own: a past day after a seat change offers the
circles seated then, never today's, and a day they sat in none offers
no Circle, as for a member with no seat. Logging time is a create, an entry the server makes, so it
shows once it settles and the extension declares no `intends`
([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Code

Project-timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a project's time and burn, and its evolve; `./models` |
| `server/ports/` | interfaces | `Bookings`, what its handlers need of storage |
| `server/handlers/` | handlers | `book`, a call of its entries, and `booking`, the booking another write's entry is wrapped in, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Bookings` port, an entry's booking loaded and appended; its reads of each entry's project and each project's time; and its replay equality, `against` |
| `server/api/` | api | its slice on timesheets and projects, a function of the shell's analytics port, its write, `logEntry`, and booking bound to the pg driver, its analytical contract and `against`; `./api` |
| `client/components/` | components | `Time`, a project's time on its Budget tab |
| `client/api/views/` | app | what it adds to timesheets and projects; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

The rate is 80 € an hour, the 560 € day rate over a seven-hour day. An
hour costs the org 23,64 €: September's pay run, 36 400 € with the
employer's contributions, over the 1 540 hours logged in it. Since
September the Halles shop's time has spent about 16 000 € of its 48 000 €,
Ferrand's 13 760 € of its 14 000 €.
Its disclosure rule shares a project's burn at the five people and 50 %
of every total, the two largest at most 80 %. Whoever's powers read every
entry in it reads it exact, as its mandates stand; a project member role,
which would read it exact to the project's own members, is not yet built.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `project_timesheet.months`, `project_timesheet.rates` and `project_timesheet.costs` to the analytics shell: each project's time by month in minutes, summed over every member, with what its billable time spent at the billing rate and what all of it cost at the cost rate, in exact cents, which a report rounds once over the months it sums; and both rates by the day they apply from. An entry is its member's, so no row is one member's time. `project_timesheet.burn` is each project's time over its life, its hours and billable hours, what its billable time spent and what all of it cost, each summed by minutes before it is divided into hours and rounded by the org's rounding mode, which a project's page reads through the port; every project has a row, one no one logged time on a row of no figure, which is no one's and reads, so a project its page finds no row of is withheld. `project_timesheet.forecasts` is each project's burn on the scope's day: what its billable time spent and all its time cost, the share of its budget spent, read only for a project budgeted in the
base, how far through its span it is and its spend at completion, with the day. `project_timesheet.rates` and `project_timesheet.costs` are scoped by `circle`, the circle that owns each rate; `project_timesheet.months` is shared by `project` and `month`, and `project_timesheet.forecasts` and `project_timesheet.burn` by `project`. `project_timesheet.months`, `project_timesheet.forecasts` and `project_timesheet.burn` are counted: `project_timesheet.months_contributions`, `project_timesheet.forecasts_contributions` and `project_timesheet.burn_contributions` hold each person's part of each measure the view sums on each project, minutes, billable minutes, spend and cost by month, spend and cost over its life, and hours, billable hours, spend and cost over its life, read by timesheet's powers and only by the port, each under a default floor of 5 contributors, the largest at most 50 % and the two largest at most 80 %, and drawing on `timesheet.months_contributions`, which withholds a cell from a reader where open books does not share it, at the stricter of its values and timesheet's; a forecast's burn and spend at completion, computed from its spend, are withheld with its row ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
