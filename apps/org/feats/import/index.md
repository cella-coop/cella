+++
title = "Import"
updated = 2027-01-02
+++

What an org brings in from the tools it leaves, the five to eight a small
org runs before cella ([users](../../../../_corpus/doc/users.md)): each
import of a file, what each of its lines came to, and the Imports page.

## How an import runs

A slice reads each kind of file whose records are its own writes (`imports`
in its server side, an `Importer` in `@cella/org-db`), so the feat that
owns a write is the one that knows its fields:

| Kind | Read by | Each record | Formats |
|---|---|---|---|
| `members` | `membership` | an invitation, to be given its link from the member's page | CSV: address, name |
| `contacts` | `contact` | a contact added | CSV: name, kind, form, email, phone, tags |
| `fec` | `account-transaction` | an entry carried over, opening the accounts it names | the FEC (Livre des procédures fiscales, art. A47 A-1) |
| `invoices` | `invoice-transaction` | an invoice issued and posted | CSV: a row per line |
| `toggl` | `employment-project-timesheet` | a worker's own time booked to a project, or the org's | Toggl Track's detailed report |
| `harvest` | `employment-project-timesheet` | as Toggl's | Harvest's detailed time report |
| `projects` | `project` | a project created | CSV: title, circle, summary, due |
| `tasks` | `project-task` | a task, in the project it names | CSV, or Asana's task export |

The root runs an import across them (`apps/org/core/shells/web/src/lib/server/feats/import.ts`):
it reads the file as the kind's slice says, makes each record's write as
the importing member, in the file's order, signed and judged by the guards
like any write, and records the run here. A line the slice cannot read is
refused before any write. A **dry run** makes each write and rolls it back,
so it says what would be created and what refused; since the notary takes
one receipt for a transaction, each write runs in its own, and a line is
judged on the org as it stands, not on the lines before it.
The root's import action reads the import's command only as it is
called, never as its module loads, so the import and the slices it runs
load in either order: a test importing the import first finds the root
whole.

Nothing comes in around the guards: a member comes in invited, their first
device made when they take up the invitation, a worker's time is their
own, an entry balances and falls in an open period.
So each worker imports their own time export, and a FEC's opening balances
are an à-nouveaux entry dated in the first open month.

## After the founding

