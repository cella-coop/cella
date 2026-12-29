+++
title = "employment-project-timesheet"
updated = 2026-12-24
+++

A worker's week of time on projects, and the time they import, by their
employment. Booking time to a project is `project-timesheet`'s, its write
the timesheet feat's log, which needs `log-time`, every employee's
right, member or not; this graft builds the week a worker enters it in,
over the days they are employed. It joins the three feats and builds on
both. Declared by `timesheet`.

Its week and its import read the feats it joins only through their published queries, never
their tables ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
employment's `employment.contracts`, whether the worker is employed and who works for the coop,
project's `project.portfolio`, the projects a week offers, and
timesheet's `timesheet.logged`, what is logged, each reading as its
reader; and project-timesheet's `project_timesheet.booking`, a graft of
lower order, for the project each entry is booked to.

## Commands

None of its own: each cell of the week is `project-timesheet`'s `logEntry`
for a project, or the timesheet feat's `log` for the coop's own time,
both under `timesheet:entry:log`, and judged by its guards:
`timesheet.logs`, `employment_timesheet.whose` and
`membership_timesheet.whose`, and the booking's trigger,
`project_timesheet.resolves`, a project that exists and is not archived.

## Calls

The graft declares no command. Its week is the grid's post, each cell
typed into a call of one: project-timesheet's plural `logEntry` for a
project's cell, the timesheet feat's for the coop's own time, each
answering its write's outcome (`single`), so the first refusal stops the
rest and the cells before it stand, as the form says. Its reads of the
acting worker's weeks take the worker as their scope. It is held by
`tools/calls.mjs` ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

The week's form declares its fields beside its reader, in
`server/api/index.ts`, and the week's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): its `row`s,
each a project or `_` for the coop's own time, and its `day`s, each a
list of texts and required; each cell's hours, a family,
`cell.<row>.<day>`; and each row's circle, a family, `circle.<row>`.
So `cella employment-project-timesheet week --help` lists them, and a
flag or a field none declares is refused before anything is signed.

## Shell

Replaces the timesheets' New form with the acting worker's week
(`weeks`): a grid (`Grid` in the UI core) with a row for each of their
projects not archived, of a circle they sit in that week, booked to in
the four weeks before or logged to in that week, those booked to first,
and the coop's own time last, the dialog widening to show the whole
week; a column for each day from Monday, open once it has come
while they are employed. Each row names the circle its time is worked
for (`circle.<project>`, `circle._` for the coop's own time),
chosen among the circles the worker sits in that week (`sitting` in
core's circles): a project's row offers the project's circle first
where they sit in it, and the coop's own time the root's, so Thomas's
row for the Halles shop, Web's, logs in his month of Web's, and a
worker who sits in no circle names none, which logs in the root's.
Each cell shows what is logged and takes the hours to add. Logging the
week (`week`) makes one write for each cell typed into, in the grid's
order, naming its row's circle: `project-timesheet`'s `logEntry` for a
project, billable, and the timesheet feat's log for the coop's own
time, not billable; the first refusal stops the rest and is shown with
the writes before it, which stand. Their cells come back as `spent`, and
the form empties them, so logging the week again adds only what was
refused and never a cell twice. Entries are permanent, so a cell only
adds. This week or the one before; a note or an entry's kind other than
the row's is not offered there. Each cell's write is a create, an entry the
server makes, so the week shows what it logged once its writes settle
and the extension declares no `intends` ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Import

Time from Toggl Track's detailed report and Harvest's detailed time
report: the importers `toggl` and `harvest`, each stretch booked to the
project the coop holds under its title, or logged as the coop's own
time, as its worker's. A worker is matched by the address Toggl gives,
or by name, which Harvest gives instead; a stretch of anyone but the
importing member is refused, so each worker imports their own export,
and a line whose hours Harvest writes past two decimals is refused,
never rounded, as core's `minutes` reads them
([import](../../feats/import/index.md)).

## Code

Employment-project-timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a worker's week, its cells and its hours; `./models` |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its reads of a worker's week and of the weeks |
| `server/api/` | api | its slice, its week entered as the timesheet feat's and project-timesheet's writes, and its importers, `toggl` and `harvest`; `./api` |
| `client/hooks/` | hooks | `WeekState` and `useWeek`, the grid's state |
| `client/components/` | components | `Week`, the grid |
| `client/api/views/` | app | the week the shell mounts; `./app` |

Its writes are the timesheet feat's and project-timesheet's, called by
name, so it holds no port and no handler. Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

InÃ¨s, employed, no member and seated in Web, books her hours to a Web
project from the grid by her right, as every worker does.
