+++
title = "employment-timesheet"
updated = 2027-01-01
+++

Whose time is, by one's employment. A worker logs, corrects and submits
their own time, member or not, through the timesheet feat's own writes,
which need `log-time`, a mandate the org grants (Lanterne: the members of
the working circles, each hire's worker among them); this graft says that an
entry falls within its worker's employment. Declared by `timesheet`.

It holds a rule that needs both feats, which is why it is a graft. What
it once showed, each worker's months on their page, is timesheet's,
served on core's people and drawn in employment's Work tab by the
`timesheet-employment` plugin
([plugin](../../plugins/timesheet-employment/index.md)), so the graft
draws nothing and serves no read.

## Schema

`employment_timesheet` (`server/drivers/pg/`):

- `employment_timesheet.whose`, a guard on `timesheet:entry:log`: a
  worker's entry falls on a day of their employment, never before their
  hire nor after they leave. An entry of no worker's, a member who is not
  employed, is membership-timesheet's to judge.

`whose` reads the worker through employment's published query, and the
worker is the member the log names, so the graft declares
`timesheet:entry:log`'s `member` a member
(`circle_person.register_unbound`): a worker is a person's standing, as a
member is, and a person is no end ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
Core's guard on the power judges `log-time` over the entry's circle
alone, never over the assembly, where every worker's employment is, so a
worker logs their own time by the grant to their working circle's members
and binds no record of employment's.

The graft has no action of its own, no table and no view: logging,
correcting, submitting and approving are the timesheet feat's.

The guard's condition is employment-timesheet's rule, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
day falls between the worker's start and their last day, if any, read
from the worker's one row; where no worker is named there is no start,
the rule is unknown and refuses nothing. The driver,
`server/drivers/pg/rules.ts`, lists the guard with the columns its rule
reads, and `_tests/conformance.test.ts` (`cella test conformance
employment-timesheet`) holds its `WHEN` equal to the rule compiled and
its `THEN` to its words, and refusing and allowing as `decide` does,
in the same words, over generated states. The guard says its rule's
words, its reason and its fix with the day the payload names, so a
refusal reads the same in the preview and from the notary: `the worker
is not employed on 2025-12-01. Log a day of your employment.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Tests

`_tests/works.test.ts` (`cella test slice employment-timesheet`): a
worker's entries within their employment, one of no worker's left to the
members, and the guard on the feat's log. A log of a worker's time binds
nothing past its entry: its `member` declared, it is judged over the
entry's circle alone. Whose the actor is, the
`people` scenario; a correction from an entry's page, `participation`.

## Reads

employment-timesheet reads employment only through its published query, `employment.staff`, never its table ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), and only in its guard, as `cella_guards`, whom employment's row-level policies let read the whole, so it needs no guard query. It shows nothing of its own.

## Calls

The graft declares no command and exports no `./api`: its rules and
guards are its SQL alone, so it has no call to take a list. It is held
by `tools/calls.mjs` as it stands, so a call it gains is held plural
from its first ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Code

Employment-timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its rules; `./models` |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its rules compiled to its guard's SQL |

It holds no slice, port or handler. Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

Inès logs seven hours a working day with the web circle, where she sits,
on no project yet, every day of it within her employment; Paul, who left
on 30 November 2025, logs none after.
