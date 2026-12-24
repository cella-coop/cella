+++
title = "Bill"
updated = 2026-12-24
+++

What the coop is billed: a supplier's bill recorded as it came, with its
lines, its VAT by rate and its due date; approved by someone with the
power to, within their mandate's limit; and paid from the bank. A bill
names its supplier as text; what it charges and pays in the books is the
`bill-transaction` graft's.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| bill | `id`, `supplier`, `reference`, `issued`, `due`, `label`, `category`, `currency`, `lines[]`, `net`, `vat?`, `total`, `status`, `recorded`, `recorder`, `approved?`, `approver?`, `paid?` | `id` is `bi-0001` and up, its number four digits or more, so `bi-10000` follows `bi-9999`, in every list too, which orders ids by their number, never as text; `reference` is the supplier's own number for it; `category` the account of class 6 it is charged to; `currency` the bill's, the coop's base unless it says otherwise, its amounts and its lines' in that currency's minor units, and the entries recording, approving and paying it carry it |
| line | `description`, `quantity`, `unit_price`, `amount`, `vat_rate`, `stacked[]` | `amount` = quantity × unit price, as an invoice's line; `vat_rate` its VAT's rate and `stacked` each levy its jurisdiction stacks on it, as an invoice's ([stacked taxes](../invoice/index.md#stacked-taxes)) |

A bill's lines, their amounts and their VAT are counted as an invoice's
are, by the [VAT core library](../../core/libs/vat/index.md): the two feats
share the arithmetic, never each other.

## Lifecycle

```mermaid
stateDiagram-v2
  direction LR
  recorded --> approved: approve
  approved --> paid: pay
```

Any other move is refused, whatever writes it, and a bill's figures and
lines never change once recorded: a bill recorded wrong is the
supplier's to correct with a credit note, which is not built. `overdue`
is not a state: it is read from `due` on a bill not yet paid.

