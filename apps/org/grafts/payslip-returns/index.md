+++
title = "payslip-returns"
updated = 2026-12-19
+++

How a surplus's work share divides among the workers by pay and in equal
parts, the two bases the payslip feat knows (Code du travail, art.
L3324-5, allows pay, time worked, equal parts or a mix; loi n° 78-763,
art. 33, 3°, gives the share to every employee). Declared by `returns`.

## Schema

`payslip_returns` (`server/drivers/pg/`):

- `basis(year)`: what each worker was paid in a year, gross, from the
  salary in force on the first of each month, so a worker who left
  counts the months before they left and none after, that year or any
  later. Presence at the year's end is no condition: the law gives the
  work share to every employee, and a condition the statutes add is
  `returns`'s, not built. None where the year's salaries name several
  currencies, `currencies(year)`: pay compares in one currency, never
  across unlike ones, until foreign exchange is built.
- `division(distribution)`: the portions of the work share the year's
  terms give pay and equal parts (`returns.portion`), each split by
  `cella.allocate` so the parts add up to the portion to the cent. The
  part by pay goes among those paid more than nothing that year, by what
  each was paid. The equal part goes one each to every worker with a
  salary in force on some day of the year, whatever it pays and whether
  or not it was in force on a month's first day, so one hired on 15
  December, or paid from 2 to 30 March, has an equal part and none by
  pay. No salary is 0 €: an amount is positive. A part by pay names the
  currency it was paid in, `paid_in`, the one of the year's salaries,
  which need not be the distribution's: pay is compared within it, and
  the part is in the distribution's currency.
- its division, registered by its migration for the bases `salary` and
  `equal` through the returns feat's `returns.register_division`,
  which the feat's approve asks and whose answer it inserts into
  `returns.part` itself; the graft writes no part and puts no trigger
  on `returns.distribution`.
- `work_share`: each worker's part by pay as it divides now, which the
  distribution's parts panel shows until it is approved, what each was
  paid in `paid_in` and their part in `currency`, the distribution's: a
  view reading as its reader what `work_shares` releases.

## Guards

- `payslip_returns.divides`, on `returns:distribution:approve`: the
  parts by pay and in equal parts are exactly the division among those
  with a salary that year, and a portion by pay is refused where the year's
  salaries are in several currencies, naming them.

Its guard reads the year's salaries and the distribution's parts against
its work share divided, several records, so it is `sqlOnly`, as
payslip-returns' driver, `server/drivers/pg/rules.ts`, lists it ([guards
from rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)),
and no rule in `shared/models/rules.ts` judges its command;
`_tests/conformance.test.ts` (`cella test conformance
payslip-returns`) holds that it lists every guard the graft registers,
and that, declaring no rule, it says no words a rule's could drift
from. Each refusal still says its reason and its fix: salaries in
several currencies, `… foreign exchange is not yet supported. Pay every
salary of <year> in one currency.`, and parts not what the year's pay
gives, `<id>'s parts by pay and in equal parts are not its work share
divided among those with a salary in <year>. Divide it again from the
year's salaries.`

## Tests

`_tests/division.test.ts` (`cella test slice payslip-returns`): a
mix of pay and equal parts divides among those paid in the year, half a
year's pay counting half; a worker who left on 30 November counts eleven
months, and one who left the year before none, by pay or in equal parts;
a worker paid from 2 to 30 March and one hired on 15 December each have
an equal part and none by pay; approving makes the parts, which both
guards take; parts no longer what the year's pay gives are refused;
salaries in EUR and ISK in one year divide nothing by pay, and the
approval is refused, naming both and that foreign exchange is not yet
supported.

## Reads

`work_share` shows each worker's share to the worker and to whoever reads the distribution, Lanterne's holders of `distribute-surplus`; `division` runs as its owner over every salary, so each share it shows is the one the approval makes, whoever reads it, and keeps of them only the parts its reader reads, by the personal row's test, so called alone it shows no more than `work_share`; it is declared `audience: shared` (`server/drivers/pg/002-reads.sql`, [reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)). A share before an approval is a release by right ([one release path](../../../../_corpus/doc/26-12-18-one-release-path.md)): `work_shares`, a `SECURITY DEFINER` function declared `audience: shared`, reads as its owner, since a worker reads their share whoever reads the distribution, and filters its rows by its own test, the distribution's readers, the worker, a graft's reach and a write, as [reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)'s second way says and `cella check feats` holds it to; `work_share` is a view of it that reads as its reader. It is no total and carries no floor: no one reads another's share but by the right to read the distribution.

payslip-returns reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): payslip's `payslip.salaries` and returns' `returns.drafted` and `returns.allotted`. Its guard reads them as `cella_guards`, whom the feats' row-level policies let read the whole, so it needs no feat's guard query; `division` and `work_shares` read them as their owner, every salary of the year and every distribution, since Postgres reads a reader's query nested in an owner's view as the view's reader, but in a definer function as its owner.

## Calls

The graft declares no command: its parts are made by its trigger in the
write that approves. Its read of how a distribution would divide,
`parts`, takes the distributions it reads and answers each one's parts,
in their order, in one query for the call. It is held by
`tools/calls.mjs` ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Shell

Adds to a distribution's parts panel, on its overview, until it is
approved, how its portion by pay and its equal parts would divide,
member by member, and to its By basis tab the same against each portion.

## Code

Payslip-returns is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its rules, none; `./models` |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its read of how a distribution's work share divides by pay, and its guard listed `sqlOnly` |
| `server/api/` | api | its slice on distributions; `./api` |
| `client/components/` | components | `Work`, the parts by pay |
| `client/api/views/` | app | what it adds to a distribution's page; `./app` |

Its parts are made by its trigger, so it holds no port and no handler.
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

The 2025 work share, 27 630 €, divides among the ten members by their
2025 salaries, as the statutes' terms say.
