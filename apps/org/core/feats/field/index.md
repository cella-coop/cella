+++
title = "Field"
updated = 2026-12-24
+++

Core's field store and field engine: custom fields on every record that
wants them. A custom field is an extra field on the records of one
kind, one of core's types, defined by people in a circle and kept here,
its values tied to each record by its Ref. A feat whose records take
custom fields declares a field socket in its models, the types its
records accept and which of its own powers sets a value on them; field's
own command sets it, and the engine draws every field of every socket
the same way ([custom fields](../../../../../_corpus/doc/architecture/plugins.md#custom-fields)).

## Types

Core's field types, and no others: `text`, `number`, `money`, `date`
and `ref` (`types`, `shared/models/field.ts`). A value is held as JSON,
as its type says (`field.fits`):

| Type | A value | Drawn as |
|---|---|---|
| `text` | a string of at most 2000 characters, not blank | its text |
| `number` | a JSON number | the number |
| `money` | `{ "amount": <minor units>, "currency": "<ISO 4217>" }`, the amount whole, in cents for euros | the sum in its currency; typed in its major units, with its code after it or in euros, and read into its minor units by core's `minor`, past its currency's decimals kept as typed for the guard to refuse |
| `date` | a day, `YYYY-MM-DD` | the day |
| `ref` | a Ref, `<kind>/<id>` | *accepted*: resolved as the viewer, as Linked from resolves; no socket names it yet |

## Entities

| Entity | Fields | Notes |
|---|---|---|
| field | `id`, `circle`, `kind`, `name`, `type`, `definer`, `defined` | `id` is `fd-0001` and up; `kind` the kind of record it is on, as a Ref names it, `tasks`; `circle` the circle whose records of that kind show it, as text: field migrates before the circles and, a core feat, names none of them; its name is unique among its kind's in its circle |
| value | `field`, `record`, `circle`, `value` | one per field and record; `record` the record's Ref, `tasks/t-1001`; `circle` the record's at the fill, which decides no read of the value; `value` JSON of its field's type |

A value is a register: a fill sets it, the last writer wins, and a fill
of null clears it. A field's value is the coop's, never a person's
personal data: a field holds no personal value, and a feat whose
records are people offers no socket until the vault holds them.

## Field socket

A feat's records take custom fields through a **field socket**, one
`fields(kind, types, power)` in its models (`shared/models/fields.ts`),
naming the kind its records are named by, the types they accept, each
one of core's, and which of its own powers covers setting a value on
them. Its SQL plugs the same socket, as itself, by
`field.lets_fields(kind, types, power, holder, owner)`, `types` the same
list of core types, `holder` a function of its own schema, `(id text)
RETURNS jsonb`, giving a record's owning circle, null for none there
is; `cella.plug` keeps its power and holder, as it keeps an attachments
socket's, and field keeps each plugged kind with the types it accepts
(`field.socket`). `feat-check` refuses a socket naming a type not
core's, its types other than as a list of words, another feat's power
or none, one its SQL does not plug, a plug whose types are not its
models' types, and a plug its models declare as no socket
(`tools/fields.mjs`). Task's is the first:
`fields('tasks', ['text', 'number', 'money', 'date'], 'edit-task')`.

## Writes

Defining a field is a core admin power. `field:field:define` is field's
own command: whoever holds `arrange-features` over a circle, the power
its features, its icon and its views are arranged under, defines a
field on a kind of its records, by its name and type, from a record's
page.
It is confluent, a fact: each define adds a field of its own id. Its
guard, `field.defines`, refuses a define naming no circle, a kind no
Ref could name, a kind no field socket plugs (people's records, until
the vault holds them), a blank name or one longer than 80 characters, a
type not core's, and a type its kind's socket does not accept, `ref` on
a task. It reads the kind and its types from `field.socket`, so a
define the form never offers is refused on the write path too, and its
refusal names the types the kind accepts. Two fields of one name may stand, since each define
adds its own, so a define never waits on another.

`field:value:fill` is field's own command too, the field socket's
(`cella.lets_socket('fields', 'field:value:fill', 'field')`): it sets a
field's value on a record, by the record's Ref, and a value of null
clears it. It declares no power of its own but the check `host`: it is
allowed to whoever holds the power the record's feat names in its
socket over the record's circle, as the feat's holder finds it, which
circle-person's guard on every socket's command, `circle_person.hosted`,
judges ([attachments](../../../../../_corpus/doc/architecture/plugins.md#attachments)).
The feat keeping the record writes no fill command, guard or fold of
its own. It is confluent: a value is a register, the last writer wins.
Its guard, `field.fills`, refuses a fill on a record of a kind that
plugs no field socket, one the write did not make on that record in
its circle, of a field not defined on the record's kind in its circle,
and of a value not of its type. The handler reads the record's circle from its feat's holder
(`cella.host`) and refuses a record there is not before it fills.

Each command takes a list of items and answers `Called`: what applied,
each refused item by its place with its reason and fix, and the entry
that logged the call
([plural calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).
A define declares `atomic: false`, each field its own; a fill leaves it
to its caller, `atomic: 'caller'`, so the fields a caller sets on
records at once stand or fall together where it asks, and all or
nothing where it does not say. A call of one is the entry it always
was. Their api functions are `define` and `fillValue`, the names
`tools/calls.mjs` gives their ops, and `fill` is the same function as
`fillValue`, by the name a host feat serves on its page. Field is held
by `tools/calls.mjs`, so `feat-check` refuses a command of it whose
function takes one item or answers one write's outcome.

A fill's form, which a host feat's page posts and `filled` reads,
declares its fields beside its reader, `filling`, which the host's
fill action declares as its own
([rest](../../../../../_corpus/doc/architecture/shells.md#rest)): its `field`
and its `type`, one of core's field types, each required, and the
`value` typed. Field mounts no form of its own, and is held by
`tools/forms.mjs` for what `filled` reads.

## Handlers

A define and a fill each write by load, decide, evolve and append
([handlers](../../../../../_corpus/doc/architecture/code.md#handlers)),
inside the notary's transaction `write` opens
(`server/handlers/field.ts`):

- **A define** loads no field: a field is new. The load reserves its
  number from `field.number` and reads the write's verdict date and the
  field socket of the kind it names. It reads the command as the domain
  event its entry will be (`event`), the field defined by the actor on
  the verdict date, and evolves the field from none. What evolve leaves
  breaking what `field.field` holds, a circle, a kind as a Ref names it,
  a name of at most 80 characters and a type of core's, is refused
  before anything is written, in the words of the rule it breaks
  (`breaks`), and
  field's rules judge the rest (`decide`, `shared/models/rules.ts`): a
  kind no socket plugs is refused in the rule's words. The append
  inserts the field under the number the load reserved.
- **A fill** loads the record's circle from its feat's holder
  (`cella.host`), first as its filler reads the record, before the
  write's transaction, under every row-level policy they read by, then
  again inside it, and refuses a record of a kind that takes no custom
  fields, or none there is, or one its filler cannot read, before
  anything is filled, in the same words, so a refusal never tells that a
  record exists. Inside it,
  `filling` reserves the fill's number from `field.filled`, reads the
  command as the domain event its entry will be, evolves the fill from
  none and appends it; the field's key refuses a field there is not.

The guards, `field.defines` and `field.fills`, still judge each write as
the notary settles it, the authority: the type a kind's socket accepts
and whether a fill is one of the record's and fits its field, `sqlOnly`
in its rules, are theirs alone. Each guard says its rule's words, its
reason and its fix with the values it read, a kind, the types its
socket accepts, a field, a circle and a type, so a refusal reads the
same in the preview and from the notary: `fd-0001 holds a number. Give
it one.` A fill a handler refuses before anything is filled says the
words of `field.fills`' first rule. Neither command loads a field or a fill before it, since
each adds a row of its own id, so neither checks a version.

The handlers reach the database only through one port, `Fields`
(`server/ports/`), opened on the filler's connection for a fill's load
and on the write's transaction for the rest: `claim` reserves
a field's number with the verdict date and its kind's socket, `define`
inserts the field evolve made, `host` reads a record's circle,
`reserve` a fill's number, and `fill` inserts the fill evolve made. Its
one driver is Postgres's (`server/drivers/pg/fields.ts`), and its
`./api` binds each write to it, so a caller never sees the port.

## Reads

A field and its values are read behind the read of the record they are
on, as a Ref and an attachment are (the operator, 7 Dec: "Behind the
record's own read"): one rule, and no read power of their own.
`field.field` and `field.value` grant the app no select; it reads them
only through functions that run as their owner, each commented with its
audience, and every one judges the record's own read itself, whatever
its caller names. Each takes Refs or a kind, never a circle: it finds a
record's circle now by its kind's holder, the function its feat's plug
names (`cella.host`, by `field.read_in`), and serves the record's fields
and values only where the reader reads that feat's records in that
circle (`field.reads`), by the test those records' own row-level policy
takes: a mandate for `read` whose scope covers the circle, or a power
the feat names as reading its records there (`cella.reading`,
`cella.circles`), each asked of the reader, never of `cella.writing()`,
true inside every signed write. What the shell or a feat's page passes narrows what
they read and never widens it, so a record the reader cannot read lends
no field and no value, whoever calls and whatever they name.

A record's page reads `field.fields(record)`, the fields defined on the
record's kind in its circle, in the order they were defined, each with
its value on that record or null; task's page calls it once its read
has found the task. `_e2e/custom-fields.test.ts` (`cella test e2e
custom-fields`) shows a viewer who cannot read a task reads neither the
task nor its fields.

A collection reads them the same way. `field.defined(kind)` gives the
fields defined on a kind, in the order they were defined, each with its
circle, each only in a circle where the reader reads the kind's records;
and `field.valued(records)` the values on the records some Refs name, by
record and then by field, a record holding none, or one the reader does
not read, left out. The shell asks `defined` of the collection's kind
and `valued` of the rows a page's read returned.
`_e2e/denial.test.ts` (`cella test e2e denial`) holds a reader of Web's
tasks alone, connected as the app, calling all three directly with a
Brand task's Ref, and reading no field and no value of it.

## Engine

Core's field engine is `properties(fields, write)` in field's models:
every field of a record as a property of its page, under the record's
own, its value drawn by its type, and edited in the property's popover,
text, a number, a sum or a day, posted to `field:value:fill` by the
page's action named `write`, with the field it fills. A feat with a
socket adds them to its page's properties; a field defined since shows there at once, with
no value. Its form `Define`, which field offers in its `./bindings` as the plug
`define` and a feat draws as its `offer`, defines a field on the
page's kind, offering the types its socket accepts.

Over a collection, the engine is `columns(listed)` in field's models:
every collection whose kind a field socket plugs, its slice naming that
kind as its collection's `fields`, as task's tasks do, takes the fields
defined on that kind in the circles its reader reads its records in as fields of its own,
each a column under the field's id, `fd-0001`, drawn by its type, text,
a number, a sum in its currency or a day, after the collection's own.
The View panel's Fields offers each, and a table draws it as a column
once a view shows it: its table hides every custom field until then,
and a saved view, or an address, keeps one shown by its id, as any
field. Each row a page draws carries its values under their ids, read
by `field.valued` only where the reader reads each row's record. A custom field
filters, groups and orders as any field of its type: + Filter offers a
date and one holding a handful of values, but a sum, whose amount and
currency go together; Group by a text field of few values and a date by
its month; and Order by any of them, a sum by its amount, a row with no
value last either way. Each is kept, ordered and paged in SQL with the
rows, its condition in the address as any field's, `where=[{"field":
"fd-0001","is":["3"]}]`, and a row with no value in None. Where a read
keeps, orders, groups or counts by one, `valuing(kind)` in field's api
gives its source the SQL that merges each row's values over it,
`field.valued` asked of that one row's record, run only on the rows the
owner's select returned as the viewer; a read naming none reads the
values of the rows a page draws alone. Analytics read
them through field's analytical contract
([below](#analytical-contract)). *accepted*: field plugs, a slice's own
values keyed by the record's Ref, drawn the same way.

## Analytical contract

Field publishes one view of its values, `field.values`
(`server/drivers/pg/analytics.sql`), declared once among its calls as a
published query, `values` (`server/api/contract.ts`), which the
analytics shell reads and the web shell serves through the port
([analytical
contracts](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts)).
Each row is one field's value on one record, its newest fill's, a value
cleared leaving no row:

| Column | |
|---|---|
| `field`, `name`, `type` | the field's id, name and type |
| `ref`, `kind`, `record` | the record's Ref, `tasks/t-1001`, its kind, `tasks`, and its id, `t-1001`, by which a report joins it to its feat's own views, as `task.tasks` by `id` |
| `feat` | the feat keeping the record, which plugged its kind's field socket (`cella.plug`) |
| `circle` | the record's circle now, as its feat's holder finds it (`field.circled`) |
| `text`, `number`, `amount`, `currency`, `day` | the value, in the column of its type, the others null: a text, a number, a sum in minor units in its currency, `money: currency`, and a day |

It shows a value only where its reader reads the record it is on, judged
by the record's own read, never by the circle alone: its audience is
`scoped by circle as read by feat`, so the port reads a row only where
the circles its reader reads `feat`'s records in, by the test those
records' row-level policy takes (`circle.reads`), hold the row's circle
([the reader](../analytics/index.md#the-reader)). A reader who reads no
task of Web's reads no value of one, whatever they read of field.

A value reads wherever its record reads now. The circle kept with a
value at its fill is never what decides who reads it: the view asks the
record's own feat for its circle, `field.circled(ref)`, which calls the
holder its kind's plug names (`cella.host`), so a record that moves
circle takes its values with it, read by whoever reads it in its new
circle and by no one who read it only in its old one, as a link binding
a record that moves circle stands and each read is judged again as its
reader ([permission
propagation](../../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
A value of a record its feat no longer holds shows no row. A value
moves with its record whichever circle defined its field, though the
record's page and its collection draw only the fields of the circle it
is in. `field.circled` runs as its owner, since the analytics role reads
no feat's table, and answers a circle alone, and only for a record
holding a value. No app connection may call it: `cella migrate` grants
it to the analytics role alone, as it grants the view that calls it, so
no reader learns the circle of a record their read hides. The
app reads no value through the view: only `cella_analytics` is granted
it, and the web shell serves it as a report for the session's reader.

Neither write needs a page's `intends` ([immediate
intent](../../../../../_corpus/doc/architecture/code.md#immediate-intent)): a
fill is a property's, whose popover holds the value it sets and shows
it at once through the kit, back to the value last read where it is
refused; and a define is a create, a field numbered by the server that
no page shows before it stands, so `Define` shows once it settles, as
a New form does, its button pending as any write's is and a refusal
said beside it.

## Folds

`field.fold_define(entry)` folds a define as its entry names it, by the
entry's actor and day, and `field.fold_fill(entry)` a fill, setting or
clearing the value its entry names by `field.fold_filling(payload)`
([folds](../../../../../_corpus/doc/architecture/commands.md#folds)).

Its evolve (`shared/models/evolve.ts`: `event`, `evolve`, `carried`,
`replay`) makes the fields and fills from their domain events as these
folds do: a field defined under the id its entry names, by the entry's
actor on its day, and each fill under the id its entry names, a value
of null clearing its field on the record. A field never changes once
defined and a fill is never changed, the next one replacing it, and no
erasure takes from either, since neither holds a personal value. It
refuses a define breaking what `field.field`'s checks hold, a field or
a fill made twice, and a fill of a field no define made, as the table's
checks and keys refuse them. It replays a log from the fields and fills
its founding carried, a value carried as its text, each event upcast
from the version its entry was written at, as the notary stamped it
(`$v`), to the latest before evolve sees it: `defined` and `filled`
are each at v1, registered by `cella.lets_version` in
`002-fill.sql` and fingerprinted in `apps/org/events.json` ([domain
events over
time](../../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `field.field` and `field.value`, row
for row, every column ([replay
equality](../../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Schema

`field` (`server/drivers/pg/`): `field.field`, numbered from `field.number`;
`field.value`; `field.socket`, a registry of the plugged kinds;
`field.types()`, `field.fits`,
`field.defines`, `field.lets_fields`, `field.circled`, `field.fills`,
`field.fields`, `field.defined`, `field.valued`, `field.reads`, `field.read_in`,
`field.fold_define`, `field.fold_filling`, `field.fold_fill`; and its
analytical contract, `field.values`. A feat's
and a graft's SQL may reference `field.*` as they reference `blob.*`
([SQL](../../../../../_corpus/doc/architecture/sql.md)), a feat to plug
its socket; only field's own code writes its tables.

## Tests

`_tests/field.test.ts` (`cella test slice field`): each type's
values, fitting and not; what `field.defines` and `field.fills`
refuse, in their rules' words, a define on a kind no socket plugs and
one of a type its kind's socket does not accept among them; a value set, replaced and cleared; the app reads
no field and no value but through `field.fields`, `field.defined` and
`field.valued`, each serving a record's only in the circle its holder
finds it in now and only to a reader of it there, none to the app's role
signed in as no one, and none taking a circle from its caller; the
columns `columns` makes of them; that the app may not call
`field.circled`; that `field.values` reads each value in
its record's circle now, by its feat's holder, a record no longer held
showing none; and how a define and
a fill fold. `_tests/evolve.test.ts` folds a fixture log by the SQL
folds and replays it by evolve, and finds the same rows, a value set,
replaced and cleared; it holds that evolve refuses what the table's
checks and keys refuse, that a define breaking them is refused in its
rules' words, and that replay starts from what the founding
carried. `_tests/conformance.test.ts` holds the WHENs of
`field.defines` and `field.fills` equal to its rules compiled and their
THENs to its rules' words, and
replays a fixture log holding each of its domain events at every
version through its upcaster chain into evolve.

`_e2e/custom-fields.test.ts` in the web shell (`cella test e2e
custom-fields`) defines and fills them from a task's page, draws them as
the tasks table's columns, filters the tasks by Web's estimate, orders
them by it both ways, a longer page continuing the order, groups them
by a text field and by a day's month, and holds that a viewer who cannot
read a task finds it in no group and no count.
`_e2e/analytics-shell.test.ts` (`cella test e2e analytics-shell`) reads
Web's estimate in the analytics shell joined to its tasks, and
`_e2e/denial.test.ts` (`cella test e2e denial`) holds that a reader who
cannot read a task reads no value of it, neither through the view nor
in the analytics shell, and that once a filled task moves circle, the
reader of its new circle reads its value there and the reader of its
old one no longer does, and no app connection may call `field.circled`.

## Lanterne

None of its own: Lanterne defines no custom field. The e2e scenario
defines Web's estimate on its tasks.
