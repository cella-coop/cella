+++
title = "employment-payslip"
updated = 2026-12-27
+++

Whose pay is: a worker's, member or not. The payslip feat holds the
address on each salary and payslip; this graft checks it against the
workers and names them. Declared by `payslip`. A worker's pay shows on
their person's page once, by their employment, whether or not they are
a member.

## Schema

`employment_payslip` (`server/drivers/pg/`): `employment_payslip.whose`, a guard on
`payslip:run:generate`: every payslip of the run is a worker's employed
on some day of its month, so a worker is paid for the month they leave
and none after. No op writes a salary; a run turns each into a payslip,
so a salary of no worker's is refused there. The last salary of a worker
whose contract names its last day ends no later than that day, and one
with no end or a later one is refused there too, so a worker who leaves
has no salary in force after they leave.
`employment_payslip.slip`, each payslip with its worker's name and job.

`whose` reads each worker through employment's published query, and
the workers are the members the run's payslips name, each payslip's
`member` in its `figures`, so the graft declares
`payslip:run:generate`'s `figures` a member
(`circle_person.register_unbound`): a worker is a person's standing, as
a member is, and a person is no end ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
Core's guard on the power judges `prepare-payroll` over the run's own
circle, and `approve-time` over each circle whose months it reads,
which payslip-timesheet registers, and over no worker's employment, so
a run binds no record of employment's.

Its guard reads every payslip of the run and every worker's last
salary, several records, and is no `SELECT CASE`, so its conditions are
no rule's: its driver, `server/drivers/pg/rules.ts`, lists it `sqlOnly`
with why, and its rules, `shared/models/rules.ts`, are none ([guards
from rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)).
`_tests/conformance.test.ts` (`cella test conformance
employment-payslip`) holds every guard it registers listed, and calls
core db's `unsaid`, which a guard `sqlOnly` whole passes, its words
its own ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Tests

`_tests/whose.test.ts` (`cella test slice employment-payslip`): a run
holding a payslip of no worker's refused; Inès's payslip though she is
no member; Paul's for the month he left and none after, his salary
ending on his last day; a salary running past its worker's last day, or
with no end where the contract names one, refused; the guard is on the
run and no trigger on the payslip feat's tables; a run binds nothing of
employment's, its `figures` declared a member and no end, judged over
its own circle alone; each salary on the
people list in its own currency, an ISK one beside a EUR one.

## Reads

`slip` reads as its reader, each worker's payslips as their pay does (`server/drivers/pg/002-reads.sql`).

employment-payslip reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): employment's `employment.staff` and payslip's `payslip.slips`, `payslip.salaries` and `payslip.schedule`, each reading as its reader, so a worker's payslip shows only to whoever reads both the worker and the payslip. Its guard reads them as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Calls

The graft declares no command. Its read of a worker's pay, `pay`, takes
the workers it reads and answers each one's latest salary and payslips,
in their order, in two queries for the call however many workers it is
handed. It is held by `tools/calls.mjs` ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Shell

Adds each payslip's worker by name, and to the people collection each
one's salary in force in its own currency, `salary_currency`, never the
base, so two workers paid in two currencies read as two units; to a
person's page, their gross salary among its
figures, a `Stat` of the overview, and, in their
Work tab, their payslips.

## Code

Employment-payslip is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a worker's pay, and its rules, none |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its reads of whose each payslip is, each worker's salary and a worker's pay, and its guard listed `sqlOnly` |
| `server/api/` | api | its slice on payslips and core's people; `./api` |
| `client/components/` | components | `Payslips`, a worker's pay on their page |
| `client/api/views/` | app | what it adds to the payslips collection and a person's page; `./app` |

It writes nothing, so it holds no port and no handler. Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

Inès's 2 200 € is October's run's, with the ten members'.
