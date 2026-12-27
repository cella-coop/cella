+++
title = "Analytics"
updated = 2026-12-26
+++

The analytics port (`@cella/org-analytics`): what a report asks of the
analytics shell, how the port checks it against the views the slices
publish, and the shell's implementation of it
([architecture](../../../../../_corpus/doc/architecture/analytics-shell.md)).
A feat or a page hands the port a report and never SQL; the shell runs
it, read-only, on one snapshot of the scope, and stamps the result with
the log's head it read. A report that reads a scoped view names its
reader, and reads only the rows they may; one that reads a counted view
reads only the cells open books shares with them, and those they may
read whole.

The views it reads are the slices' published queries: each view a
contract publishes, but a contributions view, is declared by its slice
as a query, which the web shell serves as a report of that one view
through the port, for its reader
([analytical contracts](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts)).
A slice whose page shows a total of members' figures reads it so too, a
slice that is a function of the port the server hands it: a project's
page reads `expense_project.spent` and `project_timesheet.burn` through
`scoped`, as the page's reader, each cell whole where they read every row
in it, released where open books shares it, and none where it does not.

Its package sits at its own folder, beside this doc, and is laid out as every feat's is ([laid
out](../../../../../_corpus/doc/architecture/package.md#laid-out)): the port's
types and its check in `shared/models/`, its `.`; the reader's query in
its pg driver, `server/drivers/pg/`; and the shell's implementation
with `scoped` in its `./api`, `server/api/`, which only a server
imports.

## A report

`Report` (`shared/models/report.ts`) names:

- `from`, the views it reads, each under a name of its own, lowercase:
  `{ p: 'project.projects', m: 'project_timesheet.months' }`. The first
  is the one the others join.
- `join`, how each view after the first meets one before it: pairs of
  fields that are equal, `[['m.project', 'p.id']]`. A field is a view's
  name and a column, `p.title`.
- `outer`, the views after the first that may meet no row, joined so
  that a row of the views before them stays, their fields null: a
  project that invoiced nothing.
- `fields`, what each row shows, and groups by when the report has
  measures.
- `measures`, each by a name of its own: `sum`, `avg`, `min`, `max` or
  `count` of a field, or `count` of the rows.
- `where`, filters on fields: `=`, `<>`, `<`, `<=`, `>`, `>=`, `in` a
  list, `null` and `not null`.
- `order`, by fields shown or measures, `-` before one descending, and
  `limit`, at most `MAX_ROWS` (10 000), the default.
- `personal`, every personal field the report reads, declared.
- `reader`, where it reads a scoped or a counted view, the circles its
  reader reads it in and the reader themselves ([the reader](#the-reader)),
  and, where it reads a counted view, the circles the powers of theirs
  that read each feat's rows cover, and open books' disclosure values
  ([what is withheld](#what-is-withheld)).

A run returns the `head` it read (the log's entry number and hash, 0 and
null before the first write), the columns with their DuckDB types, the
rows, `more` when there were more rows than it returned, and `withheld`,
how many cells of the counted views it read it left out, by either test
([what is withheld](#what-is-withheld)). A whole
number reads as a number while it is one exactly, else as its digits; an
exact decimal, a date and a time as text.

## The check

`check(report, catalog, saved)` (`shared/models/check.ts`) returns every reason the
catalog refuses a report, none when it may run, and `compile` throws
`Invalid` with them. The catalog is each view the analytics role may
read, with the audience its comment declares, scoped, shared or the
contributions to a shared view, which make that view counted, with the
floor they declare and the contributions they draw on (one that declares
none is none of it), and its
columns, each with its type, whether its contract
comments it `personal:`, whether a contributions column is marked
`special:`, and, for an amount, `money: <column>`, the
column of its row naming its currency, or `money: base`, one held to the
coop's base until foreign exchange is built. A report is refused when it:

- reads a view the catalog does not hold, such as a slice's own table,
  or a column its view does not share;
- leaves a view after the first joined to none before it, names in
  `outer` one that is not after the first, joins a view with itself, or joins fields of two kinds (a number, a text, a date, a
  flag), or on a document or a list, which are only shown;
- sums or averages what is not a number, or takes the least or greatest
  of a flag, a document or a list;
- sums, averages or takes the least or greatest of an amount whose row
  names its currency without showing that currency as a field or keeping
  one by an `=` filter on it: no figure adds or orders unlike currencies
  until foreign exchange is built, and the refusal says what to show;
- compares a field with a value not of its type, with an operator that is
  none of the above, with an empty list or one past a thousand values, or
  a flag by its order; a document or a list is never compared;
- orders by what it does not show, or asks for no row or past `MAX_ROWS`;
- reads a personal field, shown, joined, filtered, grouped or measured,
  that `personal` does not declare, or declares one that is not personal;
- reads a scoped or a counted view, or joins one, with no `reader`, or
  a counted view with a reader that gives no circles by feat or no
  disclosure values, none where no rule stands, or whose contributions
  draw on a view the catalog holds no contributions of; reads a contributions
  view, which only the port reads; or filters a shared view by a field
  below the grain it declares, any but those it is shared by. A saved definition, which whoever runs it reads, is
  checked with `saved` and names no reader.

`compile(report, catalog)` makes the checked report one SQL statement
over the shell's attach of the scope (`scope.<schema>.<view>`): every name
the catalog's, quoted, and every value a literal of its column's type,
since the shell's protocol carries no bound parameters. It fetches one
row past the limit, so the run knows there are more.

## The reader

A report that reads a scoped view reads it for one reader
([audiences](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts)).
The org app's server asks Postgres, as that reader, which circles their
mandates cover for each scoped view's slice, by the test its row-level
policies take (`circle.reads`), and hands the port the circles and the
reader: `scoped(port, db)` (`./api`, over its pg driver,
`server/drivers/pg/reader.ts`) is the port as the reader of the request's connection reads it, each run asking first, and the
server hands every page and pin that one. `compile` filters each scoped
view to the rows whose circle column is one of those circles, or, where
the view names whose a row is, whose person is the reader, in the join
that meets it, so a view joined `outer` keeps the rows before it, and
the report reads what the app shows them and no more; a reader whose
mandates cover nothing reads no row. A scoped view whose rows hang on
other feats' records, `as read by <column>`, as `field.values` does, is
read by each row's feat in place of its own schema's: the same question
names, for each feat that plugs a socket (`cella.plug`), the circles
the reader reads its records in by the same test (`reads`), and
`compile` keeps a row only where those of the feat its column names
hold its circle, so a value reads only where its record does. A
report with no `reader` that reads a scoped view is refused before the
shell sees it, so no page and no feat runs one without a reader. A
shared view is read whole by every reader, but for the cells of a
counted one ([below](#what-is-withheld)).

The same question, asked once, names for each feat the circles that
powers of the reader's over its rows cover, `cella.circles(feat)`
(`opens`), and open books' disclosure values in force on the verdict
date, those for every view, `circle.disclosed`, null where the rule marks
none, and each view's, `circle.disclosed_views`, or none where no rule stands or the reader
reads none, as a person who is no member reads none of the structure
([circle](../circle/index.md#who-reads-the-structure)), so they read
only their own cells of a counted view (`disclosure`); and, where a
rule stands, the people whose own figures keep each feat's floor under
it, `circle_person.floored`, those who stood outside the electorate of
the motion that adopted it and have not opted in
([open books](../circle/index.md#open-books)), none where no rule
stands (`floored`). The names stay in the server: `compile` writes them
into the run's statement, and no row a run returns names them.

## What is withheld

A counted view is a shared total of members' own figures, whose
contributions its contract publishes
([analytical contracts](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts)).
`compile` reads it as only the cells its reader may read: in place of
the view, the rows of it whose cell is

- the reader's own: every contribution to it is theirs, or is in a
  circle `opens` names for the feat its contributions are read by, so
  a reader sees what their own permission opens, unwithheld; or
- shared by open books: at least the values' contributors put into it,
  and on each measure the view sums, its largest contribution is no
  more than the values' largest share of the whole, the two largest no
  more than their two's, and the whole is more than nothing, each
  contribution counted by its size. A cell one or two people dominate on
  any one measure is withheld whole, so five equal gross salaries carry
  no one's net, employer's contribution or minutes past the rule; a
  measure no one put into, as a month's employer contributions where
  none is owed, is no one's figure and passes.

The values a cell is tested by are its view's, the strictest of those
of each contributions view its own draw on and its own
([analytical contracts](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts)):
the most contributors any asks, the smallest largest share and the
smallest two's, each read as the reader's `disclosure` names it for the
view each counts, else as its values for every view, else as the
floor the contributions declare. They are tested once, on the cell's
own contributors, those its view's contributions count, never on each
input apart. A measure its contributions mark `special` is tested, in
a cell anything is put into it, at the stricter of those values and
the floor of each contributions view drawn on, so a rule that removes
every floor still withholds a special part below its floor. A cell
holding a part of someone `floored` names, who stood outside the
electorate of the motion that adopted the rule and has not opted in, is
tested on every measure at the stricter of those values and those
floors, so a rule that removes every floor withholds an employee's pay
below its floor, as a voting member's follows the rule. Where a
view draws on contributions the catalog lacks, the port refuses the
report, saying which.

Two cells can each pass and still give a person's figures away by their
difference: a month of `timesheet.months` less the same month of one
project's `project_timesheet.months` is everyone's time on everything
else, which may be one person's. So the port checks every two cells the
test above would show of two **related** counted views, whose
contributions are the same or draw on the same, as
`project_timesheet.months`' and `.forecasts`' both draw on
timesheet's: where the two agree on every key their views share and one
cell's contributors are all among the other's, the difference is tested
as a cell, on each measure both views sum, its contributors those whose
part differs and each one's part what they put into the larger less what
they put into the smaller. It is tested by the stricter values of the
two cells, and a special measure at their floors too, as every measure
is where either cell holds a part of someone floored. Where it fails,
the smaller cell, the one fewer people put into, or, as many, the one of
the view first by name, is withheld too; but where the smaller is the
reader's own, which they read whole whatever is withheld, the larger is.
A larger cell of the reader's own is checked as any other: they read it
exact, so a smaller cell open books shares them, of a feat their powers
do not cover, is withheld where the two differ by too few people. Only
two cells of their own need no check. The check is made at once over the cells the test above shows,
never one pair after another, so no order among them changes which it
withholds and the same report withholds the same cells. It reads every
related counted view whether or not the report reads it, so the smaller
of two cells is withheld from every report, and no two runs release
between them a pair one run would not.

A cell with no contribution, a project no one has logged time on, is
no one's figure and reads. A contribution that names no person, as a
journal line that names no one in `transaction.postings_contributions`,
is a contributor of its own that is no reader's: the reader's own only
where its circle is one `opens` names, so a cell holding one reads to
whoever's powers cover it, or where open books shares it. Where no disclosure rule stands, only the
reader's own cells read. Every other cell is left out before the report
joins, filters or sums, so each total a report shows is the sum of the
cells it may show: a margin is never the whole less a withheld cell,
and no two reports differ by one. Each run counts the cells of each
counted view it read that it left out, `withheld`, so a page can say a
figure is missing; the contributions themselves, each person's part,
never leave the shell.

What it does not stop: a cell's value across runs, before and after a
member joins or a correction lands; a cell less two or more others
together, as the check is of pairs; or what a reader knows from outside
the books. `read` alone opens no contribution here, as it opens no one's
pay, so a member who reads a circle's expenses by open books reads a
withheld cell of `expense_project.totals` withheld.

## The shell's implementation

`shell(options)` (`./api`, the server half) is the port over a running
shell: a DuckDB client that loads `httpfs` and `quack`, attaches the
shell's server by its address and token, and runs each call on a
connection of its own, routed to the server (`CONNECT`) in one
transaction. The shell's attach reads the scope on one Postgres
transaction, repeatable read and read-only, for the whole of it, so a run
reads the head, the catalog and the report on one snapshot, and a write
that lands meanwhile moves none of them. `catalog()` reads the catalog
alone. `fromEnv()` reads the shell as `cella` hands it to a server:
`CELLA_ANALYTICS`, its address, `CELLA_ANALYTICS_TOKEN_FILE` and
`CELLA_DUCKDB_EXTENSIONS`.

## The head

The port's own SQL (`server/drivers/pg/`) makes the schema `analytics` and publishes in
it the one view no slice can, `analytics.head`: the log's head, its
entry's number and its hash in hex, which a run reads first and is
stamped with. It is the analytics role's only reach into the notary: the
log itself it never reads. No report reads the head as a view.

## Calls

Analytics declares no command and answers no query by id: its port runs
a report, one at a time, and reads the catalog, and its reader is the
scope's reader. It is held by `tools/calls.mjs` as it stands, so a
call it gains is held plural from its first ([plural
calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Tests

Its slice test, `_tests/release.test.ts`, compiles reports over a
catalog of its own and runs them on DuckDB in memory: a cell of a
graft's counted view drawing on a feat's contributions is withheld at
the stricter floor, counted on its own contributors, until the rule
loosens both views; a special part stays withheld at its floor under a
rule that removes every floor, and a cell putting nothing into it
reads; a cell holding a floored person's part stays withheld at its
floor under the same rule, while a cell of voters alone reads, and
reads once the person is no longer floored; two cells of related views whose difference is one person's hour
are not both released, the smaller withheld whether a report reads one
view or both, and the larger where the smaller is the reader's own; a
smaller shared cell differing by one person from a larger one the
reader reads whole, by their powers over another feat, is withheld; and
contributions declaring no floor, or drawing on a view the catalog
lacks, are refused.

The e2e scenario `analytics-shell` starts a shell on the test database
with `cella analytics start`, then checks that it reads only as
`cella_analytics`, refusing a write, a file, another attach, a setting and
an unpublished table; that the catalog is the views granted to the role,
and, but the contributions, the published queries the shell's slices
declare, each with the columns and personal columns it declares, and
every contributions view with its floor and the contributions it draws
on; that
the web shell's `ask` serves a published query through the port, as its
reader reads it there and no more, and that `ask` on a connection
refuses one; that a report reconciles with the books to the cent and with the
projects' time, and is stamped with the head; that a write landing in a
run's transaction moves neither its rows nor its head; and that the port
refuses each kind of report above with its reason, before the shell sees
it, and reads a scoped view for its reader alone: the rows of the
circles they read it in and their own, and none where they read in no
circle; and withholds a counted view's cells below open books' values
from a reader outside them, reads them to a reader whose powers read
their rows, and leaves no withheld cell between a total and the same
total less a cell, and a month of payroll five people put into from a
reader outside it, at Lanterne's eight for `payslip.months`; and, under
a rule that removes every floor, reads three voters' month of pay,
withholds a month holding Inès's at payslip's floor, since she had no
vote on the rule, refuses Hugo's write opting her in, and reads the
month once she opts in herself, until she opts out. The e2e scenario `reading` runs a saved custom report over a scoped
view as Lanterne's readers: Inès, in Web and no member, reads Web's and
the assembly's rows and no other circle's, and a person whose mandate
to read went reads none of them. The e2e scenario `report-reader` runs
one through the built shell across a mandate's end: Chloé, a member,
saves a custom report over `expense.expenses` while the assembly's members'
mandate to read every circle stands, and reads every expense through
it; the assembly ends the mandate; the same report, and a new one she
saves, then show her Marketing's and the assembly's expenses and her
own, one she spent for Brand among them, and no other of Brand's or
Web's, as the expenses' page does, through the page and through the
port run as her; and Inès, who never held the mandate, reads Web's and
the assembly's alone through both.
