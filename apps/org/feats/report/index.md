+++
title = "Report"
updated = 2027-01-02
+++

The org's reports: what the books and the work add up to, read through
the [analytics port](../../core/feats/analytics/index.md) and drawn with core/ui's
sheets, tables and charts. A report only describes: it reads the views the
slices publish in their analytical contracts, joined in the analytics
shell, on one snapshot stamped with the log's head, and no write waits on
it ([architecture](../../../../_corpus/doc/architecture/analytics-shell.md)).
It imports no feat: what it knows of the books, the projects and a year's
distribution is what their contracts share.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| report | `id`, `title`, `caption`, `kind`, `definition?`, `owner?`, `saved` | a saved report: one of the four the feat draws itself, or a member's own |
| threshold | `since`, `burn`, `margin` | from a day on, when a project is watched: its billable time has spent `burn` percent of its budget, or its margin keeps less than `margin` percent of what it invoiced |

A report's `kind` says how it is drawn:

- `income` and `balance`, the **financial statements**: the income
  statement over a span and the balance sheet at its end, each against
  the span before it, rubric by rubric in the PCG's presentation,
  its rubrics in English;
- `margins`, the **project margins**: each project's margin, its budget
  burn, its forecasts at completion and whether it is watched, on the
  scope's day;
- `federation`, the **federation figures**: a distributed year's split,
  what its entry posted, the capital it credited and the parts of its
  work share, which a SCOP reports to its federation;
- `custom`, a member's own: a port report, its `definition`, saved with
  how it is charted.

The four the feat draws itself are rows its migration makes in a
registry, `report.drawn`, owned by no one; a custom report is its
`owner`'s, saved on the verdict date, a row of `report.report`.

## The financial statements

The spans are the account feat's (`account.spans`): each month, quarter
and year the books hold, against the span of the same length before it.
A statement reads, through the port, the journal by account and day
(`account_transaction.movements`) joined to where each account is
presented (`account.placements`) and to its label (`account.chart`): a
line's figure is the sum of its accounts', signed by its rubric's side,
debit positive on the debit side and credit positive on the credit side;
a total's, its lines added and subtracted as `account.totals` expands it;
a heading's, none. The income statement sums the entries dated within
the span; the balance sheet, every entry up to its last day. A line
nothing posted to in either span is left out, and a line opens on its
accounts, each linking to its ledger.

A member's capital account is summed into its parent's code by the
movements, so a statement's line on capital shows `1013` whole and never
one member's account. Every figure equals the account-transaction graft's
`statement` to the cent, which draws the same sheet in SQL for the
returns feat's surplus.

## The project margins

Each project's margin on the scope's day, in cents, read through the port
from the project (`project.projects`), what it invoiced net of VAT and of
its voided invoices (`invoice_project.totals`), what its time spent and
cost and its burn and spend forecast at completion
(`project_timesheet.forecasts`), and its approved and reimbursed expenses
(`expense_project.totals`), a project with no invoice or no expense
meeting none:

- its margin, what it invoiced less what its time cost and its expenses,
  and that margin as a percent of what it invoiced;
- its margin at completion (`landing`): its budget, or what it invoiced
  when it has none, less its costs so far at the pace so far, divided
  exactly and rounded to the minor unit by the org's rounding mode, as
  SQL rounds it (`divided` in `@cella/org-db`);
- its watch, by the threshold in force on the day, in this order:
  `budget spent`, its burn has reached the threshold while it is under
  way, before its due day; `over budget`, its spend at completion is
  beyond its budget; `thin margin`, it invoiced something and its margin
  keeps less than the threshold of it; `on track` otherwise; and none
  once archived.

The threshold's percents are read in hundredths of a percent, 9000 for
90 %, by `decimal` in `@cella/org-db`, never through a float, and shown
by the kit's `percent` over their decimal text.

The watch is a reading, not a refusal: no write waits on it. A threshold
per project is not built.

## The federation figures

A distributed year, the latest unless the address names one (`year`), read
through the port: its surplus and split, each share's percent and amount
(`returns.distributions`, `returns.shares`); what its entry and the
credits that follow it posted, account by account, a member's capital account summed into its parent's
code (`account_membership_returns_transaction.posted`); the capital it
credited, how many members, how many shares and until when
(`account_membership_returns_transaction.credits`); its work share by
basis (`returns.parts`), pay shown in the currency it was paid in; the members active and the legal reserve as the books
stand (`membership.members`, `account_transaction.movements`). Each figure it shares with the return
on a distribution's page (`account_membership_returns_transaction.federation`)
is that figure, and what the entry posted to each reserve is that share.

