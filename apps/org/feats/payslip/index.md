+++
title = "Payslip"
updated = 2026-12-24
+++

Pay: each worker's salary, member or not, and a pay run each month, one
payslip per salaried worker, prepared from the salaries and the
workers' approved time, approved, and paid from the bank. It is the
document layer, not a payroll engine: contributions are flat rates until
a payroll integration computes them line by line.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| terms | `employee`, `employer`, `ratio` | the contributions' rates on gross pay, in percent, and the widest ratio between the highest and the lowest salary |
| salary | `member`, `from`, `until?`, `currency`, `gross` | a monthly gross salary from a day on, until its last day where it has one; in force on each day between, both included; `currency` the salary's, the coop's base unless it says otherwise |
| run | `month`, `generated`, `approved?`, `approver?`, `paid?` | one per month; its payslips in one currency, `payslip.currency`, which refuses a month whose salaries name several, in the write and again in its guard, `payslip.generates`, which also compares each payslip's currency with its salary's, since a run sums its pay and foreign exchange is not yet supported |
| payslip | `month`, `member`, `minutes?`, `currency`, `gross`, `employee`, `employer`, `net` | `currency` its salary's, which the run's entry carries for each payslip and for the run's gross, and its amounts in that currency's minor units; net is gross less the employee's contributions; minutes are the worker's approved month's |

A salary and a payslip name their worker by address, as text, in a
column still called `member`; that it is a worker's, employed in the
payslip's month, is the `employment-payslip` graft's.

## Lifecycle

A run is prepared, approved, then paid, each once; its payslips never
change once it is approved.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/payslip/generate` | ordered | all or nothing | fixes a month's payslips from the salaries and the approved time; a month has one run |
| `POST /api/payslip/approve` | ordered | all or nothing | makes the run final and posts it, once |
| `POST /api/payslip/pay` | ordered | all or nothing | money leaves the bank for the run's pay and charges; a run is paid once |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a generation, an approval or a payment of
several runs applies all or none, since payroll is the coop's pay to
its members, and a body's save is all or nothing, one body at a time.
A call of several is one entry, signed once; a call of one is the entry
it always was. Its api names each command by its verb and its entity,
the run: `generateRun`, `approveRun` and `payRun`, and the body's
`saveBody`; each maps its items to its spec and runs them as one call
(core db's `call`), item by item, each in its own savepoint, so a
second generation of one month in a call is refused as a generation of
a month with a run is.

Preparing needs the approved time, which is the `payslip-timesheet`
graft's, and approving and paying post, which is `payslip-transaction`'s:
their writes serve these actions over this feat's `generating`, `approving`
and `paying` specs; `payslip-timesheet` sets each payslip's minutes
through this feat's `timing`, inside the write that generates the run.
Who a run waits on, the holders of `approve-payroll`
and then of `pay-payroll`, is `membership-payslip`'s, in their inbox.

The handlers reach the database only through one port, `Payslips`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the write's transaction: to read a month's one currency and
what its salaried members are due, load its run, append what evolve
leaves of it, read its totals, time its payslips, and lock and save a
payslip's body. Its
pg driver, `server/drivers/pg/payslips.ts`, holds their SQL; the api
binds each handler to it (`server/api/writes.ts`), so
`generating`, `timing`, `approving` and `paying`, as the
`payslip-timesheet` and `payslip-transaction` grafts call them, and
every write a test calls take no port.

Each item writes by load, decide, evolve and append
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), as
expense's do, inside the notary's transaction `write` opens:

- **Load** reads the month's run as evolve holds it, its payslips left
  out, which an approval and a payment leave as they are, with its
  circle, who writes and the write's verdict date. An approval or a
  payment of a month with no run is refused here, in its guard's words:
  `no run for <month>. Prepare the month's run first.` A generation has
  no run to load: it is refused where the month has one, in its
  trigger's words, `the <month> run was prepared on <day>`, and
  otherwise reads the month's one currency, `payslip.currency`, refusing
  a month whose salaries name several, and what each salaried member is
  due, `payslip.due`, refusing a month with none in its guard's words,
  `<month> has no salaried member. Prepare a month whose members hold a
  salary.`
