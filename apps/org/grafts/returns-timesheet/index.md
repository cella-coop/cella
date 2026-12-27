+++
title = "returns-timesheet"
updated = 2026-12-19
+++

How a surplus's work share divides among the workers by time worked,
from their approved months (Code du travail, art. L3324-5;
BOI-BIC-PTP-10-30, § 280). Declared by `returns`.

## Schema

`returns_timesheet` (`server/drivers/pg/`):

- `basis(year)`: the minutes each worker worked in a year, from the
  entries of their approved months only: a month is a circle's, so time
  worked for two circles counts each circle's once its month there is
  approved, and the two sum.
- `division(distribution)`: the portion of the work share the year's
  terms give time worked (`returns.portion`), split by each worker's
  minutes with `cella.allocate`, so the parts add up to it to the cent;
  minutes are no money, so a part names no `paid_in`.
- its division, registered by its migration for the basis `hours`
  through the returns feat's `returns.register_division`, which the
  feat's approve asks and whose answer it inserts into `returns.part`
  itself; the graft writes no part and puts no trigger on
  `returns.distribution`.
- `time_share`, a view: each worker's share by time worked of each
  distribution, as the division gives it, reading as its reader what
  `time_shares` releases.

## Guards

- `returns_timesheet.divides`, on `returns:distribution:approve`: the
  parts by time worked are exactly the division by the minutes approved
  that year.

Its condition is no rule ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): it
reads several records, the parts by hours against the division by the
minutes approved. So `shared/models/rules.ts` declares none, the driver,
`server/drivers/pg/rules.ts`, lists the guard `sqlOnly`, with why, and
`_tests/conformance.test.ts` (`cella test conformance
returns-timesheet`) holds that every guard the graft registers is
listed, and that, declaring no rule, it says no words a rule's could
drift from. Its refusal still says its reason and its fix: `<id>'s
parts by time worked are not its portion divided by the minutes
approved in <year>. Divide it again from the year's approved minutes.`

## Tests

`_tests/division.test.ts` (`cella test slice returns-timesheet`):
the portion divides by the minutes of approved months in the year alone;
approving makes the parts, which both guards take; parts no longer what
the approved time gives are refused; a member's month in a second circle
counts once it is approved.

## Reads

`division` runs as its owner over everyone's approved time, so each share it gives is the one the approval makes, whoever reads it, and keeps of them only the parts its reader reads, by the personal row's test, so called alone it shows no more than `time_share`, and is declared `audience: shared` ([reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)); `time_share` shows each worker's to the worker and to whoever reads the distribution, Lanterne's holders of `distribute-surplus` (`server/drivers/pg/002-reads.sql`). A share before an approval is a release by right ([one release path](../../../../_corpus/doc/26-12-18-one-release-path.md)): `time_shares`, a `SECURITY DEFINER` function declared `audience: shared`, reads as its owner, since a worker reads their share whoever reads the distribution, and filters its rows by its own test, the distribution's readers, the worker, a graft's reach and a write, as [reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)'s second way says and `cella check feats` holds it to; `time_share` is a view of it that reads as its reader. It is no total and carries no floor.

returns-timesheet reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): timesheet's `timesheet.logged` and `timesheet.periods` and returns' `returns.drafted` and `returns.allotted`. Its guard reads them as `cella_guards`, whom the feats' row-level policies let read the whole, so it needs no feat's guard query; `division` and `time_shares` read them as their owner, everyone's approved time and every distribution, since Postgres reads a reader's query nested in an owner's view as the view's reader, but in a definer function as its owner.

## Calls

The graft declares no command: its parts are made by its trigger in the
write that approves. Its read of how a distribution would divide,
`parts`, takes the distributions it reads and answers each one's parts,
in their order, in one query for the call. It is held by
`tools/calls.mjs` ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Shell

Adds to a distribution's parts panel, on its overview, until it is
approved, how its portion by time worked would divide, member by member,
each as its reader may read it, and to its By basis tab the same against
its portion.

## Code

Returns-timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its rules, none |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its read of how a distribution's work share divides by time, and its guard listed `sqlOnly` |
| `server/api/` | api | its slice on distributions; `./api` |
| `client/components/` | components | `Time`, the parts by time |
| `client/api/views/` | app | what it adds to a distribution's page; `./app` |

Its parts are made by its trigger, so it holds no port and no handler.
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

The statutes' terms divide by pay alone, and timesheets began in
September 2026, so no Lanterne surplus divides by time yet.