A member's own statement is not a report: what a year's distribution
gave one member is theirs, which no contract shares, so it stays on the
returns feat's statements, read under its row-level policy.

## Custom reports

A custom report is a port report as JSON: the views it reads, how they
join, its fields, filters, measures and order
([a report](../../core/feats/analytics/index.md#a-report)), and, to chart it,
`chart`: the field its bars run over and the measure or field they
measure. Its page runs it and draws its rows as a table and its chart,
the kit's `Bars`;
what the port refuses it shows with every reason. It runs for whoever
opens it, never for whoever saved it: where it reads a scoped view, the
server hands the port that reader and their circles
([the reader](../../core/feats/analytics/index.md#the-reader)), so two members
running one report each read the rows their own mandates open. Saving
one checks it against the catalog; reading its rows is the run's
reader's alone.

Its table's columns come in the order `columns` names, every field it
shows and every measure, each once, in any order. Saving one without
`columns` names its fields, then its measures, in the order they were
written, and an order that leaves one out,
names another or names one twice is refused. The order is named because
the log holds a definition as `jsonb`, which keeps no key order: folded
again, a definition's measures come back in another order, and its
columns would follow them.

## Lifecycle

A built-in report is made by the migration and never changes. A custom
report is saved, and saved again under its id by its owner.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/report/save` | confluent, `save-report` | each item alone | a member's own report, by a mandate the org grants; the last save wins; each report saved stands alone |
| `report:body:save-body`, its notes | confluent, `discuss` | all or nothing | each save carries the whole merged snapshot, so the later receipt holds every edit before it |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a save of several reports applies each one
the port, its handler and its guard let stand, and a body's save is all
or nothing, one body at a time. A call of several is one entry, signed
once; a call of one is the entry it always was. The body's save is
called `saveBody`: its verb, `save-body`, repeats its entity, which the
api names once, and the reports' collection mounts it so, `saveBody`,
beside the report's own `save`.

Each form declares its fields beside its reader, a report's save's in
`server/api/index.ts` and a body's save's in `server/api/body.ts`, and
a command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a report's
`title`, required, its id made from it, its `caption`, and its
`definition`, required, JSON; and a body's save core body's fields,
`saved`: its `snapshot`, required, the `base` it was edited from and
each `contributor`. So `cella report save --help` lists them, and a
flag or a field none declares is refused before anything is signed.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| save | `save-report`, a mandate the org grants: their own, by the feat's guard, a save registering its report as its actor's own (`circle.lets_actor_own`, `005-own.sql`, `tools/whose.mjs`) | the members of `ag` |

## Body

A report keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `report:body:save-body` (`server/drivers/pg/003-body.sql`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`report.legible`), and `based` refuses one that did not merge the body it replaces.

## Guards

`report.saves(payload)`, registered on `report:report:save`: the report
saved is the actor's, saved on the verdict date, a `custom` one with a
definition reading at least one view; a built-in report or another
member's is never saved over.

Its conditions are report's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
that order: the report is none the feat draws, it is there, it is the
actor's, the write saved it, and its definition reads a view: from an
object, and no empty one. That last compares JSON as `jsonb`, which
the builder has no term for, one JSON having many texts: it is
`sqlOnly`, its `WHEN` SQL's. The guard says each rule's words, its
reason and its fix with the values it read, the report by the id the
payload names, and never its owner, so a refusal reads the same in the
preview and from the notary: `no report <id>. Name the report the write
saved.`, `<id> is another member's report, not the actor's. Save it
under another id.` or `<id> reads no view. Read at least one view.`. The
driver, `server/drivers/pg/rules.ts`, lists each guard report
registers, `report.saves` with the columns its rules read and its
body's three `sqlOnly`, and `_tests/conformance.test.ts` (`cella
test conformance report`) holds the guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A save folds by `report.fold_save` (`server/drivers/pg/002-folds.sql`,
[folds](../../../../_corpus/doc/architecture/commands.md#folds)): the actor's report as its entry
keeps it, its title, caption and definition, saved on the entry's day,
or saved again over their own; another's keeps its row, as it did when
the guard refused the write.

Its evolve (`shared/models/evolve.ts`) makes the members' own
reports from their domain events as this fold does: a report saved under
the id its entry names, its title, caption and definition as the entry
keeps them, by the entry's actor on its day; saved again over their own,
its title, caption, definition and day the entry's; another's as it was.
It refuses a report under an id or with a title the table's checks
refuse, or with no definition, as they refuse it. `step` makes the same
report unjudged, and `breaks` says why one it leaves would be refused,
which the save judges before it writes. No erasure takes from a
report, which keeps no personal value. Its circle, which no entry names
and the fold leaves to its default, it leaves out; and its body, which
`report:body:save-body` folds apart, is the body's own and left out. The
reports the feat draws itself are its migration's, and the thresholds a
parameter its seed sets; no entry writes either, so evolve holds neither.
Only report's own save writes `report.report`. It replays a log from the
reports its founding carried, each event upcast from the version its
entry was written at, as the notary stamped it (`$v`), to the latest
before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
their definitions carried as their text,
and every e2e scenario folded holds it equal to `report.report`, row for
row, a definition compared as JSON whose keys' order is jsonb's, which
the fold keeps it in ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice report`) folds a
fixture log by this fold and replays it by evolve, and finds the same
rows; `_tests/against.test.ts` holds that the comparison names a
row the replay misses, one it holds alone and a changed column.

## Handlers

`save` (`report:report:save`) takes a list of reports and checks each
definition against the port's catalog first, before the call is signed,
so a report the port would refuse is refused by its place with every
reason and never saved, then saves the actor's reports as one call
(core db's `call`), each item alone, in its own savepoint, each loaded
before the call's transaction, so a second save of one id in a call is
refused as a save over a report another write saved since it was read. `saveBody` takes a
list of body saves, all or nothing.

Each save (`server/handlers/save.ts`) loads, decides, evolves and
appends, as expense's claim does
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)). The load
reads the report the command names as its reader, before the write's
transaction, one they cannot read loading as none; inside the
transaction the save reads whether the feat draws one under that id
and the write's verdict date. A report has no
status, so its version is its every column but its body as it was
loaded, or that there is none. Decide reads the command as the domain
event its entry will be, by the actor on the verdict date, evolves the
report it names by report's evolve (`shared/models/evolve.ts`):
a save from none, or saved again over the actor's own, another's left as
it was. It judges what evolve leaves: a report under an id that is not
lower-case letters, digits and hyphens, or with an empty title, breaks
what `report.report` holds and is refused in words that say how to fix
it; then report's rules (`shared/models/rules.ts`), so a report
the feat draws itself or another member's is refused before anything is
written, in the rule's words, its reason and its fix with the values it
read, as the guard says them. Its last rule, that what a
definition reads from is no empty object, is SQL's alone, and the guard
refuses it as the notary settles. Only then does the save write: the
append inserts the report evolve made from none only where no report
holds the id still, and saves one again, its title, caption, definition
and day, only where it is still at the version it was loaded at, so a
save racing another changes no row and is refused. Its circle is the
row's as the append leaves it, the assembly's for a report made new.
The guard still judges the write as the notary settles it, the
authority. A body's save (`server/handlers/body.ts`) stays the
body's: it loads the report as its saver first, one they cannot read
refused as one not there, in the same words, `no report <id>`.

The handlers reach the database only through one port, `Reports`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: to load a report as evolve holds it, with its
version and its circle, to read whether the feat draws one under an id
and the verdict date, to append
the report evolve left, and to lock and save its body. Its pg driver, `server/drivers/pg/reports.ts`, holds
their SQL; the api binds each handler to it
(`server/api/writes.ts`), `save` handed the analytics port as
before, so the shell and every write a test calls take no port. Its
query by id, `report(db, ids)`, takes the ids it reads and returns
their reports, one that is not there left out.

## Schema

`report` (`server/drivers/pg/`):

- `report.drawn`: the four reports the feat draws itself, a registry its
  migration fills.
- `report.report`: the members' own reports.
- `report.listed`: both, as the collection lists them. It reads as its reader.
- `report.threshold`: the watch's thresholds by the day they apply from.
- `report.saves(payload)`: the save's guard.

The app role reads the tables and the list and writes reports; the
guards role reads the tables.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`report.drawn`, the four reports the feat draws itself, is a registry
and names none; `report.listed` lists them with the members' own.

`report:report:save` judges its power over the report's own circle,
read by `report.owning(jsonb)`, the one the body's save registers,
never over a circle its payload names (`circle_person.register_owning`,
[permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Tests

`_tests/report.test.ts` (`cella test slice report`): the built-in
reports are there; a custom report saves under the actor, and saves again
over their own; another's, a built-in one and one reading no view are
refused. The save's handler writes the report evolve makes, which its
entries replay to, column for column; another's report, a built-in one
and one breaking what `report.report` holds are refused before anything
is written; and an append over a report another write saved since the
load is refused, as is one over an id another write took; a call of
several is one entry, signed once, applying each save the handler lets
stand, its refusals by place with their reasons, and a call where
nothing applied is no entry. The e2e scenario `reports` checks the rest on Lanterne through a
running shell: every span's statements equal `statement` to the cent; the
margins on 25 October and a write moving one; the federation figures of
2025 against the return; a custom report saved, run and refused; and
the pages.

## Reads

Every member reads every saved report and runs it: its rows are what the
contracts share, which name no one but where a column declares it.

## Shell

The `reports` collection, titled Reports, in Office: each saved report
with its kind, the built-in ones first. A report's page, its header's
crumb its id, opens on what it is about and the log's entry it read, or
why it drew nothing, and then what it draws, in panels, laid out as
`panels` with no tab ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)): the
statements as a panel of two `Sheet` columns, the span's figure and the
span before's, its spans listed in the drawer's Related to move between
(`span`); the margins as one panel, a table over a summary of the
margin, the time cost and how many are watched; the federation figures
as a panel each, the split, what it posted, the capital credited and the
work share by basis; a custom report as its chart and its rows; then its
Notes, its body. The New form saves a custom report from its title and its definition:
Save report makes a report, no record a page shows before it stands,
so it shows once it settles ([immediate
intent](../../core/libs/ui/index.md#immediate-intent)), its button
pending as any write's is; a report's page posts no write but its
body's save, so it declares no `intends`.
Its actions are `plural` (`@cella/org-db`): a form's post calls its
command with one item and answers its write's outcome, and a post of
`items`, over REST or by `send`, calls it once with them all, answering
200 where any applied and 422 where none did, each refused item by its
place with its reason ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its tones are its own: `kindTone` in `shared/models/report.ts`, a custom
report's; `watchTone`, `marginTone` and `watchedTone` in
`shared/models/margin.ts`, a project's watch; never a literal in a block's
markup.

## Code

Report is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the report and how it is drawn, its statements, margins and federation figures, its actions, its domain events and their evolve, its body's save, its rules and its tones; `./models` |
| `server/ports/` | interfaces | `Reports`, what its handlers need of storage |
| `server/handlers/` | handlers | `save`, a call of saves, and `saving`, one save's write, and `saveBody`, a call of the body's saves, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Reports` port over `report.report`, its reads of the saved reports, its body's reads, its rules compiled to its guards' SQL, and its folded state compared for replay equality |
| `server/drivers/analytics/` | drivers | what it draws through the analytics port: its statements, margins, federation figures and custom reports |
| `server/api/` | api | its slice, its writes bound to the pg driver, its body's mount and its analytical contract; `./api` |
| `client/components/` | components | `Save`, its New form, and `Statement`, `Margins`, `Federation` and `Custom`, its panels |
| `client/api/views/` | app | its views by core's specs, the `reports` collection and its page, which the shell mounts by spec; `./app` |

## Lanterne

The thresholds are a 90 % burn and a 20 % margin, from 1 January 2026. On
25 October, Maison Ferrand's packaging has spent 98 % of its budget with
its last milestone open, and Fondation Terres Vives's report, at 76 % with
45 % of its span to go, would spend about 24 500 € of its 18 000 €; every
other live project is on track. Ferrand's margin is 9 933,92 €: 14 000 €
invoiced less 172 hours at 23,64 €.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts),
`server/drivers/pg/analytics.sql`, publishes the thresholds as `report.thresholds`,
which the margins read. It is scoped by `circle`, the circle that owns the threshold. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