- **Decide** reads the command as the event its entry will be (`event`),
  on the verdict date and by the actor, each figure a commitment the
  notary makes as it settles, evolves the run by it, and judges what
  evolve leaves by payslip's rules (`decide`), so a write its rules
  refuse is refused before anything is written, in the rule's words, its
  reason and its fix with the month it read, kept apart for the call's
  result. An
  approval of a run approved already is refused before evolve's step, in
  its trigger's words, `the <month> run was approved on <day>`, as are a
  payment of one paid already, `the <month> run was paid on <day>`, and
  of one not approved, `the <month> run is not approved`.
- **Evolve** gives the next run, a generation's from none, by payslip's
  own evolve (`shared/models/evolve.ts`).
- **Append** writes it: a generation's run inserted on the day evolve
  gave it with a payslip for each member it names, each the figures the
  load read them due, the figures the payload commits to; an approval or
  a payment updates the run only where it is still approved and paid as
  it was loaded, its version, setting only the days evolve changed, so an
  append over a run another write approved or paid since changes no row
  and is refused, `<month>'s run moved on since it was read`. It returns
  the run's circle, which the payload names for the guards.

The guards and the triggers still judge each write as the notary
settles it, the authority. A body's save stays the body's, as
expense's does.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `payslip:run:approve`, `payslip:run:generate` and `payslip:run:pay`.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| generate | `prepare-payroll`, no limit | Julien, as finance |
| approve | `approve-payroll`, no limit | Camille, as manager |
| pay | `pay-payroll`, no limit | Julien, as finance |

Wages are owed whatever their size, so no power has a limit.

## Invariants

- a run's payslips are exactly what its salaried workers are due:
  `payslip.due(month)`, the salary in force on the month's first day and
  the contributions at the terms' rates, to the cent by the coop's
  rounding mode (`cella.round`), so a salary that ended before the month
  is due nothing in it;
- a run is approved, then paid, each once, and its payslips are fixed
  from its approval;
- the highest gross salary of a run is at most the terms' ratio times the
  lowest: Lanterne's internal rules cap it at 1.6.

## Schema

`payslip` (`server/drivers/pg/`): `terms`, `salary`, `run`, `payslip`; `due(month)`;
`spread(month)`, whether a run's pay is wider than the ratio; `stays`,
`once` and `approved_once`, which refuses approving a run again, even on
the day and by the approver of the first, triggers raising SQLSTATE
`09000`. The app role may select,
insert runs and payslips, and set a run's approval and payment and a
payslip's minutes; the guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another. Each write
of a run names in its payload the run's circle, as its row holds it, read
inside the write's transaction, which the guards read. An approval or a
payment of a run not there is refused before its payload is built, in
its guard's words: `no run for <month>. Prepare the month's run first.`

`payslip:run:approve` and `payslip:run:pay` judge their power over the
run's own circle, read by `payslip.owning_run(jsonb)`, never over a
circle their payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Personal data

A member's salary and each payslip's figures and minutes are personal
data of class `payroll`, registered by the member's address
(`003-personal.sql`): the law keeps them five years (Code du travail, art. L3243-4). Erasing a
member who has left restricts them; once their clock runs out `cella
vault sweep` redacts them to NULL, so the figures are nullable, and
`payslip.stays` lets an approved run's payslips take that one change
(`cella.redacting()`). A run's payload holds its totals; the write that
generates it holds each payslip's figures too, by commitment, and
payslip-timesheet's each payslip's minutes, so the log keeps a salted
digest of every member's pay, never the figures.

## Body

A payslip keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `payslip:body:save` (`server/drivers/pg/006-body.sql`), keyed by its generated `id`, `<month>~<member>`. A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`payslip.legible`), and `based` refuses one that did not merge the body it replaces.

`payslip.stays` leaves the body free: an update that changes no other column, keys included, passes once the record is fixed and when repeated, and one that changes another column beside it is refused as that column alone is.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, and is refused with another column beside it, and by one who does not read the record.

## Guards

- `payslip.generates`, on `payslip:run:generate`: the run was prepared by
  this write with exactly what its members are due.
- `payslip.approves`, on `payslip:run:approve`: approved by this write, as
  the actor, and within the ratio.
- `payslip.pays`, on `payslip:run:pay`: paid by this write.

Each guard's conditions are payslip's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
run is there, and the write prepared, approved, by its actor, or paid
it on the verdict date. Those over several records are `sqlOnly`: that
the month has salaried members, that its payslips are in one currency
and are what its members are due, and that its spread keeps within the
coop's ratio, `approves`' last `WHEN`, by `spread(month)`. Each guard
says its rule's words, its reason and its fix with the values it read,
the month the payload names, the currencies of its payslips, and its
highest and lowest gross with the coop's ratio, and never a member, so
a refusal reads the same in the preview and from the notary. The
driver, `server/drivers/pg/rules.ts`, lists each guard payslip
registers, its three with the columns their rules read and its body's
three `sqlOnly`, and `_tests/conformance.test.ts` (`cella test
conformance payslip`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

Each action folds by `server/drivers/pg/005-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
a run prepared on its entry's day with a payslip for each member its
figures name, every figure as its commitment, since `payslip.due`
reads salaries the log keeps no value of; an approval by the entry's
actor and a payment, on their entries' days. payslip-timesheet folds a
payslip's minutes, payslip-transaction the entries a run posts.

