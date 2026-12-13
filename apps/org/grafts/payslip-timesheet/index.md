+++
title = "payslip-timesheet"
updated = 2026-12-14
+++

A pay run from approved time: each payslip holds the minutes of its
member's approved months, one for each circle they worked for that
month, and a run waits until every salaried member's month is approved
in every circle. Declared by `payslip`.

## Schema

`payslip_timesheet` (`server/drivers/pg/`): `minutes(member, month)`, the minutes a
member logged in a month, summed across circles.

## Guards

- `payslip_timesheet.timed`, on `payslip:run:generate`: every payslip's
  member had their month approved in every circle they worked for, and
  the payslip holds the minutes of all of them. A month still open or
  only submitted in any one circle holds the run back, naming it and its
  circle.

The approval a run waits for is ordered and fixes the month's entries, so
the time a run reads never changes after.

Its guard reads every payslip of the month against its member's months
and their minutes, several records, so it is `sqlOnly`, as
payslip-timesheet's driver, `server/drivers/pg/rules.ts`, lists it
([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), and
no rule in `shared/models/rules.ts` judges its command;
`_tests/conformance.test.ts` (`cella test conformance
payslip-timesheet`) holds that it lists every guard the graft
registers.

## Folds

A run's preparation folds by `payslip_timesheet.fold_generate`
(`server/drivers/pg/002-folds.sql`, [folds](../../../../_corpus/doc/architecture.md#folds)), once the
payslip feat's fold has prepared it: the minutes each payslip was
worked, as the commitments its entry keeps, since a folded scope's time
entries hold none of the minutes they commit to.

## Handlers

`generate` wraps the payslip feat's `generating`: the payslips, then each
one's minutes, which it reads from the member's months and the payslip
feat's `timing` sets, in one write.

## Tests

`_tests/timed.test.ts` (`cella test slice payslip-timesheet`): a run
waits for every month, open or submitted, a member's month in a second
circle among them, and takes each payslip's minutes, summed over both
circles, once all are approved.

## Shell

Replaces the payslip feat's generate with this one.

## Code

Payslip-timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its rules, none; `./models` |
| `server/ports/` | interfaces | `Hours`, what its handler needs of storage |
| `server/handlers/` | handlers | `generate`, handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Hours` port over each payslip's approved minutes, and its guard listed `sqlOnly` |
| `server/api/` | api | its slice on payslips, its write bound to the pg driver; `./api` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.
