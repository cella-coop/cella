+++
title = "SQL"
updated = 2027-01-02
+++

# SQL

Each feat and each graft owns a Postgres schema and the SQL in it: tables,
row-level policies, triggers and composed guards, which are plain
`LANGUAGE sql` functions over the `cella.*` primitives. The SQL sits in its
slice's pg driver, beside the TypeScript that queries it:
`feats/<feat>/server/drivers/pg/`, `grafts/<graft>/server/drivers/pg/`,
and core's feats' and grafts' in theirs. `feat-check` refuses a `sql/`
directory anywhere but a core's own, the notary's `core/notary/sql/`
among them, or an extension's beside its control file, and a `.sql` file
outside one or a pg driver, which no check would read. A schema takes its owner's name;
a graft's hyphens become underscores, so `contact-invoice` owns the schema
`contact_invoice`.
A slice's SQL makes, alters, renames, moves, gives away, comments on,
drops and grants only what is in its own schema, by whatever form of
DDL: `sql-check` reads a rename, a move to another schema, a change of
owner, a type's, a domain's and a sequence's alteration as it reads a
creation, and refuses a statement of a form it does not read, so none
passes unread. Only the notary's SQL is exempt, and a node's core also
makes event triggers and grants roles.

An org's customisations are custom feats: a feat of its own, with its own
schema, SQL and grafts, built on the same primitives and enabled by
motion. Custom feats are how cella is extended.

| SQL in | may reference |
|---|---|
| a node's core | `cella.*`; the notary's `vault.*`; the catalog; a core feat's own schema, named for it (`analytics`, `blob`, `field`, `policy`, `circle`, `person`); a core graft's own, named for it (`circle_policy`, `circle_person`), and those of the core feats it joins |
| a feat's schema | its own schema; the schemas of the feats it nests in; `cella.*`; core's circles, `circle.*`; core's people, `person.*`; core's blobs, `blob.*`; core's fields, `field.*`; the policy register but its wording; core's grafts, `circle_policy.*`; the catalog |
| a graft's schema | its own schema; the schemas of the feats it joins and of the feats they nest in; the schemas of its lower-order grafts, found by name; `cella.*`; core's circles, `circle.*`; core's people, `person.*`; core's blobs, `blob.*`; core's fields, `field.*`; the policy register but its wording; core's grafts, `circle_policy.*`; the catalog |