Its evolve (`shared/models/evolve.ts`) makes a run from its
generation, prepared on the entry's day with a payslip for each member
its figures name, in the currency they name, the coop's base where they
name none, every figure as the commitment the log keeps; an approval
sets the run approved on the entry's day by its actor, and a payment
paid on its day; an erasure of a member's `payroll` data takes the
commitments of every payslip of theirs. A run has no lifecycle of its
own to step: evolve sets its days as its folds do, and refuses what its
triggers refuse, a second run of a month, an approval of a run approved
already and a payment of one not approved or paid already, and an
approval or a payment of a run no generation made. Its circle, the
assembly's where a generation makes it, which its entries name for the
guards alone, a payslip's body, which a body's save folds apart, and
its minutes, whose commitment payslip-timesheet's fold applies and its
evolve makes, it leaves out; so too the terms and the salaries, which no action of
the feat writes, the founding alone carrying them. It replays a log
from the runs and payslips its founding carried, each event upcast
from the version its entry was written at, as the notary stamped it
(`$v`), to the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario
folded holds it equal to `payslip.run` and `payslip.payslip`, row for
row, and to the figures' commitments the fold applied ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
The folds stay the replay's engine; the live write runs it, its
handlers evolving each run before they append it.

## Tests

`_tests/payslip.test.ts` (`cella test slice payslip`): what each
member is due from the salary in force, and nothing once it has ended;
a run prepared with exactly that;
approved and paid once, its payslips fixed from its approval; the ratio;
a run in its salaries' one currency, and one whose salaries are in EUR
and ISK refused, naming both and that foreign exchange is not yet
supported; the notary's guard on the run, `generates`, refusing
payslips in EUR and ISK written past the handler, and payslips in
another currency than their salaries'. Its handlers, each a write signed
by a holder of the payroll power it needs: a generation, an approval and
a payment write the run and payslips evolve leaves, which their entries
replay to, row for row; a second run of a month, a month with no
salaried member, an approval or payment of no run, a second approval, a
payment of a run not approved and a second payment are refused before
the append, and an append over a run another write approved since its
load is refused. A generation of two months, one with a run already,
applies neither and is no entry, the refused one named by its place
with its reason and every other with the call's.

`_tests/evolve.test.ts` (`cella test slice payslip`): a log
folded by payslip's folds and replayed by its evolve gives the same
runs and payslips, row for row, each figure's commitment as the fold
applies it, the founding's carried among them, and an erasure of a
member's pay takes their figures' commitments from both; evolve
refuses what the triggers refuse, a second run of a month, a second
approval and a payment of a run not approved, and an event on a run
not there. `_tests/against.test.ts`: the replay comparison
names a run or a payslip the replay misses, one it holds and the fold
does not, a changed column and a changed figure's commitment, and none
where the two agree.

`_tests/intended.test.ts` (`cella test slice payslip`): approving
a payslip's run dates the run its page shows approved on the day by its
approver, and paying an approved one dates it paid, its approval kept;
where it stands reads its days, its figures untouched and its currency
its own; an approval of a run approved and a payment of one not
approved or paid already, which evolve refuses, and a preparation and a
body's save are predicted by none. `payrun` (`cella test e2e payrun`):
in every browser, Approve shows the run approved at once on the coop's
day, before anything reaches the server, and settled the server's run
stands where the prediction was.

## Reads

