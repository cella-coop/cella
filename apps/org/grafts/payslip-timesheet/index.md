+++
title = "payslip-timesheet"
updated = 2026-12-20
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
registers, and that, declaring no rule, it says no words a rule's could
drift from. Each refusal still says its reason and its fix, naming no
member: `a member's <month> in <circle> is open, not approved: the run
waits for it. Approve the month's timesheets first.`, and `a member's
payslip for <month> does not hold the minutes of their approved months.
Prepare the run again from its timesheets.`

## Folds

A run's preparation folds by `payslip_timesheet.fold_generate`
(`server/drivers/pg/002-folds.sql`, [folds](../../../../_corpus/doc/architecture.md#folds)), once the
payslip feat's fold has prepared it: the minutes each payslip was
worked, as the commitments its entry keeps, since a folded scope's time
entries hold none of the minutes they commit to.

Its evolve, `shared/models/evolve.ts`, makes the same commitments from
its own domain event, `timed`, from the minutes the founding carried
with its payslips, each payslip timed by the entry that prepared its
run, and an erasure of a member's payroll data taking theirs, as it
takes payslip's figures. The run's entries carry the version of
`timed`, registered in `002-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test, commitment for commitment
([replay equality](../../../../_corpus/doc/architecture.md#replay-equality)).

## Handlers

`generate` loads, evolves and appends, as expense's grafts do
([handlers](../../../../_corpus/doc/architecture.md#handlers)), in
`server/handlers/generate.ts`. It wraps the payslip feat's
`generating`, which prepares the run by its own load, decide, evolve and
append; then loads the minutes each payslip's member worked that month,
with the verdict date, the run just prepared holding none yet; reads the
run as its domain event, `timed`, by the actor on the verdict date, and
evolves the minutes by it; and appends them by the payslip feat's
published write, `timing`, in the same write, its entry committing to
each one's minutes. Payslip-timesheet declares no rules: its guard,
SQL's alone, refuses the write as the notary settles it while any
member's month is not approved. Its append is ordered, made in
payslip's generation on the power to prepare payroll, so the minutes
settle in the order the runs do.

## Calls

Its write, `generateRun` (`./api`), named as the payslip feat's command
it replaces, takes a list of runs and answers `Called`, `{ applied,
refused, entry }`: each month's run prepared and timed, all or none, as
payslip's label for `payslip:run:generate` declares; a call of several
is one entry, signed once. The shell serves it as a plural action, so a
client may prepare several months in one call. It is held by
`tools/calls.mjs`, which holds its api for the command it serves in
payslip's place ([plural
calls](../../../../_corpus/doc/architecture.md#plural-calls)).

## Tests

`_tests/timed.test.ts` (`cella test slice payslip-timesheet`): a run
waits for every month, open or submitted, a member's month in a second
circle among them, and takes each payslip's minutes, summed over both
circles, once all are approved. `_tests/folds.test.ts`: a run's minutes
fold as their commitments. `_tests/evolve.test.ts`: a fixture log
folded by its fold and replayed by its evolve holds the same
commitments, an erasure taking a member's from both, from the minutes
the founding carried. `_tests/generate.test.ts`: a run is refused while
a month is open, and once approved is prepared with each payslip timed
by its member's minutes, its entry committing to them.
`_tests/conformance.test.ts` replays a fixture log holding `timed` and
`erased` at every version through its upcaster chain into its evolve.

## Reads

payslip-timesheet reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture.md#permission-propagation)): payslip's `payslip.slips` and timesheet's `timesheet.logged` and `timesheet.sheet`, each reading as its reader, so the minutes a run reads show only to whoever reads the payslip. Its guard reads them as `cella_guards`, whom the feats' row-level policies let read the whole, so it needs no feat's guard query.

Generating a run declares its field by payslip's own declaration, `ran`,
its `month`, and a command's flags, and its body in the description, are
those fields ([rest](../../../../_corpus/doc/architecture.md#rest)). So
`cella payslip generate --help` lists them, and a flag or a field none
declares is refused before anything is signed.

## Shell

Replaces the payslip feat's generate with this one.

## Code

Payslip-timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its rules, none, and its evolve; `./models` |
| `server/ports/` | interfaces | `Hours`, what its handler needs of storage |
| `server/handlers/` | handlers | `generate`, a call of its runs, handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Hours` port, each payslip's approved minutes loaded; its guard listed `sqlOnly`; and its replay equality, `against` |
| `server/api/` | api | its slice on payslips, its write, `generateRun`, bound to the pg driver, and `against`; `./api` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.
