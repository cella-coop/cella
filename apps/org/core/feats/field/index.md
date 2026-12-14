+++
title = "Field"
updated = 2026-12-14
+++

Core's field store and field engine: custom fields on every record that
wants them. A custom field is an extra field on the records of one
kind, one of core's types, defined by people in a circle and kept here,
its values tied to each record by its Ref. A feat whose records take
custom fields declares a field socket in its models, the types its
records accept and which of its own powers sets a value on them; field's
own command sets it, and the engine draws every field of every socket
the same way ([custom fields](../../../../../_corpus/doc/architecture.md#custom-fields)).

## Types

Core's field types, and no others: `text`, `number`, `money`, `date`
and `ref` (`types`, `shared/models/field.ts`). A value is held as JSON,
as its type says (`field.fits`):

| Type | A value | Drawn as |
|---|---|---|
| `text` | a string of at most 2000 characters, not blank | its text |
| `number` | a JSON number | the number |
| `money` | `{ "amount": <minor units>, "currency": "<ISO 4217>" }`, the amount whole, in cents for euros | the sum in its currency; typed in its major units, with its code after it or in euros |
| `date` | a day, `YYYY-MM-DD` | the day |
| `ref` | a Ref, `<kind>/<id>` | *accepted*: resolved as the viewer, as Linked from resolves; no socket names it yet |

## Entities

| Entity | Fields | Notes |
|---|---|---|
| field | `id`, `circle`, `kind`, `name`, `type`, `definer`, `defined` | `id` is `fd-0001` and up; `kind` the kind of record it is on, as a Ref names it, `tasks`; `circle` the circle whose records of that kind show it, as text: field migrates before the circles and, a core feat, names none of them; its name is unique among its kind's in its circle |
| value | `field`, `record`, `circle`, `value` | one per field and record; `record` the record's Ref, `tasks/t-1001`; `circle` the record's; `value` JSON of its field's type |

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
judges ([attachments](../../../../../_corpus/doc/architecture.md#attachments)).
The feat keeping the record writes no fill command, guard or fold of
its own. It is confluent: a value is a register, the last writer wins.
Its guard, `field.fills`, refuses a fill on a record of a kind that
plugs no field socket, and, by `field.unfit(filled, record, circle)`,
one the write did not make on that record in its circle, of a field not
defined on the record's kind in its circle, or of a value not of its
type. The handler reads the record's circle from its feat's holder
(`cella.host`) and refuses a record there is not before it fills. Its
handlers reach the database only through its port, `Fields`
(`server/ports/`), whose one driver is Postgres's
(`server/drivers/pg/fields.ts`), and its `./api` binds each write to
it, so a caller never sees the port.

Each command takes a list of items and answers `Called`: what applied,
each refused item by its place with its reason and fix, and the entry
that logged the call
([plural calls](../../../../../_corpus/doc/architecture.md#plural-calls)).
A define declares `atomic: false`, each field its own; a fill leaves it
to its caller, `atomic: 'caller'`, so the fields a caller sets on
records at once stand or fall together where it asks, and all or
nothing where it does not say. A call of one is the entry it always
was. Their api functions are `define` and `fillValue`, the names
`tools/calls.mjs` gives their ops, and `fill` is the same function as
`fillValue`, by the name a host feat serves on its page. Field is listed
in `tools/calls.mjs`, so `feat-check` refuses a command of it whose
function takes one item or answers one write's outcome.

## Reads

A field and its values are read behind the read of the record they are
on, as a Ref and an attachment are (the operator, 7 Dec: "Behind the
record's own read"): one rule, and no read power of their own.
`field.field` and `field.value` grant the app no select; it reads them
only through one function that runs as its owner, commented with its
audience: `field.fields(record, circle)`, the fields defined on the
record's kind in its circle, in the order they were defined, each with
its value on that record or null. The feat's read of one record calls it
only once that read has found the record as the viewer, with the circle
it read, as task's page does; a record the viewer cannot read has no
fields to them. `_e2e/custom-fields.test.ts` (`cella test e2e
custom-fields`) shows a viewer who cannot read a task reads neither the
task nor its fields.

## Engine

Core's field engine is `properties(fields, write)` in field's models:
every field of a record as a property of its page, under the record's
own, its value drawn by its type, and edited in the property's popover,
text, a number, a sum or a day, posted to `field:value:fill` by the
page's action named `write`, with the field it fills. A feat with a
socket adds them to its page's properties; a field defined since shows there at once, with
no value. Its form `Define` (`./bindings`) defines a field on the
page's kind, offering the types its socket accepts. *accepted*: list
columns, filters, sorts and analytics over custom fields, and field
plugs, a slice's own values keyed by the record's Ref, drawn the same
way.

## Folds

`field.fold_define(entry)` folds a define as its entry names it, by the
entry's actor and day, and `field.fold_fill(entry)` a fill, setting or
clearing the value its entry names by `field.fold_filling(payload)`
([folds](../../../../../_corpus/doc/architecture.md#folds)).

## Schema

`field` (`server/drivers/pg/`): `field.field`, numbered from `field.number`;
`field.value`; `field.socket`, a registry of the plugged kinds;
`field.types()`, `field.fits`, `field.unfit`,
`field.defines`, `field.lets_fields`, `field.fills`, `field.fields`,
`field.fold_define`, `field.fold_filling`, `field.fold_fill`. A feat's
and a graft's SQL may reference `field.*` as they reference `blob.*`
([SQL](../../../../../_corpus/doc/architecture.md#sql)), a feat to plug
its socket; only field's own code writes its tables.

## Tests

`_tests/field.test.ts` (`cella test slice field`): each type's
values, fitting and not; what `field.defines`, `field.fills` and
`field.unfit` refuse, a define on a kind no socket plugs and one of a
type its kind's socket does not accept among them; a value set, replaced and cleared; the app reads
no field and no value but through `field.fields`; and how a define and
a fill fold. `_tests/conformance.test.ts` holds the WHENs of
`field.defines` and `field.fills` equal to its rules compiled.

## Lanterne

None of its own: Lanterne defines no custom field. The e2e scenario
defines Web's estimate on its tasks.