Who reads pay is a row-level policy (`server/drivers/pg/004-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)): a member reads their own salaries and payslips and the runs they are paid in; whoever holds `prepare-payroll`, `approve-payroll` or `pay-payroll` reads those of the circles their mandate covers, the whole coop's at Lanterne; `read` opens none of it, since the feat's own policy replaces core's; no one signed in reads any. A write's transaction reads every row, as the guards do.

Its query by id, `payslip(db, ids)`, takes the ids it reads, each
`<month>~<member>`, and returns their payslips in the order asked, one
the reader cannot read or that is not there left out; `payslips(db)`
returns every one.

A run's form declares its one field beside its reader, `run`, in
`server/api/index.ts`: `ran`, its `month`, `YYYY-MM`, left out on a
payslip's page, whose run is its own, by which payslip-timesheet's
generate and payslip-transaction's approve and pay declare it; a body's
save declares core body's `saved`, in `server/api/body.ts`. A command's
flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)). So `cella
payslip generate --help` lists them, and a flag or a field none declares
is refused before anything is signed.

## Shell

The `payslips` collection in Payments, a list grouped by the pay run's
month, the latest first, each payslip titled by the person it pays, with
its gross, its net and its run; preparing a month's run; and a payslip's page with its
run's approval and payment, whose result the page shows at once, dated
the day the page read it, predicted by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's answer
reads the payslip again; refused, the payslip returns as read. It is
laid out as `panels` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)),
with no tab: it opens on its Pay, the payslip line by line, its net pay
and its cost ruled off, then what its extenders add and its Notes, its
body.

Its pages and components draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its run's tone is its own map, `tones` in `shared/models/payslip.ts`, never a
literal in a block's markup.

## Code

Payslip is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the payslip, the run and its states' tones, its actions, its body's save, its evolve and its rules; `./models` |
| `server/ports/` | interfaces | `Payslips`, what its handlers need of storage |
| `server/handlers/` | handlers | `generate`, `approve` and `pay`, the specs `generating`, `approving` and `paying`, `timing`, and the body's save, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Payslips` port over `payslip.*`, its reads of payslips and the next month, its body's reads, its rules compiled to its guards' SQL, and its folded runs and payslips compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its body's mount, its published queries and its analytical contract; `./api` |
| `client/components/` | components | `Prepare`, `Run` and `Slip` |
| `client/api/` | bindings | the handle of its `payslips` collection, in `collections.ts`, by which other slices extend or list it and its views mount it; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `payslips` collection and its page, which the shell mounts by spec; `./app` |

Its migrations kept their names and order as they moved from `core/sql/`,
and so their ids, `org:payslip/001-payslip.sql` and on.

## Lanterne

Ten members are salaried, from 2 400 € to 3 000 € gross a month, 26 000 €
in all; contributions are 22 % for the employee and 40 % for the
employer. July to September's runs were carried over, paid on the 28th,
September's with the members' approved hours. October's waits for the
workers' months to be approved, Inès's with the members': employed since
September 2025 and not yet a member, she was paid by the previous tool
apart from the runs it carried over, and from October her 2 200 € is a
run's, so October's run holds eleven payslips, 28 200 € gross.

## Queries

Its published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/007-queries.sql`, read as their reader reads them, under the tables' own row-level policies: `payslip.slips`, each payslip, its month, member, minutes and figures in its currency; `payslip.salaries`, each salary, its member, the days it is in force and its gross in its currency; `payslip.schedule`, each pay run by its month and the days it was generated, approved and paid; and `payslip.booked` and `payslip.runs`, each payslip's figures by its month and member and each run by its month and the days it was approved and paid, as the books post a run. A graft joining the payslip feat reads it only through them, never its tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), so a reader reads no figure of a payslip they cannot read: employment-payslip, payslip-returns, payslip-timesheet and payslip-transaction, their guards as `cella_guards`, who reads the whole, so payslip publishes no guard query; payslip-returns's division, which divides every salary of a year, reads them as its owner. They are declared among its calls, in `server/api/queries.ts`, and the web shell serves each as any query.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `payslip.months` to the analytics shell: each month's payroll summed over every payslip, and its run's days. A payslip is its member's, so no row is one member's pay. It is shared by `month` and `currency`, a run being in one currency, so each amount names it, `money: currency`, and the contributions carry it too. Each month is counted: `payslip.months_contributions` holds each person's part of each measure it sums, minutes, gross, employee's and employer's contributions and net, which only the port reads, to withhold a month from a reader where open books does not share it ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Its floor is the disclosure study's defaults, 5 contributors, 50 % and 80 %, and Lanterne's rule sets a month's payroll at 8 contributors, 50 % and 80 %. A payslip holds no sick leave and no garnishment, so none of its measures is marked special; a part that is either is marked `special:` on its contributions' column once the payslip holds it ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