Every record names its **owning circle**: each table of a feat or a graft
has a `circle` column, text, never null, a foreign key into core's
circle table, `circle text NOT NULL DEFAULT circle.assembly() REFERENCES
circle.circle`. Data is scoped by circle, as in an ERP: a record that is
a circle's work names that circle, as a project names the circle that
runs it and an expense the one it was spent for, and a record that is
the whole org's, the books, pay, membership, invoices and contacts and
every record no circle runs, is the root's, the assembly's, which a
write naming no circle names. Three records are never the root's by
default, and their `circle` has none: a circle's settings
(`meeting.setting`), keyed by their circle; a generated document
(`document.generated`), which names the circle whose policies it reads;
and a support mandate (`circle_person.support_mandate`), since support
is never held in the assembly
([support mandates](../../../apps/org/core/grafts/circle-person/index.md#support-mandates)).
`cella test e2e owning` holds every other table to the default and
these three to none. An unknown circle is impossible, since the
key refuses it, and so is a record of no circle. Ownership grants
nothing by itself: it is the label a permission's scope is read against,
and a seat in the circle gives no access to its records. A record's
parts within its feat, a project's milestones, a meeting's agenda, a
motion's stances, commands and messages, a document's updates, versions,
comments and adoptions and a bill's lines, are in its circle: the feat's
trigger copies it into each as it is made. A graft's row is the root's
unless its write names a circle; the circle a graft's write names in its
payload for the guards, that of the feat's record it attaches to, as
its handler reads it, the row does not keep. No row's circle is read
live from another feat's record or from an author's seats. A table its migrations fill,
the same in every scope, such as `motion.cites` or `account.rubric`, is
a registry and names none: it is commented `'registry: why'`.
`feat-check` refuses a table that is neither, but a graft's link table,
which names no circle and reads where its ends read ([link
tables](grafts.md#link-tables)).

A graft's schema holds the junction, with keys into each feat's tables; no
foreign key crosses a feat, and the keys out of a schema are a
record's owning circle and a grantee, into core's `circle.grantee`, as a
procedure's party and a motion's author are ([motion](../../../apps/org/feats/motion/index.md#schema)). `feat-check` enforces these boundaries by
parsing every SQL file with libpg_query, Postgres's own parser,
PL/pgSQL bodies statement by statement. Beyond references, it refuses SQL
that creates, alters, indexes, drops or grants outside its own schema;
holds a foreign key out of it but its owning circle's or a grantee's; names no owning
circle in a table that is no registry; reads a policy's wording
(`policy.wording`, [policies](policies.md)); writes `cella.*` other than to register,
under its own name, its guards on its own commands, those of the feats it
joins, those of the lower-order grafts it builds on and core's circles', the power each of
its own commands needs as a literal row, the powers that read the rows of its
own feat or of the feats it joins (`cella.reading`), the authority that
says who holds a power (`cella.authority`), a feat only the keyring, or
a graft only what opens a joined feat's rows to more readers
(`cella.reach`), each a literal row; sets
`search_path` other than a function's to the catalog; reads the clock or
randomness; or hides statements in a `DO` block. A row-level policy is
created, and a function altered, only in the owner's own schema, but
core's on every record table, which a slice whose table holds a
person's data drops for its own. It
also refuses a write or a trigger on a table outside the owner's schema
and `cella.*` ([writes stay home](graft-placement.md#writes-stay-home)). A slice may drop a
trigger of its own on another's table.

A node's core is held to the same: a core library's SQL creates, alters,
indexes, drops and grants only in its own schema, named for it; never
reads the clock or randomness; never reads a policy's wording, but
the register's own SQL, whose table it is; writes and triggers on no
table outside its own schema; and writes `cella.*` only to register, by
a literal row, its guards, its powers, its personal columns or who
reads. `cella check feats` refuses each by name, the core library's as
a slice's (`tools/sql-check.mjs`, its negative tests in
`tools/_tests/core.test.mjs` and `tools/_tests/writes.test.mjs`). A core
graft is held to the same in its own schema, and puts the core feats it
joins under the circles' row-level policies, which those feats, knowing
no circle, cannot: `circle-policy` puts the register's tables under
them, and nothing else of its SQL acts in another schema. The notary's SQL (`core/notary/sql`) is the one
exemption, as the layer under every slice that writes the log: it
writes the log and makes `cella.*` and the vault, the pure functions every slice calls
beside its own among them, a document's line arithmetic
(`cella.line_amount`, `cella.line_vat`), and stamps what it notarises
from the clock. Beside the notary, only core's circles read the role a
session runs as (`current_user`, `session_user` and the rest), to let a
superuser's session past row-level security (`circle.whole`): `cella
check feats` refuses that read in a slice's SQL and in every other core
library's, and refuses the clock in the circles' as in any, each by a
negative test in `tools/_tests/core.test.mjs`.

Reading follows the mandates. Every record table is under row-level
security for the app role, forced, by its owning circle
([reading](graft-placement.md#reading)): core's circles put a
row-level policy, `circle`, on each table of a feat or a graft that
names one, as it is made (`circle.scoped`, `core/feats/circle/server/drivers/pg/009-reads.sql`),
which lets a reader see a row whose circle is among those they read
in, `circle = ANY ((SELECT circle.reads(<feats>))::text[])`, asked once per
query: the circles a mandate of theirs for `read`, the read group's
power, covers, or one for a power the feats whose table it is name as
reading their rows in `cella.reading`, Expense's `approve-expense`
among them, by its scope ([the scope](commands.md)). A write's transaction
and the guards role read the whole; ownership grants nothing by itself,
and a seat nothing without a mandate. A record is the same whoever
reads it, and reading passes no notary.

A table holding a person's pay, time, capital, personal files or a
capital account's lines, or a secret ballot's stance, replaces core's
row-level policy with its own, which `read` opens nothing of: the
person reads their own rows; whoever holds a power its feat names in
`cella.reading` reads those of the circles its mandate covers
(`cella.circles`), so Web's lead, approving Web's time, reads Web's and
no other's; a graft that knows more opens a row further through
`cella.reach`; a write's transaction and the guards role read the
whole. The pattern every such row-level policy takes, the power checks
asked once per query:
`USING ((SELECT cella.sees('<feat>')) OR circle = ANY ((SELECT
cella.circles('<feat>'))::text[]) OR member = cella.reader() OR
cella.reaches('<feat>', member))`. A graft that registers its reach
with `keys`, every key it opens to a reader as a set, lets the policy
ask it once per query too, `member = ANY ((SELECT
cella.reached('<feat>'))::text[])`, as the journal's lines ask whose
account each is: a table read a page at a time by every member takes
that form, since `reaches` runs its graft's function once per row.
Every view a slice's or core's
migrations make reads as its reader (`security_invoker`), unless it is declared
shared in its comment, `'audience: shared by <columns>: why'` or
`'audience: shared: why'`, as a definer function is, and keeps the
same rules: what it shows is a sum every member reads, by the columns
it names and none that says whose a row is, as the statements' spans
are, or a share that needs the whole to divide,
which filters its rows by the same test instead, as a worker's share of
the surplus does. `cella check feats` refuses a view in a slice's or
core's migrations that reads as its owner and is not declared shared, so a
view that joins a record another circle owns, such as an expense's
claim or a document's adoption, reads as its reader and shows of that
record what the reader may read; and so does a sum kept per record, a
bill's VAT or an invoice's standing, which the check cannot tell from a
shared total. Of the views the app role reads, two read as their
owner, each declared shared: the statements' spans (`account.report`)
and a member's capital, kept by their reader's test
(`account_membership.capital`). Every other reads as its reader: a
worker's two shares of the surplus before an approval
(`payslip_returns.work_share`, `returns_timesheet.time_share`) read
functions that read as their owner and filter, releases by right
(`payslip_returns.work_shares`, `returns_timesheet.time_shares`), and a
project's invoicing (`invoice_project.invoiced`) is its graft's
analytical contract's, read through the port.
The e2e scenario `reading` proves it on the database the migrations
make, whatever made or granted a view: it fails a view the app role
may read that reads as its owner and is not declared shared. It reads
the two views that join another circle's record through the reads the
shell composes, as a reader who may not read what they join: one who
sees a motion but not the document version it adopts reads neither the
version's id nor its hash on the motion's page or from the adoption's
driver, and one who may not read an expense reads neither it nor its
claimant's or decider's name from the claim's driver. A view reading as its reader is read so wherever it is
read from, inside a view that reads as its owner too, so a shared view
and a contract read the tables, never such a view. A stance on a secret ballot is the one row no power opens: its
row-level policy reads `cella.writing()` in place of `sees` and asks no `reaches`,
and a motion's tally sums it as its owner, sealed until the close,
for those who read the motion ([reading](graft-placement.md#reading)).

SQL is the source of truth for guards. TypeScript calls them and never
re-implements one; the browser may preview a guard through the primitives
compiled to WASM. No tool can see a guard's logic copied into TypeScript;
review holds it.

## Money

An amount is an integer of **minor units**, the smallest unit of its
currency: cents of a euro, whole krónur of Iceland's ISK, thousandths
of Kuwait's dinar. Every amount a slice stores is `cella.amount`, a
positive count of minor units whose text is that count, `1250`; it
holds no currency and no decimal point. A currency's code and its
**exponent**, the number of minor digits ISO 4217 gives it, are a table
the notary holds, `cella.currency`, and every decimal is read and
written by it: `cella.parse('12.50', 'EUR')` is `1250`, past the
exponent refused and never rounded, `cella.decimal(5000, 'ISK')` is
`5000`, `cella.to_numeric(amount, currency)` the exact value in major
units, and `cella.minor(amount)` the count, which an analytical view
shares. No code divides by a hundred. A policy's amount is written with
its currency, `3 000 €` or `3 000 EUR`, and the register keeps it in
that currency's minor units beside its code
([policies](policies.md)).

The **currency belongs to the document**, never to each amount: every
table holding a `cella.amount` carries `currency char(3) NOT NULL
DEFAULT cella.base()`, the org's base currency, its jurisdiction
record's ([the jurisdiction record](locales.md#the-jurisdiction-record)), or reaches a table that does by its
foreign key, as an invoice's lines and payments reach the invoice, and
all its amounts are in that currency. `cella check feats` refuses a `cella.amount` column on a table that
carries no currency and reaches none, or reaches two documents'
currencies, by file and line ([enforcement](../enforcement.md)). Every
payload carrying an amount carries the currency of the document it
wrote, and a fold reads an entry without one as the base: onto the row
where the table carries one, and against the document's where the row
reaches it, as a payment's fold refuses an entry paying an invoice in
another currency than the invoice's. A log is not kept across the change, since
until launch a log is rebuilt, never upgraded: a founding carried
before the currency, a row with none or an amount not in minor units,
is refused, naming its entry, and the database is rebuilt by
`cella db reset` ([Folds](commands.md#folds)).

A page shows an amount in its document's currency through the kit's
`money`, which formats its decimal string, and a form's label names that
currency by its sign, never the euro written in. Every money column,
figure, property and total a slice declares names its currency: its
row's (`currency: (r) => r.currency`), its document's, or `base` by
name where it is base-only until FX, as capital, caps, the journal, the
ledgers, the reports and a project's sums are; the kit threads it to
the cell, the card and the total, and `cella check`'s ui check refuses
a money value, a money tag or a `money()` that names none.

No amount passes through a float. SQL hands money to TypeScript as a
whole number of minor units, `cella.minor(amount)` or a sum of them,
never cast to `float8` nor divided down to major units, and TypeScript
reads each through `whole` (core db's `money.ts`), which takes the
`bigint` or `numeric` `pg` gives as text and refuses a fraction or a
value past 2^53, never `Number()`; typed money is read the other way by
string, by `minor` ([db](../../../apps/org/core/libs/db/index.md)).

That money is the one parser, and every slice reads through it: its
models, its handlers and its forms parse a typed amount by `minor`, a
typed rate, percent or quantity by `decimal` into a whole count of its
places, as hours are read in hundredths of an hour and a percent in
hundredths of a percent, and read an amount an entry or a row holds by
`whole`, never by `parseFloat`, `Number` or a unary plus over a decimal,
each refusing extra decimals as `minor` does. Its functions run in a
browser as on a server, so a slice's shared models, its evolve among
them, read by the same functions as its handlers. A client layer, which
imports no `@cella/*-db`, parses nothing itself: its form sends the text
typed, which the handler reads, and its state reads a value typed by its
slice's shared models. A page shows a rate or a quantity SQL gives as
its decimal text through the kit, which formats the string by `Intl`:
`percent`, `hours`, `count`, and `exact`, a decimal without its trailing
zeros, `2.500` read 2.5, as a line's quantity and its VAT rate show
([UI](../../../apps/org/core/libs/ui/index.md)).

## Migrations

Migrations cascade down the feat tree: a node's core first, the
notary's library first, then its core feats by name, in no order of
their own since none reads another, then its core grafts lowest order
first; then its feats, then its grafts, recursively, each versioned. They are plain SQL, and the
TypeScript types are generated from the schema; seedling's Drizzle, where
TypeScript owns the schema, is dropped. The generator is not chosen.

`tools/migrate.mjs` (`cella migrate`) walks the tree in that order and applies
each slice's `NNN-*.sql` files, in its pg driver, `server/drivers/pg/`
([laid out](package.md#laid-out)), and the notary's in `core/notary/sql/`, one
transaction each, recording
every file by its id and its hash in `migration.applied`. A migration
changes the schema and its registries, a superuser's act and no write,
so it runs with `cella.unbound` set and the notary's trigger lets its
rows through; every table it makes is registered as a state table as it
is made. It is never an entry: `cella check feats` refuses a migration,
the notary's own with the slices' and core's, that calls a function
appending to the log, `cella.begin`, `cella.submit`, `cella.follow` or
`cella.forgo`, or that writes `cella.log`, in a statement or a `DO`
block; and a slice's or a core library's function that calls one, since
only the app's write appends (`tools/sql-check.mjs`, its negative test
in `tools/_tests/powers.test.mjs`). SQL built at run time and run by
`EXECUTE` is review's, as [writes stay home](graft-placement.md#writes-stay-home) says.
Data an org holds enters by its commands, as the fixture's founding and
every write after it do. A migration's id is stable: its app, the feat or graft whose
SQL it is, and its file name, `org:membership/003-seats.sql`, or
`org:core/notary/001-cella.sql` for a core, so a feat that moves in the
tree keeps its ids, and an id names no folder below its slice, so it is
the one the slice's SQL had in `sql/` before its pg driver. Renaming a feat changes its ids and `cella migrate`
maps no old id to a new one, so a rename rebuilds every database, and
from launch a feat a scope has applied is not renamed.

Until launch, migrations are the prototype's to rewrite. No scope is
live, so a change edits the file that makes what it changes, and every
database is rebuilt: `cella migrate` refuses a database that applied a
file since edited, or one the tree no longer has, before it runs any,
saying to reset it, and `cella db reset` drops it, migrates it anew and
seeds it from its fixture. There is no `migrations.lock` until then.

At launch the migrations are squashed into one initial migration for
each core, feat and graft, `001-<name>.sql`, and from then on they are
append-only. Each app's `migrations.lock` keeps every migration's id and
hash: `cella check` fails on a locked file edited or gone and on a file
not locked, and `cella migrate --lock` locks the new ones. A change is a
new file. The notary changes the same way: its upgrade script ships with the
extension, and a migration appended to `core/notary/sql/` runs `ALTER
EXTENSION cella UPDATE` ([the notary](../../../apps/org/core/notary/index.md#build)).
It never changes by a drop, which takes the log, its receipts and the
vault with it: `cella check feats` refuses `DROP EXTENSION cella` in
every slice's pg driver and the notary's `sql/`
(`tools/sql-check.mjs`, its negative test in
`tools/_tests/powers.test.mjs`).

## Analytical contracts

Analytics read the scope apart from everything else: the analytics shell
reads the slices' analytical views through a read-only role, and joins
across slices there and only there. A guard that decides a write stays in
its slice, through the notary; an analytical view only describes.

Each slice that has something to share publishes it in its **analytical
contract**, `sql/analytics.sql` beside its migrations: views in its own
schema, each with the columns it agrees to share, and comments on them.
A view reads what the slice's other SQL may read ([above](#sql)), its
amounts in minor units (`cella.minor`), and its columns are plain types any
client reads. A slice that holds only guards or registries publishes
none; a feat's contract shares its collection, and a graft's what it
joins, such as `account_transaction.movements`, the journal by account
and day, which every statement sums. No core publishes one but the
analytics port's, `analytics.head`, the log's head each run of the shell
is stamped with ([the analytics shell](analytics-shell.md)), and
core's circles', people's and field store's, each in its own schema:
field's, `field.values`, shares the custom fields' values, each read
only where its record is ([custom fields](plugins.md#custom-fields)).

A slice's analytical contract is its SQL queries. Each view it publishes
is one of its calls, declared once in its server slice's `queries`, in
`server/api/contract.ts`, as a query written in SQL is ([queries in
SQL](package.md#queries-in-sql)), and marked published: `{ view:
'<schema>.<view>', published: true, … }`, with every column the view
shares, those of them its contract comments personal, and those its rows
are ordered by. The analytics shell reads the view, and the web shell
serves the same declaration as any query, through the port: a published
view reads as its owner, so neither shell reads it on the reader's
connection. `ask` in `@cella/org-db` refuses a published query, and the
web shell's `ask` runs it as a report of the one view for the session's
reader (`scoped`), its fields the query's columns, its filters the
argument's, its personal columns declared, so a scoped view reads only
the rows of the circles they read it in and their own, and a counted view
only the cells open books shares with them, as on a report's page, at
most `MAX_ROWS` rows. A contributions view, which only the port reads,
is declared by no query, nor is the port's head; nor is a share a
slice's migrations make, which only the app reads.

A contract is no migration: `cella migrate` applies every contract after
the migrations, whenever one ran or a contract changed. It drops the
views published before, so a migration never meets one, applies each
contract whole in tree order, grants `cella_analytics` SELECT on each
view the contract made, USAGE on its schema and EXECUTE on each function
of that schema its views call, which Postgres runs as the view's reader,
then reads every view as
that role and fails the run on a view it cannot read or a column of a
type that is not plain. The role is granted nothing else
([trust](../trust.md#the-analytics-role)). A run is one transaction, from
the drop to the last read as the role: a migration or a contract that
fails rolls it all back, so the database keeps the migrations it had and
the views published before, and the role reads them as it did.

A graft's contract reads a feat it joins only through that feat's own
contract, never its tables, as all its SQL reads a feat only through
its published queries ([permission
propagation](grafts.md#permission-propagation)). Postgres reads a view nested in
another as the outer view's owner reads it, but a view that reads as
its reader as whoever reads the outer one, there `cella_analytics`,
granted none of a feat's queries: so a graft's contract reads the
feat's contract, whose views `cella migrate` applies before it in tree
order and grants `cella_analytics`, and the nested read is the role's
as the outer one is. A feat publishes in its contract what the grafts
joining it sum or filter by, as transaction's `transaction.postings`,
what each entry posted to each account on its day, and account's
`account.held`, the accounts members hold under each parent, from
which account-transaction's `movements`,
account-membership-transaction's capital months and
account-membership-returns-transaction's `posted` sum the journal, a
member's capital account into its parent's code.

A view reads as its owner, so the role needs no grant on a table, and a
view shares what its slice agrees to share and no more:

- a column registered in `cella.personal` only where the view's column is
  commented `personal: why`, or `not personal: why` where its rows hold
  none, as `account.chart` shows only the accounts no one holds. Erasure
  redacts the column in its table, so the view shows it redacted;
- from a table under row-level security, or a view over one, only sums
  over its rows, grouped by no column that says whose a row is (one its
  row-level policy compares with `cella.reader()` or opens by
  `cella.reaches()`) unless that column is shown and declared; or, in a
  scoped view, the rows core's policy `circle` keeps by their circle,
  and of a table whose policy is its own only the rows it opens by their
  circle alone, kept by the view's own `col IS NULL`, as `account.chart`
  keeps the accounts no one holds. So the payroll is
  shared as each month's sums, and a capital account's lines are summed
  into its parent's code.

Every view a contract publishes declares its **audience** in its
comment, one of two:

- **scoped**, `audience: scoped by <column>`: one row per record, each
  carrying in that column the circle that owns it, and, where a row is a
  person's, `and <column>` names the column that says whose. A report
  reads a scoped view only through its reader: the rows of the circles
  their mandates cover for `read` or for a power the slice's feat names
  in `cella.reading`, the row-level policies' own test, and the rows
  that are their own ([the port](../../../apps/org/core/feats/analytics/index.md#the-reader)).
  Every view that shows the rows of a record a circle owns is scoped, and
  so is a sum kept per record, as a bill's VAT by rate is. A view whose
  rows hang on the records of other feats, as core's field store's
  values do, adds `as read by <column>`, the column naming the feat
  keeping each row's record, a feat that plugs a socket for its kind
  (`cella.plug`): the report reads a row only where its reader reads that
  feat's records in the row's circle, by the test its records' own
  row-level policy takes, never by the circle alone. Only core's field
  store publishes one, `audience: scoped by circle as read by feat`.
- **shared**, `audience: shared by <columns>`: only sums and counts,
  grouped by the columns it names and no finer. It is the whole org's
  figure, read by every reader, and a report filters it by no field
  below that grain. It sums at its own top level, each key of its
  `GROUP BY` a column it shows and names, as `payslip.months` sums by
  `month`; or it shows the rows of a view that sums so, each key of that
  view's grouping shown and named; or the rows of a table no circle
  owns, a registry's, by the columns that key them,
  as `account.rubrics` shows the rubrics by `id`. The log's head, one
  row, names none: `audience: shared`.

A report's audience is the strictest of its parts: one that reads a
scoped view is scoped, whatever shared view it joins.

A shared view that sums a person's figure, their pay, time, capital,
work share or expenses, is **counted**: beside it the contract
publishes its contributions, `audience: contributions to <view>, read by
<feat>`, one row for each of the view's cells, each person and each
circle their rows are in, showing the columns the view is shared by,
`person`, commented personal, `circle`, the owning circle of their rows,
and, for each measure the view sums, a column of that measure's name,
what they put into it, never below zero: `payslip.months_contributions`
shows `minutes`, `gross`, `employee`, `employer` and `net`, as
`payslip.months` sums them. A column the view computes from its own
sums, as `project_timesheet.forecasts`' `burn` is from `spent`, has no
contribution of its own and is withheld with its row.

Beside its contributions a counted view's contract declares its
**floor**, in the same comment: `; floor <n> contributors, largest
<p>%, two <q>%`, the fewest contributors a cell of it may count, the most
of any one measure one of them may put in, and two of them, in percent.
It is the slice's default, the values its cells are released at where
the org's disclosure rule names none for the view
([open books](../../../apps/org/core/feats/circle/index.md#open-books)); the
disclosure study's defaults, 5, 50 % and 80 %, are every floor's today.
A measure that is a legally special category of a person's data, as
health under GDPR article 9 (a sick leave, a disability adjustment) or
a wage garnishment, is marked on its contributions' column, commented
`special: why`, and keeps its floor whatever the rule says: a cell
putting anything into it is released at the stricter of the rule's
values and the floor, never looser, so a motion loosens or removes every
floor but a special part's (the operator, 18 December). The other
exception binds by person: someone outside the electorate of the motion
that adopted the rule keeps each floor on their own figures until they
opt in themselves, so a cell holding a part of theirs is released at
the stricter of the rule's values and its floor
([open books](../../../apps/org/core/feats/circle/index.md#open-books)).

One privacy unit holds whichever feats a total draws on: the core
person, each contribution's `person`. A graft's counted view whose
figures are a feat's own, as `project_timesheet.months` sums
timesheet's minutes, says which contributions its cells draw on,
`; drawing on <contributions view>, …`, each of a feat it joins, and a
cell of it is released at the **strictest of their values** and its own:
the most contributors any of them asks, the smallest share, each value
read as the rule names it for that view or, where it names none, as
that view's floor. The values are tested once, on the released cell's
own contributors, those of the graft's contributions to it, never on each
input apart, so a person's minutes are held by timesheet's values
wherever they are summed. Only core's release check, the analytics port,
reads the contributions, their floors and their marks
([what is withheld](../../../apps/org/core/feats/analytics/index.md#what-is-withheld));
no report, page or graft does.
No report reads a contributions view: the port reads it to withhold a
cell of the view it counts from a reader who could not read every row in
it, where too few people are in the cell or one or two of them make most
of any one of its measures, by the disclosure values open books holds
([open books](../../../apps/org/core/feats/circle/index.md#open-books)). A
withheld cell is left out before any report sums it, so a total over
the view is the sum of the cells it shows, and no difference between
two reports is a withheld cell ([the port](../../../apps/org/core/feats/analytics/index.md#what-is-withheld)).
Two cells the port would release are checked on their difference as on
a cell: for each measure, where a cell of a counted view and one of a
related view, whose contributions are the same or draw on the same,
agree on every key they share and one's contributors are all among the
other's, the larger less the smaller is tested at the stricter of the
two's values, and the smaller is withheld where it fails, the larger
the reader's own or not, or the larger where the smaller is the
reader's own. So a month of
`project_timesheet.months` is never had from `timesheet.months` less
the other projects' (the operator, 18 December).
`payslip.months`, `timesheet.months` and `.entries`,
`project_timesheet.months`, `.forecasts` and `.burn`, `returns.parts`,
`account_membership_returns_transaction.credits`,
`account_membership_transaction.capital_months`, `expense_project.totals`
and `.spent` and `transaction.postings` are counted. A line on a member's capital
account is their own figure whether or not it names them, and only a
graft knows which accounts are held, so `transaction.postings` is
counted by every line, each by the person it names or by no one: a cell
holding a line that names no one reads only to a reader whose powers
over the journal cover its circle. The journal's sums by account,
`account_transaction.movements` and what the statements sum of it, are
not yet: whether the members' right to the accounts opens the books
whatever open books says is the operator's to rule.

`cella check feats` enforces this: `tools/sql-check.mjs` refuses in a
contract anything but views in the slice's own schema and comments on
them, a view, but a contributions view, that no `{ view:
'<schema>.<view>', published: true` in its slice's `server/api/`
declares, a `security_invoker` view, a view that declares no audience or
names a column it does not show, a scoped view that sums or whose
circle column is no record's owning circle, a scoped view that shows a
column saying whose a row is and does not name it, a shared view that
shows the rows of a record a circle owns or groups by a column it does
not name, a contributions view that counts no shared view of its
contract, or does not show and group by that view's columns, `person`
and `circle`, and show a column, by its name, for each measure that
view sums, a contributions view that declares no floor or one out of
its ranges (contributors a whole number from 1 to 200, each share from 0
to 100 and the two's no less than one's), that draws on itself or on a
view of no feat its graft joins, or marks `special` a column that is
no measure, an undeclared personal column, a
secured table's rows beyond
those above, a sum by whose a row is undeclared, a contract in
a core but the port's, and any grant to `cella_analytics` anywhere in the
tree. What a column is carries
through a slice's own views. Whether a shared view's grouping is a
record's own key, so that each of its sums is one record's, the check
cannot see: the slice classes such a view scoped, and review reads it.
Nor can it see whether a shared view sums a person's figure, and so is
counted: review reads that too.
A function a view calls runs as the role,
not as the view's owner, so one that reads a table fails the role and
one that asks who reads sees no one: a contract reads tables and plain
views, never a `security_invoker` view or a function over them, and
`cella migrate`'s read as the role, and the e2e scenario on Lanterne,
catch what the SQL check cannot see. That a declaration's columns are
its view's, it cannot see either: the e2e scenario `analytics-shell`
holds the catalog's views, but the contributions, to exactly the
published queries the shell's slices declare, each with the columns and
the personal columns it declares.

## Tests

SQL logic is tested in the database. pgTAP tests and Lanterne's
conformance suite, its cases and their expected verdicts, are gates
alongside `cella check`; neither is wired in yet. A slice is a feat or a
graft, or for its tests a library of the app's core that has them, as
`circle` does, migrated with the app's core alone; node tests come in
two kinds, placed by where they sit; a test
file anywhere else fails `cella test`:

- a **slice test** tests exactly one slice, from its package's `_tests/`.
  `cella test slice [NAME]` runs each slice's tests on a database migrated
  with the app's core and that slice's part of the tree alone (a feat's
  own tree; a graft's feats, its lower-order grafts and itself), unseeded,
  so a slice test cannot lean on a slice it does not own, and a package
  imports only what its manifest names. Its database is unbound
  (`cella.unbound`), since a slice test writes the rows it needs below
  the notary. A slice's test files run at once on its one database, so a
  test that writes rows another of its tests reads writes them inside a
  transaction it rolls back, and commits none. A slice that publishes an
  analytical contract is migrated so even with no test file, which
  applies its contract on its part alone and reads each view as
  `cella_analytics`, and so is every graft that holds SQL, so each is
  migrated with exactly its feats ([removing a feat](dependencies.md#removing-a-feat)).
  `cella test conformance [NAME]` runs, of each slice whose guards are
  rules, its conformance test alone ([conformance](record-changes.md#conformance)).
- an **e2e test** is a scenario across slices, from an app root's `_e2e/`.
  `cella test e2e [NAME]` runs each on a database migrated whole and
  seeded with Lanterne, through the handlers. A scenario reaches the
  slices whose packages it imports, itself or through the helpers beside
  it in `_e2e/`, and those a line `// covers: <slice> …` in its file
  names; `// covers: all` reaches every slice, as `analytics` reconciles
  the books across them, while `// covers: core` names the core's alone. An
  import of the shell's source reaches what the scenario calls there:
  the registry's `reacting`, the slices the scenario reaches and every
  slice whose `on` hooks a command of theirs, or of those hooks' own
  feats, as the installed slices declare them; `source`, `linking`,
  `queried` and the import feat's `imported`, the slice owning the
  collection, the slice, or the slice reading the kind its call names by
  a literal; a type, none. A scenario that takes the registry's whole
  list of slices, names one by a value no literal spells, or calls
  anything else of the shell's source still reaches every slice, and
  `cella test e2e --since` says which line made it so. A scenario that
  walks the slices one at a time says so in a line `// walks: <what>`:
  `collections`, each collection the slices own and each settings page
  they serve, as `a11y` scans each page the sidebar mounts, or `slices`,
  each slice, as `denial` reads each one's schema. It reaches each slice
  its walk takes, the owners of the collections and the settings pages
  or every slice of the tree, rather than all of them at once; taking
  the registry's whole list of slices to walk them, a collection's reads
  by its name (its columns, look and views, the extensions providing its
  fields, its item's and its offers' calls), or naming a collection by a
  value no literal spells where it walks the collections, or a slice or
  a kind where it walks the slices, is its walk. Under `--since` it takes, of its walk, only the slices the diff
  reaches, those sharing a feat with a slice it touches, their
  collections and their settings pages, which the run hands it as
  `CELLA_E2E_WALK` and `_e2e/walk.ts` reads; what belongs to no slice,
  the core's pages and what a scenario reads of the tree as one whole, it
  leaves out, since a diff touching the core reaches every slice. Its own
  file, a helper it imports, or any file outside a slice's package that
  the diff touches walks it whole, as a run without `--since` does, and
  a scenario walked whole runs with no `CELLA_E2E_WALK` at all, the run
  removing one the caller's shell exported, so no walk leaks in from
  outside the run; the CLI's tests hand a scenario's command, under a
  walk the caller exported, no walk, an empty walk and one naming a
  slice, and hold that the first runs with none and each other with what
  it was handed and no more. A
  scenario that reads the tree as one whole, where no item belongs to
  one slice, as `sidebar` reads the layout's order and `analytics`
  reconciles the books across the slices, walks nothing and still
  reaches every slice, and `reach.rs`'s test says why of each. A scenario that drives the shell, by a browser or through its
  server, names in its `covers` line the slices whose pages and calls it
  drives, since its imports do not say, or walks them; the feat check
  refuses a `covers` line naming a slice the tree lacks, a `walks` line
  naming neither `collections` nor `slices`, and a scenario driving the
  shell with neither. `cella test e2e --since <rev>` runs the scenarios the diff
  from where `<rev>` and the commit part reaches: one reaching a slice
  that shares a feat with a slice the diff touches, as a graft shares
  the feats it joins and a nested feat its parent, since a graft reacts
  to and guards its feats' commands; a scenario whose own file the diff
  changes, alone, and one importing a helper in `_e2e/` the diff changes,
  directly or through other helpers, while a removed scenario reaches
  none; and every scenario where the diff touches any other file outside
  a slice's package that a scenario may read: the app's core, the shell,
  the CLI, the notary, the fixtures, the tools, a file in `_e2e/` no
  scenario imports, a manifest, a lockfile or the flake. A markdown
  doc, the records, the research, the agents' settings, the site and the
  diagrams reach none, and so do a tool only a check runs, the feat, SQL
  and UI checks and the writes check, and a tools' test, since `cella
  check` judges the tree by them and no scenario runs them. `cella test
  --since <rev>` picks its other suites by the same diff: the slice
  tests of each slice sharing a feat with one the diff touches, and all
  of them where it touches a global file outside a slice's package, but
  a scenario's own file or an `_e2e/` helper, which reaches no slice
  test; the Rust tests of the guards, the notary and the CLI, the CLI's
  seed stories, the tools' tests and the pruned tree's where it touches
  what each reads, a check's tool and a tools' test reaching the tools'
  tests alone ([the CLI](../../../apps/org/core/shells/cli/index.md#commands)).
  A file the map places nowhere, neither a slice's, nor a global file,
  nor one no test reads, such as the forge's flows or a new top-level
  folder, reaches no suite and no scenario, and where the record below
  places it not either, the run names it a coverage gap, code or
  configuration no scenario tests, or inert, a doc or an asset, and says
  it again as a health line at its end, since the whole suite after
  merge is the backstop, never a reason to run it before. That map is static, read from the tree; the
  whole e2e, as the whole suite after merge runs it, also keeps what each
  scenario was seen to reach, the files its processes load or read and
  the slices whose tables it changed, whose commands it wrote and whose
  pages it opened, in a ref of cella's repository pushed to `origin`,
  keyed by the commit it observed, so every gate reads the same copy;
  `--since` reads the record of the nearest observed ancestor of the
  commit it gates, fetched from `origin`, names it, and runs a scenario
  the static map leaves out where that record says it reaches the diff,
  and says what the static map missed
  ([gates](../../../apps/org/core/shells/cli/index.md#gates)). A helper
  in `_e2e/` the diff removes that no scenario imports now reaches none:
  what imported it changed with it. So a change in one feat
  runs its slice tests and the scenarios reaching it, and nothing else;
  without `--since` every suite runs, as the whole suite after merge
  does. A diff reaching every scenario, as one touching the core does,
  runs the **smoke set** in their place: the scenarios a line `// tier:
  smoke` marks, a few together under five minutes on three workers on a
  quiet box, and 7 to 11 minutes, with their folds, on the one worker
  the box's load left each gates run in the week to 1 Jan 2027, since
  when a landing gate deals its scenarios across three workers whatever
  the load, and with them those whose own file the diff changes; the
  whole suite judges every scenario in every browser after merge and
  before a release, so CI stays fast and CD thorough
  ([gates](../../../apps/org/core/shells/cli/index.md#gates)). `cella check
  feats` refuses a feat no smoke scenario reaches by a slice it names,
  where a scenario reaching every slice by `covers: all` or the
  registry's whole list names none, so a change to the core still tries
  each feat before merge. The `fold` scenario is
  Lanterne's year: from its seed it writes a year through the handlers,
  every command the tree declares at least once, an admission, a close
  carrying its effects and one refusing one, invoices, a payroll, a
  period's close, the year's accounts and an erasure among them; it
  asserts that its log names every op `cella.fold` registers, failing on
  each it misses by name, and folds that log into a fresh database that
  matches every state table row for row. Every other scenario folds and
  compares its own logged writes after it runs, unless its file names
  staged state the log cannot reproduce. A scenario passes on every run
  in every browser it drives, or it is red: it waits on what the page
  shows, never on a guess at how long the page takes nor on a load
  event, which a navigation within the document does not fire in every
  browser, so an address the page's router sets is awaited as the
  address read in the page or the rows it draws, and a write it makes
  as what the page draws once the write settles, a comment as the
  comment its thread draws, never as text the page holds anywhere,
  which the field it was typed into still holds until it settles; a
  timeout that passes on a rerun is a fault, fixed in the scenario or
  in the page where it lies, never retried. A page error is the same
  fault: a navigation the page starts is awaited or handled where it
  starts, so one the next navigation abandons rejects nothing the page
  leaves unhandled. A page the person leaves, by a reload or a closed
  tab, is the one exception: an error the browser reports for the page
  being left, as WebKit does for a write the leave cuts off, is no
  fault, since nobody sees a page they have left; a scenario ignores the
  left page's errors alone, told apart by the document that threw them,
  and every error of the page it lands on, from its first script on, is
  still a fault.

Both run on the dev cluster (`cella db start`): a slice's tests on
`cella_test`, renewed for each slice, and a scenario on the database of
the worker that runs it, `cella_test_<w>`, renewed for each scenario.

The fold's **scale tier**, `cella test scale`, is a Rust test no other
target runs, since it takes hours at its size. A TEST-ONLY generator
grows Lanterne to ten thousand members over twenty years, about ten
million entries, written straight into a log the notary verifies,
each payload the one its handler logs: admissions by motion with their
votes and subscriptions, hires, time entries and their months, expenses,
purchases and sales, the payroll and the books' months. The tier folds
it with a checkpoint every ten thousand entries, then re-folds from
its latest checkpoint, ten thousand entries before the head. It says
the entries folded a second, a checkpoint's time from the kept hashes
and the state's hashed from scratch, the peak memory of the fold's
sessions beside the shared buffers, a tenth of the way and at the end,
the session that verifies the whole log among them, the re-fold's time,
the log's bytes an entry with its receipt and what its two databases
take on disk at its end; and it fails where the
peak at the end is more than 64 MB over the peak a tenth of the way,
where the re-fold takes more than thirty seconds, where the hashes the
fold kept differ from its rows hashed from scratch, or where the fold
runs under its floor, 1 300 entries a second.
The floor is four fifths of the rate the run at full size measured on
the box, 14 Nov 2026, rounded down to a hundred. That run grew 10 532 395
entries in 753 seconds, folded them at 1 661 entries a second, its
sessions at 61.5 MB a tenth of the way and 109.0 MB at the end, hashed
a checkpoint in 27.5 ms from the kept hashes and the state in 163.6
seconds from scratch, and re-folded from its latest checkpoint in 19.8
seconds; its log takes 1 765 bytes an entry with its receipt, and its
two databases 44.3 GB at the end, 4 208 bytes an entry; it took three
hours and twenty-four minutes, the whole log's two verifications about
forty minutes each. `cella test scale` reckons its disk from it, 54
entries a member a year at 4 500 bytes an entry, and refuses to start
where that would leave under 20 GB free on the cluster's disk, which
the lanes share, naming both figures. Before it reckons, it drops any
`cella_scale` and `cella_scale_fold` a run killed before its end left.
While it runs it reads, every ten seconds, the disk's free room and
what its two databases take, temporary tables among them, and stops
where the free room falls under 10 GB or the databases outgrow half as
much again as its estimate (`--floor-gb`, `--limit-mb` set them
otherwise), failing with both figures; and it drops
both databases when it ends, passed, failed or stopped so, unless it
passed and keeps them (`--keep`).
The forge's `scale` flow, `.corpus/flows/scale.toml`, runs the tier each
night over main's head on the box, at a tenth of its size
(`--members 1000`), about a million entries; its bounds are the same at
either size. The full size runs by hand, since it takes hours.
A month of the same generator runs with the cli's tests (`cella test
cli`), Lanterne grown to twenty members in it and folded into a fresh
database: each newcomer's subscription opens their capital account
under paid-up capital, the parent its payload names as its handler logs
it, so a payload the generator writes short of what a fold reads fails
on the change that makes it, not on the night after.
The fold test plants a receipt no verdict names, once before a
checkpoint's receipts and once after them, and one keeping an entry
past the head, as a log cut short leaves it; the verification resumed
from that checkpoint refuses each, and verifies again once they are
gone. The scale tier plants them in its re-folded scope, from its
latest checkpoint, and the notary's own tests on a log of two entries,
each a checkpoint.

Every feat and graft has a denial test, generated, which no slice opts
into or out of (`cella test e2e denial`, run by every `cella test`): on
the database migrated whole and seeded with Lanterne, so each table has
rows to deny, a person signed in who holds no mandate and is no member
reads every table, view and row-returning `SECURITY DEFINER` function
each slice makes, and sees no row but those it declares shared
([reading](graft-placement.md#reading)): a registry's, a policy's commented `shared`, a
view's or a function's declared `audience: shared`, and a view's that
reads as its reader through one of those, which the test names. Such a
view's rows pass only where each is owed to the share: every object it
reads, directly or through another view, is declared shared or itself
shows the person no row, proven on rows Lanterne seeds, so a view
joining a registry to a private table that shows the person a row of
it fails, naming the table, and so does one reading an object the
person cannot be shown to be denied, an empty table or a function the
test cannot call, until a row of it is seeded: the scenario saves a
report, which Lanterne seeds none of, so `report.listed` is proven on
the members' own reports. A function keyed by a secret shares nothing
with a view: the view supplies the key, so one reading it, directly or
through another view, fails naming the function. The test makes such
views over a registry, one joining a table no policy guards, one an
empty table, one calling a function keyed by a secret it supplies, one
reading the first and one reading a view that runs as its owner over
it, and fails unless each names what no share owes; and it passes one
joining a table whose every row is denied. A
function keyed by a secret is called with one no one holds and returns
nothing; one that runs as its owner and is declared neither fails. The
slices are read from the tree and their objects from the database, so a
slice added later is read with no file of its own, and the test fails a
slice whose schema the database lacks, unless its migrations drop it, a
retired graft's, and a schema no slice owns but the notary's, the
migrations' and core's. The analytics port's schema is read as a
slice's, and so are core's circles and its register of policies, which
show the person with no mandate no row, since they sit nowhere, but the
forms and their defaults, registries; and read as a member of the
scope, core's show every row
([circle](../../../apps/org/core/feats/circle/index.md#who-reads-the-structure)). A table or a view Lanterne leaves
empty denies nothing, and the test names it unproven rather than
passing it.

Every link table a graft declares has its own denial case, generated
from the graft's SQL, which no graft opts into or out of, and the test
fails a link table the database holds that no slice's SQL declares. On
a row of it Lanterne seeds, each record it names is placed in each
circle in turn, past the triggers as a fold writes a row, in a
transaction rolled back, to find where each person Lanterne seats reads
it; wherever the records lie, a person reads the table's row only where
they read every end, and `circle.linked` shows them the link where they
read any, so a reader of exactly one end, which some person must be,
sees the link from that end and its other end, which shows them no row,
only as Restricted. A link stands
when a record it names moves to another circle, and each read of it is
judged again against the circle the record holds now: each end whose
record some person reads in one circle and not in another is placed
where they read it, the other ends where they read them not and then
where they do, and moved where they read it no longer, and the table and
`circle.linked` are read as them before the move and after it. A record
that reads alike wherever it lies, as a pay run does by its own
policies, no move judges, and the case names its link so. A link table
Lanterne leaves empty, today `bill_transaction.posting`,
`membership_motion.replaced` and `returns_transaction.distribution`,
is named unproven.

Two scenarios prove that a write waiting on its signer keeps no one
else waiting ([the shell](the-shell.md)), through the built shell as
`cella serve` runs it, its sign-in page offering the fixture members
(`cella test e2e crowd`): ten people start a signed
write at once and sign it through their devices only once all ten
wait, and every one settles while another person keeps loading
collection pages, each answered within three seconds; and a member
starts three writes and abandons them unsigned, while other people's
writes settle and their pages load within the same bound, the
abandoned runs fail as their patience runs out, leaving nothing
written, and the member's places are free again. The scenarios drive
the shell's server as a device does, posting what the browser posts;
in each of the three browsers in turn, one of the ten instead renames
themselves on their own page, signed by the browser's own key, and
their write settles while the other nine wait, and the abandoning
member, once their three runs wait, starts a fourth on their page,
which shows it failed with the cap's reason, as any failed write
shows.

One scenario proves that a write commits whole, its decision with all
its effects or none of them (`cella test e2e effects`), through the
built shell, started with a TEST-ONLY preload the scenario alone loads
(`_e2e/crash.ts`, by `node --import`, never by `cella serve`), which
kills the server the moment the notary answers an entry of the op it
names: between a passing close's verdict and the commands it carries,
and between an admission and the subscription it requires. After each,
the log verifies and holds neither the close nor any effect of it, the
motion is still open, and closing it again commits the close with every
effect, its closer's browser asked for one signature. A carried
suspension of a member already suspended is forgone with its reason
while the close and the motion's other effect stand; an admission whose
subscription the terms adopted since its proposal refuse is forgone
with it, both listed as forgone under the close in the outcome its post
returns, and no one is left admitted without their capital. The
notary's half runs as the app's role (`cella test e2e notarised`): an
effect citing no entry, an entry another transaction appended, or an
entry `cella.follows` does not let its op follow, or appended with no
write begun, is refused, nothing committed and no number used.