An org is founded once, by the log's first entry, the founding
([membership-motion](../../grafts/membership-motion/index.md#founding)),
which `cella seed` makes for a mock org from its fixture, carrying the
state it held before its log with it. Every import comes after it: a
org leaving its tools brings its books in after its founding, never in
it, each import below a write under the importer's mandates, as a FEC's
entries are carried over by the power `carry-books`.

## Entities

| Entity | Fields | Notes |
|---|---|---|---|
| run | `id`, `kind`, `name`, `actor`, `day`, `dry`, `settled`, `refused`, `lines` | `id` is `im-0001` and up, its number four digits or more, so `im-10000` follows `im-9999`, in every list too, which orders ids by their number, never as text; `lines` each a line's number, what it is, the action, its outcome, its entry or reason |

What a line is names a record by its id, its address or its title, never
a person's name: a person among the contacts is `a person, line 4`.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/import/record` | confluent, `record-import` | each item alone | the record of an import is a fact, the importer's own; a mandate the org grants (Lanterne: every circle's members) |

Each of its commands, a run's record and a body's save, takes a list of
items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: two records commute, so a call of several
records each one its guards let stand; a body's save is one body at a
time, so a call of several saves all or none. A call of several is one
entry, signed once; a call of one is the entry it always was, and the
root's import records its run so, a call of one.

Its one form, a body's save, declares its fields beside its reader, in
`server/api/body.ts`, and the command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): core body's
fields, `saved`, its `snapshot`, required, the `base` it was edited
from and each `contributor`. A run's record is the root's import's, no
form's. So `cella import save --help` lists them, and a flag or a field
none declares is refused before anything is signed.

## Handlers

`recordRun` records a run by load, decide, evolve and append
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), inside
the notary's transaction `write` opens:

- **Load** finds no run: a run is new. It reserves the run's number
  from `import.number`, names its circle, the root's, and reads who
  writes and the write's verdict date.
- **Decide** counts the lines, one settled or pending as settled and
  any other as refused, reads the command as the domain event its entry
  will be (`event`), the run recorded by the actor on the verdict date
  with its file's name and its lines, and evolves the run by it from
  none. Import's rules judge it (`decide`, `shared/models/rules.ts`):
  the run is there, recorded by its actor on its day, and the one the
  write names; a write they refuse is refused before the run is
  written, in the rule's words, its reason and its fix with the values
  it read, the run by its id. Evolve refuses, as the table's checks
  do, a kind not in lower-case letters, a file with no name and counts
  that do not add up to the lines.
- **Evolve** gives the run, made from none.
- **Append** inserts it, under the number the load reserved and in the
  circle it named.

A dry run is recorded the same way, its lines' writes already undone,
each in its own transaction, before it records. The guard,
`import.records`, still judges the write as the notary settles it, the
authority. A body's save stays the body's: it loads the run as its saver, before
the write's transaction, one they cannot read refused as one not there,
in the same words, `no run <id>`, then locks and saves, and evolves
nothing. `recordRun` and `saveBody` map their handler over the
items they are called with, and core's db runs them as one call
(`call`, [db](../../core/libs/db/index.md)), each item in a savepoint
of its own, all or nothing as its label declares.

The handlers, `recordRun` and the body's save, reach the database only
through one port, `Runs` (`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: `load` reads a run as its reader, `claim` reserves a run's number and
names its circle, with the verdict date, `append` inserts the run
evolve made, and `lock` and `save` a run's body. Its pg driver,
`server/drivers/pg/runs.ts`, holds their SQL; the api binds
the handlers to it (`server/api/writes.ts`), so the shell, the
root's import and every write a test calls take no port.

## Body

An import run keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `import:body:save` (`server/drivers/pg/003-body.sql`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`import.legible`), and `based` refuses one that did not merge the body it replaces.

## Guards

- `import.records`, on `import:run:record`: the run is the actor's on the
  verdict date, with the kind, the dry run and the counts the write names.
  The run is made by the write, so the op registers its record as its
  actor's own (`circle.lets_actor_own`, `004-own.sql`, `tools/whose.mjs`),
  and core's guard judges a mandate scoped `holder` as the actor's.
- The table checks that the counts add up to the lines.

The conditions of `import.records` are import's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
that order: the run is there, the write recorded it, by its actor on its
day, and it is the run the write names. The guard says each rule's
words, its reason and its fix with the values it read, the run by the
id the payload names or by its own, and never the importer, so a
refusal reads the same in the preview and from the notary: `no run
<id>. Name the run the write recorded.`, `<id> was not recorded by this
write. Record your own import today.` or `<id> is not the run the write
names. Record the run as it came out.`. The driver,
`server/drivers/pg/rules.ts`, lists each guard import registers,
`import.records` with the columns its rules read and its body's three
`sqlOnly`, and `_tests/conformance.test.ts` (`cella test
conformance import`) holds the guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Schema

`import` (`server/drivers/pg/`): `import.run`, numbered from `import.number`. The
app role may select and insert; the guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

## Folds

A record folds by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1:
the run under the id its entry names, of its kind and its file's name,
by the entry's actor on its day, with its counts and each of its lines
as the entry keeps them; the table checks the counts add up, as it did.

Its evolve (`shared/models/evolve.ts`) makes the runs from
their domain events as this fold does: a run recorded under the id its
entry names, of its kind and its file's name, by the entry's actor on
its day, with its counts and its lines as the entry keeps them. A run
never changes after, and no erasure takes from it, since it keeps no
personal value. It refuses a run recorded twice and one whose counts
do not add up to its lines, as the key and the table refuse them. Its
circle, which no entry names and the fold leaves to its default, it
leaves out; and its body, which `import:body:save` folds apart, is the
body's own and left out. Only import's own record writes `import.run`;
the records an import's lines make are the slices' that own them, each
evolved by its own feat. It replays a log from the runs its founding
carried, their lines carried as their text, each event upcast from the
version its entry was written at, as the notary stamped it (`$v`), to
the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `import.run`, row for
row, its lines at every depth ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice import`) folds a
fixture log by this fold and replays it by evolve, and finds the same
rows; `_tests/against.test.ts` holds that the comparison names
a row the replay misses, one it holds alone and a changed column.

## Tests

`_tests/run.test.ts` (`cella test slice import`): a run recorded
as its importer on the day, its lines counted, and the run evolve makes
from its entry, from none; the counts must add up, and
the guard refuses a run the write does not name; a call of two records
records both, each its own run, as one entry signed once.
`folds.test.ts`: a run folds as its entry carries it, and one whose
counts do not add up is refused. The e2e scenario `import` runs every
kind on Lanterne's samples.

## Reads

Its query by id, `run(db, ids)`, takes the ids it reads and returns
their runs in that order, one the reader cannot read or that is not
there left out; `runs` returns every one.

## Shell

The `imports` collection in Settings, under Organization: each import with its kind, whether
a dry run, and how many lines settled and were refused; New, a file of a
kind tried in a dry run or imported; an import's page, which opens on a
panel of its lines, each with its write, its outcome and its entry or
reason, then its Notes, its body (`panels`, [record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)). `cella import <kind> <file>
--as <address> [--dry-run]` runs the same from the command line
([the CLI](../../core/shells/cli/index.md)). New's Run makes an import,
its lines each settled or refused by a write of its own, no record a
page shows before it stands, so it shows once it settles ([immediate
intent](../../core/libs/ui/index.md#immediate-intent)), its button
pending as any write's is; an import's page posts no write but its
body's save, so it declares no `intends`.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its tones are its own, in `shared/models/run.ts`: `lineTone`, a line's
own outcome; `dryTone`, whether the run took effect; `refusedTone`,
whether any line was; never a literal in a block's markup.

## Code

Import is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|---|
| `shared/models/` | models | the run, its lines and their tones, the kinds of file, its domain events and their evolve, its actions, its body's save and its rules; `./models` |
| `server/ports/` | interfaces | `Runs`, what its handlers need of storage |
| `server/handlers/` | handlers | `recordRun`, by load, decide, evolve and append, and the body's save, `saveBody`, each a call of items handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Runs` port over `import.run`, its reads of runs, its body's reads, its rules compiled to its guards' SQL, and its folded state compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its body's mount and its analytical contract; `./api` |
| `client/components/` | components | `Create` and `Lines`: the form that runs a file, and the panel of a run's lines |
| `client/api/views/` | app | its views by core's specs, the `imports` collection and its page, which the shell mounts by spec; `./app` |

## Lanterne

None yet; [its samples](../../fixtures/lanterne/import/index.md) hold a
file of each kind.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `import.runs` to the analytics shell: each run, its kind and day, and how many of its records settled and were refused. It is scoped by `circle`, the circle that owns the run. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