Its statuses and moves are its lifecycle, declared once in its models
(`shared/models/status.ts`, [lifecycles](../../../../_corpus/doc/architecture/record-changes.md#lifecycles)):
approve and pay each move it, on its day, and give the rule that the
write leaves it in the status it moves to, among its rules. Its evolve
(`shared/models/evolve.ts`) moves a bill by the lifecycle's step, and keeps
who approved it; it replays a log from the bills its founding carried,
each event upcast from the version its entry was written at, as the
notary stamped it (`$v`), to the latest before evolve sees it ([domain
events over time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `bill.bill`, row for row
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)). Its conformance test holds `bill.bill`'s CHECK and its
trigger's moves to the lifecycle's SQL as written, and `bill.bill` as
installed to the lifecycle, every pair of statuses inserted and moved
in Postgres. `cella check feats` holds its states equal to
that CHECK too, and the UI
kit draws as the `status` kind
([statuses](../../core/libs/ui/index.md#statuses)): recorded unstarted,
approved started, paid completed; a bill's standing is drawn so, but
overdue, a warning beside them.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/bill/record` | confluent | each item alone | a bill is a fact from a supplier; the same one recorded twice merges |
| `POST /api/bill/approve` | ordered | all or nothing | decides the bill once, within the approver's limit |
| `POST /api/bill/pay` | ordered | all or nothing | money leaves the bank, once |

- **record** writes the bill and its lines, its amounts computed in SQL
  from the lines. The same supplier's reference recorded again merges
  into the bill already recorded and returns `merged`.
- **approve** approves a recorded bill on the verdict date, for its
  total, by someone other than who recorded it.
- **pay** pays an approved bill on the verdict date, for its total.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a record of several bills applies each one
its rules let stand, an approval or a payment of several applies all
or none, and a body's save is all or nothing, one body at a time. A
call of several is one entry, signed once; a call of one is the entry
it always was.

Approving charges the bill to the books, and paying pays it from the
bank, so the writes the shell serves are the `bill-transaction` graft's,
over this feat's `approving` and `paying` specs.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `bill:bill:approve` and `bill:bill:pay`.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| record | `record-bill` | Julien, as finance |
| approve | `approve-bill`, within the mandate's limit for the bill's total | Camille, as manager, up to 5 000 € a bill |
| pay | `pay-supplier`, within the mandate's limit for the bill's total | Julien, as finance, up to 3 000 € |

`002-powers.sql` registers them in `cella.power`; the membership
feat checks the power and the limit.

## Invariants

- `total` = `net` + `vat`; `net` is the sum of the lines' amounts and
  `vat` the sum of their VAT, none where it is nothing;
- a bill moves only along its lifecycle, approved and paid once;
- its figures and lines never change once recorded;
- one bill per supplier and reference;
- it is approved by someone other than its recorder, for its whole total,
  and paid for its whole total.

What it does not own: what it charges and pays in the books
(`bill-transaction`), and the supplier as a record of its own, which
waits on a contact feat.

## Schema

`bill` (`server/drivers/pg/`):

- `bill.bill`, numbered from `bill.number`, which a refused write may
  leave a gap in, since a bill's number is the coop's handle on it and
  not a legal series as an invoice's is: as recorded, the supplier,
  its reference, the date it bears (`issued`), `due` (thirty days after
  it when the supplier names none), the label, the category, `net`, `vat`
  and `total` as `cella.amount` (a NULL `vat` is a bill without VAT),
  unique by supplier and reference; `status`, `recorded` and `recorder`,
  then `approved` and `approver`, then `paid`.
- `bill.line`: description, quantity (exact decimal), unit price, amount
  (`cella.line_amount`) and VAT rate, a percent with up to three decimals,
  read out with two where it has no third, `20.00`, and its three where
  it has, `8.875` (`bill.percent`).
- `bill.stacked`: each levy stacked on a line's VAT, its key, never
  `vat`, and its rate in percent, one row per line and levy, kept with
  its line.
- `bill.taxed`: each bill's tax by levy and rate, the net of its lines
  at the rate and the tax on it in cents (`cella.line_vat`), the VAT,
  `vat`, and each levy stacked on it, adding up to the bill's `vat`. It reads as its reader, so it shows only the records its reader reads.

Triggers raise SQLSTATE `09000`: a deferred one checks that the lines add
up to the net and the VAT; `bill.moves` keeps the lifecycle, a bill's
figures and its lines. The app role may select, insert and update; the
guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`bill.bill.circle` is the circle whose purchase the bill is, which its
record names; its lines are in its circle, which `bill.in_its_circle`
copies into each as it is made, and a line made in the statement that
makes its bill names it itself.

`bill:bill:approve` and `bill:bill:pay` judge their power over the
bill's own circle, read by `bill.owning(jsonb)`, the one the body's
save registers, never over a circle their payload names
(`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Body

A bill keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `bill:body:save` (`server/drivers/pg/006-body.sql`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`bill.legible`), and `based` refuses one that did not merge the body it replaces.

`bill.moves` leaves the body free: it fires on an update of a bill that sets any column but the body (`BEFORE UPDATE OF`), not by the values it changes, so a save of the body alone passes once the record is fixed and when repeated, one that sets another column beside it is refused as that column alone is, and approving or paying a bill again, which sets the status it holds, is refused as already done. `_tests/body.test.ts` holds that every column but the body fires it.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, and is refused with another column beside it.

## Guards

- `bill.records`, on `bill:bill:record`: the bill was recorded on the
  verdict date by the actor, unless it merged into one recorded before.
- `bill.approves`, on `bill:bill:approve`: approved by this write on the
  verdict date, by the actor and not by its recorder, for the total the
  payload names, which the mandate's limit caps.
- `bill.pays`, on `bill:bill:pay`: paid by this write on the verdict
  date, for the total the payload names.

An approval or a payment of a bill not there is refused by its handler
before its payload is built, in its guard's words: `no bill <id>. Name
a bill the coop holds.`

Each guard's conditions are bill's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order; a merge into a bill recorded before is a
recording's rule's other way to hold, so its guard has no `WHEN` that
lets the write stand. The driver, `server/drivers/pg/rules.ts`, lists
each guard bill registers, its three with the columns their rules read
and its body's three `sqlOnly`, and `_tests/conformance.test.ts`
(`cella test conformance bill`) holds each guard's `WHEN`s equal to its
rules compiled and its `THEN`s to their words, and refusing and
allowing as `decide` does, in the same words, over generated states.
Each guard says its rule's words, its reason and its fix with the
values it read, the bill by its id and its total and the amount named
in minor units, a move's lifecycle rule in its lifecycle's words, so a
refusal reads the same in the preview and from the notary: `bi-0001
comes to 147287 in minor units, not 147000. Name its whole amount.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

That approving and paying post their entries is the `bill-transaction`
graft's guard on the same ops.

## Folds

Each action folds by `server/drivers/pg/005-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)): a record
makes the bill under the id its entry names, in its circle, recorded on
the entry's day by its actor, with its supplier, reference, days, label,
category, amounts and lines as the entry keeps them, each quantity and
VAT rate as their text, and one that merged adds nothing; an approval
approves it on its entry's day by its actor, and a payment pays it on
its entry's day. What approving and paying post folds by
`bill-transaction`'s folds.

## Handlers

`record`, `approve` and `pay`, each taking a list, and the specs
`recording`, `approving` and `paying`, one item's write each, which the
graft wraps with its postings. A command maps each item to its spec and
runs them as one call (core db's `call`), the atomic its label
declares: item by item, each in its own savepoint, so a second record
of one reference in a call merges into the first. Each move loads
before the call's transaction, so no item's load sees what another
wrote, and a second move of one bill in a call is refused as an append
over a bill moved since its load.
Each line's VAT rate comes in thousandths of a percent, as an invoice's
does, or in the hundredths a line still sending only them holds
([`Line`](../../core/libs/vat/index.md#typescript)). The payload holds the bill's id, its circle and its amounts, and
for a record that did not merge what its fold records again: the
supplier, its reference, the days the bill bears, its label, category
and lines. The supplier's name and the label enter the log as they are:
a supplier may be a person, a sole trader, but nothing of a bill says
whose, so neither is registered personal, and the entries a bill posts
name only its id (`Bill bi-0007`), so the log held neither before.

Each item writes by load, decide, evolve and append
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), as
expense's do, its load as its reader and the rest inside the notary's
transaction `write` opens:

- **Load** reads the bill the command names as evolve holds it, as the
  actor reads it, before the write's transaction, under every row-level
  policy they read by; an approval, a payment or a body's save of a bill
  not there, or of one the actor cannot read, is refused here, before
  its payload is built, in its guard's words, `no bill <id>. Name a
  bill the coop holds.`, so a
  refusal never tells that a bill exists. Inside the transaction a move
  reads the write's verdict date. A record has no state to load: inside
  the transaction it prices its lines
  by the VAT core library's `priced`, as an invoice's are, each levy
  stacked on a line by the request's `stacked`, refused first where its
  jurisdiction, the one its database's record names, does not stack it
  (`unstacked`), sums its
  amounts, fills in its due day thirty days after the day it bears
  where the supplier named none, reserves its number from `bill.number`
  and names its circle, the root's where it names none, and its
  currency, the coop's base. The same supplier's reference recorded
  again loads the bill it merges into instead, and the record writes
  nothing new.
- **Decide** reads the command as the event its entry will be (`event`),
  on the verdict date and by the actor, evolves the bill by it, and
  judges what evolve leaves by bill's rules (`decide`), so a write its
  rules refuse, an approval by its recorder among them, is refused
  before anything is written, in the rule's words, its reason and its
  fix kept apart for the call's result. A move the lifecycle
  does not make from the status loaded is refused before evolve's step,
  in `bill.moves`'s words: `<id> is <status>, and cannot become
  <status>`, or `<id> is <status> already`.
- **Evolve** gives the next bill, a record's from none, by bill's own
  evolve (`shared/models/evolve.ts`).
- **Append** writes it: a record inserted with its lines as priced; a
  move updated only where the bill is still in the status it was loaded
  in, its version, so an append over a bill another write moved since
  changes no row and is refused, `<id> moved on since it was read`. A
  record whose reference another write recorded since its load merges
  into that bill, as a record does, and nothing waits. It returns what
  the entry carries.

The guards and `bill.moves` still judge each write as the notary
settles it, the authority. A body's save stays the body's, as
expense's does.

They reach the database only through the `Bills` port
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for `load` and on the write's
transaction for the rest: `claim` prices a record and reserves its
number, circle and currency, or finds the bill it merges into, `load`
reads a bill as the reader reads it, `by` who writes and the verdict
date, `append` writes the next
state, and `lock` and `save` its body. Its pg driver,
`server/drivers/pg/bills.ts`, holds their SQL; the api binds each
handler to it, so `approving` and `paying`, as the graft calls them,
take no port. The collection's actions are `plural` (`@cella/org-db`):
a form's post calls its command with one item and answers its write's
outcome, and a post of `items`, over REST or by `send`, calls it once
with them all, answering 200 where any applied and 422 where none did,
each refused item by its place with its reason and fix ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

Its query by id, `bill(db, ids)`, takes the ids it reads and returns
their bills, each with its lines and its VAT by rate, in the order
asked, one the reader cannot read or that is not there left out;
`bills(db)` returns every one.

## Code

Bill is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the bill, its domain events and their evolve, its body, its actions, its lifecycle and its rules; `./models` |
| `server/ports/` | interfaces | `Bills`, what its handlers need of storage |
| `server/handlers/` | handlers | `record`, `approve`, `pay`, the specs and the body's save, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Bills` port over `bill.*`, its reads of `bill.*` and its body's, its rules compiled to its guards' SQL, and its folded bills compared for replay equality |
| `server/api/` | api | its slice, forms, published queries and analytical contract; `./api` |
| `client/hooks/` | hooks | `RecordState`, a new bill's lines while they are typed |
| `client/components/` | components | `Lines`, `Record` and `Status` |
| `client/api/` | bindings | the handle of its `bills` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `billsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `bills` collection and its page, which the shell mounts by spec; `./app` |

Its migrations kept their names and order as they moved from `core/sql/`,
and so their ids, `org:bill/001-bill.sql` and on.

## Tests

`_tests/bill.test.ts` (`cella test slice bill`): a bill is
numbered and adds up line by line with its VAT by rate, merges by its
supplier's reference, moves only along its lifecycle, keeps its figures
and lines, and the guards refuse a write that did not do what it says,
an approval by its recorder among them. Its handlers, each signed by a
member holding its power in the root, write the bill evolve leaves,
which its entries replay to, row for row; a reference recorded again
merges, writing nothing new; a move its lifecycle does not make and a
write its rules refuse are refused before the append; an append over a
bill another write moved since its load is refused, that write
standing; and a command on a bill its actor cannot read, its body's
save among them, is refused as one on a bill not there, in the same
words, logging nothing. A record of
several is one entry, each bill in its place, a reference repeated in
the call merging into the first; an approval of several that one
item's refusal rolls back applies none and is no entry, that item
refused by its place with its rule's reason and fix and every other
with the call's; and a caller asking item by item of a command that
declares atomic is refused before it signs.

`_tests/folds.test.ts` (`cella test slice bill`): a recorded
bill folds under its id with its lines and amounts as its entry keeps
them, a merged one adding nothing; an approval and a payment move it on
their entries' days, and a move repeated or out of order is refused.

`_tests/evolve.test.ts` (`cella test slice bill`): a log folded
by bill's folds and replayed by its evolve gives the same bills, row for
row; evolve moves a bill by its lifecycle's step, refusing a move from a
status not its as the trigger refuses it, and refuses a record whose
figures do not make its total and an event on a bill not there; replay
starts from the bills the founding carried, refusing one carried in an
earlier shape.

`_tests/intended.test.ts` (`cella test slice bill`): approving
and paying move the bill a page shows as their events evolve it, its
lines untouched and its currency its own, a bill read overdue staying
so until paid, whatever the day; a record, a body's save and
a move its lifecycle does not make from the status shown are predicted
by none.

Each form declares its fields beside its reader, in
`server/api/forms.ts`, a body's save in `server/api/body.ts`, and a
command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a bill recorded
its `supplier`, `reference`, `issued`, a date, `label` and `category`,
one of the categories, each required, `due`, a date, and its lines, the
VAT core library's `lined`, each of `description`, `quantity`,
`unit_price` and `vat_rate` a list of texts, one per line, and a rate
for each levy the build's jurisdiction stacks, `qst_rate`, which
`recorded` declares; an approval and a payment none, their record the
bill, `acted`, which bill-transaction's declare too; and a body's save
core body's `saved`. So `cella bill record --help` lists them, and a
flag or a field none declares is refused before anything is signed.

## Shell

The `bills` collection in Payments, grouped by standing, overdue first,
then the approval queue, the soonest due first.
New records one (`record`) with its lines, typed as an invoice's are. A
bill's page, its header's crumb its id, is titled by its supplier, with
what it is for and their reference among its properties, and shows its
next write: approve when recorded, pay when approved, whose result the
page shows at once, predicted by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's answer
reads the bill again; refused, the bill returns as read. It is laid out as
`panels` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)): it
opens on its Lines, its lines, a column for each levy stacked on them,
its tax by levy and rate where it has several, and
its totals ruled off, then its Notes, its body; its postings are its
Postings tab.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its standing's tone is its own, `overdue` in `shared/models/bill.ts`, read
by the collection and the properties alike, never a literal in a
block's markup.

## Lanterne

Two October bills, recorded by Julien and not yet approved: Imprimerie
du Parc's paper stock, 1 200 € and 240 € of VAT, and Atelier Lumen's
rent for October, 900 € and 180 €.

## Queries

Its published query ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/007-queries.sql`, `bill.booked`, reads each bill as the books post it, its category, net, VAT and total and the days it was approved and paid, and `bill.levied`, each bill's tax by levy in cents, which bill-transaction posts each to its own account, or with the charge where no credit recovers it, as their reader reads them, under its row-level policy. A graft joining the bill feat reads them only through them, never its table ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). It is declared among its calls, in `server/api/queries.ts`, and the web shell serves it as any query.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `bill.bills` and `bill.taxes` to the analytics shell: each supplier's bill with its figures and lifecycle, and its tax by levy and rate, `levy` its key. Both are scoped by `circle`, the circle that owns the bill. Each of its views is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
