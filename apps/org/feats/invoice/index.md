+++
title = "Invoice"
updated = 2026-12-31
+++

What the coop bills: issue an invoice, send it, record what is paid
against it, and void it when it is wrong. An invoice carries everything
that must appear on it as issued, including the name and address it bills,
as text; the link to a contact record is the `contact-invoice` graft's, the
project whose work it bills the `invoice-project` graft's, and the entries
it posts are the `invoice-transaction` graft's.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| invoice | `id`, `issued`, `due`, `bill_to`, `bill_address?`, `seller`, `label`, `currency`, `lines[]`, `net`, `vat`, `total`, `rated?`, `voided?`, `reason?` | `id` is the series and its number, four digits or more, `F-2026-0056`, and `F-2026-10000` after `F-2026-9999`, in every list too, which orders ids by their number, never as text; `currency` the invoice's, the coop's base unless it says otherwise, its amounts, its lines' and its payments' in that currency's minor units, and the entries issuing it and recording its payments carry it |
| line | `description`, `quantity`, `unit_price`, `amount`, `vat_rate`, `stacked[]` | `amount` = quantity × unit price; `vat_rate` its VAT's rate, its jurisdiction's first levy, a VAT, the GST or HST, or a US sales tax; `stacked` each levy the jurisdiction stacks on it, its key and rate, Quebec's QST ([stacked taxes](#stacked-taxes)) |
| rated | `service`, `jurisdiction`, `rate`, `day` | the sales tax a rate service gave at the sale's destination, kept with the invoice it taxed ([sales tax](#sales-tax)) |
| payment | `at`, `amount`, `method`, `reference` | many per invoice; `reference` is the bank's |
| delivery | `key`, `access`, `receiver`, `profile`, `at?` | a send's delivery over Peppol, one per receiver, under its message's key; `at` its receipt, none while pending ([delivery](#delivery)) |
| series | `name`, `next` | one per year at rung 1; a device's own at rung 2 |

## Lifecycle

```mermaid
stateDiagram-v2
  direction LR
  draft --> issued: issue
  issued --> sent: send
  issued --> voided: void
  sent --> voided: void
```

`unpaid`, `partial`, `paid` and `overdue` are not states: they are read
from the payments, the total and `due`. A draft has no
number; issuing gives it the next one and freezes it. A voided invoice
keeps its number, and the void posts a credit note.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/invoice/issue` | bounded | each item alone | numbered in a series; the server's own until rung 2 gives devices theirs |
| `POST /api/invoice/send` | confluent | each item alone | to a client, or to a peer coop |
| `POST /api/invoice/payment` | confluent | each item alone | payments add up |
| `POST /api/invoice/void` | ordered | all or nothing | ordered against the payments |

- **issue** spends a number from a series granted in advance. Until rung 2
  the server holds the only series, so numbers are gapless and
  chronological as French law requires; at rung 2 each device receives a
  series of its own and issues offline.
- **send** delivers the issued invoice: dated sent, and over Peppol to the
  receiver it names, where it names one, once the send commits
  ([delivery](#delivery)); as a signed event to a peer coop at rung 5.
  Sending twice does no harm.
- **deliver** records an access point's receipt of a send's message,
  written by the send once it has committed and its message was
  delivered, never before, and never by a form: the receipt is the
  access point's word, read from it; a receipt of one message recorded
  twice keeps the first.
- **payment** records money received. Payments are facts from the bank;
  they add up in any order, and the same bank reference recorded twice
  merges into one payment. An invoice paid beyond its total is not
  refused: the excess shows as a credit owed to the client, refunded or
  applied elsewhere. A voided invoice takes none: what its client pays is
  recorded against the invoice reissued in its place.
- **void** is ordered against the payments: it settles only if no payment
  was received before it, and posts the credit note.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: an issue of several invoices issues each
one its rules let stand, numbered in the call's order, and one refused
spends no number, so the next item takes it and the series keeps no
gap; a send or a payment of several applies each one it can; a void of
several applies all or none; and a body's save is all or nothing, one
body at a time. A call of several is one entry, signed once; a call of
one is the entry it always was.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `invoice:invoice:issue`, `invoice:invoice:payment` and `invoice:invoice:void`.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| issue | `issue-invoice` | Julien, as finance |
| send | `issue-invoice` | Julien |
| deliver | `issue-invoice` | Julien |
| payment | `record-receipt` | Julien |
| void | `issue-invoice` | Julien |

`002-powers.sql` registers each in `cella.power`; the membership
feat's guard refuses a write by anyone not holding the power on the
verdict date. Leads quote up to 15 000 € with `send-quote`; a quote is not an invoice,
and quoting is not built.

## Invariants

The invoice feat owns the guards about its own collection:

- `total` = `net` + `vat`, and `net` is the sum of the lines;
- an issued invoice never changes; a correction is a void and a reissue;
- numbers in a series are unique, gapless and in date order;
- a payment beyond the total is not refused: it leaves a credit owed to
  the client, not an overpaid invoice; the same bank reference recorded
  twice merges into one payment;
- a voided invoice takes no payment and is not sent again.

What it does not own:

- whom the invoice bills as a contact record: `contact-invoice`;
- that issue, payment and void post balanced entries into an open period:
  `invoice-transaction` and `account-transaction`.

## What it does not know

Invoice knows no contacts, transactions, accounts, projects or timesheets.
Which project an invoice bills is `invoice-project`'s; generating lines
from billable time or milestones belongs to later grafts with `timesheet`
and `project`; e-invoicing through an approved platform
arrives at rung 3.

## Jurisdiction data

Invoice keeps jurisdiction data ([jurisdictions in the
feats](../../../../_corpus/doc/architecture/locales.md#jurisdictions-in-the-feats)):
its shape, `shared/models/jurisdiction.ts`, says which of the seller's
particulars an invoice must carry and where a sale's tax rate comes
from, and each country's file, `shared/models/jurisdictions/<code>.ts`,
fills it. Its SQL reads the build's data through
`cella.jurisdiction_data('invoice')`.

| Key | Says |
|---|---|
| `mentions` | the seller's particulars every invoice carries, each by the key `invoice.seller()` keeps it under: `name`, `form`, `seat`, `siren`, `rcs`, `vat` or `qst` |
| `taxed` | those it carries where a line carries tax |
| `levied` | those it carries where a line carries a levy stacked on its VAT, by the levy's key ([stacked taxes](#stacked-taxes)), or none |
| `numbers` | the name the PDF prints each registration number under, by its particular's key, `VAT number` for the VAT's where it names none |
| `rates` | the rate service giving a sale's tax at its destination, by its driver's name, or null where each line names its own rate |

| Level | `mentions` | `taxed` | `levied` | `rates` | Law |
|---|---|---|---|---|---|
| `FR` | name, form, seat, SIREN, registry | VAT number, "EU VAT number" | none | none | code de commerce L441-9 and R123-237; CGI, annexe II, art. 242 nonies A |
| `ES` | name, seat, VAT number (its NIF), "EU VAT number" | none | none | none | Real Decreto 1619/2012, art. 6.1 c), d) and e) |
| `GB` | name, seat | VAT number | none | none | The Value Added Tax Regulations 1995, reg. 14(1) |
| `US` | name, seat | none | none | none | no federal law sets an invoice's mentions |
| `US-CA` | the country's | the country's | none | `cdtfa` | California's tax agency gives each address's rate |
| `CA` | name, seat | VAT number, "GST/HST registration number" | none | none | Input Tax Credit Information (GST/HST) Regulations, s. 3; each line names its VAT's rate, its standard rate where left empty |
| `CA-QC` | the country's | the country's | the QST: its QST number, "QST registration number" | none | Act respecting the Québec sales tax, s. 201, and its regulation's s. 201R1, as the GST/HST number for the input tax credit |

## Stacked taxes

A jurisdiction that levies more than one tax on a sale stacks the
others on its VAT, each a levy of the [VAT core
library](../../core/libs/vat/index.md#levies): Quebec the QST on the
GST, British Columbia, Saskatchewan and Manitoba their retail sales tax.
A line's own rate is its VAT's; an issue names each levy stacked on its
lines in a member of its own, `stacked`, each the line by its number
from 1, the levy's key and its rate in thousandths of a percent
(`{ line: 1, levy: 'qst', thousandths: 9975 }`), and a line bears only
the levies named for it. Each levy is taxed on the line's net, rounded on
its own by `cella.line_vat`, and the invoice's `vat` is the sum of every
levy's tax. Its form reads a rate for each levy the build's jurisdiction
stacks beside each line's VAT rate, `qst_rate`, its standard rate where
it is left empty on a line that bears VAT, and none on a zero-rated one.
`issue` refuses, before a number is spent, a levy stacked on a line the
invoice does not hold, one its jurisdiction does not stack, the one its
database's record names, its VAT's key among them, and one named twice
on a line, saying what would fix it. Each levy is posted to its own
account and filed in its own place in the return
([taxes](../transaction/index.md#taxes)), and its tax is printed apart,
"GST 5% on …" and "QST 9.975% on …". A seller in British Columbia,
Saskatchewan or Manitoba collects its province's retail sales tax so:
owed in its own payable account and filed in its own row of the return,
as the QST is; only a purchase carries a retail sales tax as its cost.
Where a levy's registration number is a mention (`levied`), an invoice
whose lines carry it prints the seller's number beside its VAT number,
in Quebec its QST registration number beside its GST/HST number, which
a customer needs to claim the QST back by an input tax refund as it
needs the GST/HST number for its input tax credit, and `invoice.identified`
refuses one whose seller has none ([guards](#guards)). A jurisdiction that stacks nothing
holds no `stacked` member in an issue's payload, so a French or US
invoice's entry is what it was.

## Sales tax

A US sale owes the sales tax of the place it is delivered to: its
state's, its county's, its city's and its districts', which change
by address and by quarter, so cella ships no table of them. Where the
coop's data names a rate service (`rates`), an issue may name the sale's
destination, its street, city and ZIP code (`destination`), and the
lines it taxes, by their number from 1 (`destination.taxed`), every line
where it names none: the issue reads the rate the service gives there
on its verdict date, and each taxed line carries it in place of its own.
A line it leaves out keeps the rate it names, 0 for one exempt, and an
issue whose lines it leaves all out reads no rate. An
issue naming no destination charges each line the rate it names, as a
coop that bills only services, or sells out of state, does.

The rate is read through the `Rates` port (`server/ports/`), a rate
service by its driver's name, before the write's transaction, as a
load is ([handlers](#handlers)), so no transaction waits on the
network, and read again where the write is retried. Its answer is
kept with the invoice, `invoice.rated`: the service, the jurisdiction
it named, its own code for it, the rate in percent to the thousandth
(9.375 %) and the day it was read for. Each taxed line keeps the rate,
and the entry carries the record and the lines as priced, so a fold
issues the invoice again from the log and never asks the service. The
destination itself, which may be a person's address, is neither kept
nor logged; the jurisdiction the service named is.

An issue is refused before it is signed, with what would fix it, where
it names a destination and the coop's data names no rate service, or
its build binds no driver of that name ("Leave the destination out and
type each line's rate"); where the service places the address with less
than its highest confidence or gives no rate there ("Check the street,
city and ZIP code"); where it does not answer within ten seconds; where
it names a line the invoice does not hold; where the day the service
read its rate for is not the issue's verdict date, as on a scope whose
clock is fixed or whose day has turned before or after California's
("Issue it on the day the service reads, or leave the destination out
and type each line's rate"); and where the verdict date moved past the
day the rate was read before the write settled ("Issue it again"). A
typed rate holds three decimals of a percent as a read one does, so a
coop in a state no driver serves, or one whose service does not answer,
types its real rate, 8,875 % in New York City or 9,375 % in Oakland.

Its drivers:

- `cdtfa` (`server/drivers/cdtfa/`): California's Department of Tax and
  Fee Administration's public rate service, `GetRateByAddress`, free and
  keyless. It takes no day: it gives the rate in force on California's
  date when it is asked, which the driver records as the day read, never
  the day its caller names: Pacific time of the moment its answer's
  `Date` header names, or of the box's clock where it names none. It
  gives the rate as a fraction (0.1075), which the driver
  reads by its digits into percent, never through a float, and refuses
  past three decimals of a percent; the jurisdiction is the one it
  names, the city's or an unincorporated area's, and the code its tax
  area code. It answers only a placing of `High` confidence, since a
  lower one lands on whatever address is nearest. `CELLA_CDTFA_URL`
  points it at another host, as the e2e suites' stand-in.
- `given` (`server/drivers/given/`): the suites' driver, answering the
  rates its caller hands it by ZIP code and refusing any other in the
  service's words; no build binds it.

`_tests/rates.test.ts` (`cella test slice invoice`) holds the `cdtfa`
driver against a stand-in serving the service's answers: a rate read
into percent by its digits, 9.375 among them, the day read California's
by the answer's `Date` header, a placing of low confidence, an answer
naming no rate, an error and a service that does not answer each
refused in their words; and the `given` driver.

## Schema

`invoice` (`server/drivers/pg/`):

- `invoice.series`: a series, its `next` number and `until`, the last
  number its right covers. At rung 1 the server holds the only right,
  granted without end (`until` is NULL), so it never runs out; a device's
  right at rung 2 ends, and a number past it needs a fresh grant, which
  is ordered.
- `invoice.invoice`: as issued, the name billed (`bill_to`) and its
  address (`bill_address`, its lines separated by newlines, never
  empty), the seller's mentions (`seller`,
  kept as `invoice.seller()` reads them when it issues), `net`, `vat`
  and `total` as `cella.amount` (a NULL `vat` is an invoice without
  VAT), unique by series and number; `sent`, `voided` and `reason` are
  set once. The name and address billed, which may be a person's, and
  the reason, free text, are personal data of class `books`, kept ten
  years as the books keep a mention, their subject the invoice itself,
  since no column says whose they are (`009-billed.sql`); their clock
  running out redacts them, the one change an issued invoice takes.
- `invoice.line`: description, quantity (exact decimal), unit price,
  amount (quantity × unit price, rounded to the cent by the coop's
  rounding mode, `cella.line_amount`) and tax rate, a
  percent with up to three decimals (5,50, or a Californian 9,375),
  read out with two where it has no third (`invoice.percent`).
- `invoice.stacked`: each levy stacked on a line's VAT, its key, never
  `vat`, and its rate in percent, one row per line and levy, kept with
  its line and never changed ([stacked taxes](#stacked-taxes)).
- `invoice.rated`: the sales tax a rate service gave an invoice taxed
  at its destination, one row at most per invoice: the `service`, the
  `jurisdiction` it named, its own `code` for it, the `rate` in percent
  and the `day` it was read for, issued with the invoice and never
  changed ([sales tax](#sales-tax)).
- `invoice.seller()`: the seller as the coop's particulars in force on
  the verdict date name it (`circle.particulars()`: its legal name, form,
  capital, SIREN, registry, VAT number and seat), each null where they
  mark none; `seller`'s default, so an invoice keeps what the
  particulars said the moment it issued, and a motion replacing them
  changes the invoices issued once it applies and no invoice issued
  before ([the coop's particulars](../../core/feats/circle/index.md#the-coops-particulars)).
- `invoice.payment`: received `at`, amount, method and the bank's
  reference, with a receipt; unique by invoice and reference.
- `invoice.delivery`: a send's delivery over Peppol, under its message's
  `key`, `<id> to <receiver>`: the `access` point by its driver's
  name, the `receiver` and the `profile` it travels under, asked by a
  send and never changed; `at` its receipt, the moment the receiver's
  access point acknowledged it, to the second, set once by `deliver`
  and null while the delivery is pending ([delivery](#delivery)).
- `invoice.spend(series)`: the bounded write's spend. It takes the next
  number, refuses one already issued (never reused) and refuses once the
  right has run out.
- `invoice.standing`: each invoice's total, paid, `owed` and `credit` in
  cents, and its state (`unpaid`, `partial`, `paid`, `overpaid`,
  `voided`). The excess of a payment beyond the total is `credit`, owed
  to the client; a voided invoice owes nothing and holds no credit, since
  it takes no payment and one paid is never voided. It carries the invoice's `currency`, the one its cents are in. It reads as its reader, so it shows only the records its reader reads.
- `invoice.taxed`: each invoice's tax by levy and rate, the net of its
  lines at the rate and the tax on it in cents, the VAT, `vat`, at each
  line's own rate and each levy stacked on it at its own, each line's tax
  rounded by `cella.line_vat` as `issue` rounds it, so the levies and
  rates add up to the invoice's `vat`. It reads as its reader, so it shows only the records its reader reads.

Triggers raise SQLSTATE `09000`: a deferred one checks that the lines add
up to the net; another keeps an issued invoice and its lines unchanged,
sent once, voided once and not sent once voided; a third refuses voiding
one voided already, even on its day for the same reason; a fourth keeps
a delivery as it was asked, its receipt set once. The app role may select,
insert, set `sent`, `voided` and `reason`, a delivery's `at`, and spend a series; the guards
role, `cella_guards`, may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

`invoice:invoice:send`, `invoice:invoice:deliver`, `invoice:invoice:payment` and
`invoice:invoice:void` judge their power over the invoice's own circle,
read by `invoice.owning(jsonb)`, the one the body's save registers,
never over a circle their payload names (`circle_person.register_owning`,
[permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Body

An invoice keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `invoice:body:save` (`server/drivers/pg/011-body.sql`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`invoice.legible`), and `based` refuses one that did not merge the body it replaces.

## Guards

- `invoice.numbered`, on `invoice:invoice:issue`: the write issued the
  invoice on the verdict date, with the series' last number, the one after
  the number before it (no gap) and not dated before it.
- `invoice.identified`, on `invoice:invoice:issue`: the invoice issued
  names whom it bills and their address, and the seller's particulars
  its jurisdiction's data asks ([jurisdiction
  data](#jurisdiction-data)), in France its legal name, form, seat,
  SIREN and registry, and its VAT number where a line carries VAT, in
  the United States its legal name and seat, in Canada its legal name and
  seat, and its GST/HST registration number where a line carries tax,
  and in Quebec its QST registration number too where a line carries the
  QST ("the seller's QST number (particulars_qst), as a line carries
  QST"), none of them blank. A coop whose particulars lack one
  issues no invoice until a motion of its assembly adopts particulars
  marking it, and the refusal names what is missing and the value that
  marks it; an issued invoice is corrected only by a void, so a missing
  mention is kept out here or not at all.
- `invoice.payable`, on `invoice:invoice:payment`: the invoice paid is
  not voided; a voided invoice takes no payment, and the refusal says to
  record it against the invoice reissued in its place, or refund it.
- `invoice.voids`, on `invoice:invoice:void`: the write voided the invoice
  on the verdict date, and no payment exists; a paid invoice is not voided,
  and the void uses no verdict number.

A send, payment or void of an invoice not there is refused by its
handler before its payload is built, in the guards' words: `no invoice
<id>. Name an invoice the coop holds.`

Each guard's conditions are invoice's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order; `numbered` and `identified`, both on issue,
and `payable`, on a payment, each name their own, the invoice there the
first of each. That no number before it is missing nor dated after it,
and that the invoice holds no payment, read several records and are `sqlOnly`, as is that
each mention is there, since a blank mention is a pattern the builder
has no term for, the mentions asked are the build's data and the VAT number is due by the invoice's lines. The
driver, `server/drivers/pg/rules.ts`, lists each guard invoice
registers: `numbered`, `identified`, `payable` and `voids` with the
columns their rules read, and its body's three `sqlOnly`. Each guard says its rule's
words, its reason and its fix with the values it read, a `sqlOnly`
rule's among them: the invoice by its id, its series, the number before
it where there is a gap, and each mention it finds blank, so a refusal
reads the same in the preview and from the notary, as `<id> leaves a
gap: <id before> was never issued. Issue <id before> first.`
`_tests/conformance.test.ts` (`cella test conformance invoice`)
holds each guard's `WHEN`s equal to its rules compiled and its `THEN`s
to their words, and refusing and allowing as `decide` does over
generated states, by the same rule and in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

That issue and void post their entries is the `invoice-transaction`
graft's guard on the same ops.

## Folds

Each action folds by `server/drivers/pg/010-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)): an issue
spends the series' next number by the SQL its handler runs,
`invoice.spend`, which must make the invoice its entry names, then
issues it on its day as the entry keeps it: its series, due day, label,
the seller's mentions as they were kept, its amounts and its lines, each
quantity and tax rate as their text, each levy stacked on a line, the sales tax a rate service gave
it where it was taxed at its destination, and the name and address billed as
their commitments. A send marks it sent on the day its entry names,
once, and never a voided one, and asks the delivery its entry carries,
`delivering`, pending, in the invoice's circle, a key asked before
keeping its row; a receipt sets the delivery's `at` to the moment its
entry names, to the second, where it holds none, so the first stands;
no fold delivers anything; a payment records the payment under the id
its entry names, with its day, amount, method, the bank's reference and
the receipt of its write, in the currency its entry names, the coop's
base where it names none, which must be its invoice's, an entry paying
in another refused, naming it; one that merged adds nothing; a void
voids it on its day, its reason as its commitment. The entry each posts
folds by `invoice-transaction`'s folds.

Its evolve (`shared/models/evolve.ts`) makes an invoice from its
domain events as its folds do: issued as its entry keeps it, on the
number its id names in its series, the name and address billed as the
commitments the log keeps; sent once, on the day its entry names, and
never once voided; voided once, on its day, its reason as its
commitment; and an erasure of the invoice's `books` data takes their
commitments. Its lines, payments and series, rows of their own, its
body, which a body's save folds apart, and its circle, the assembly's,
it leaves out. It replays a log from the invoices its founding carried,
each event upcast from the version its entry was written at, as the
notary stamped it (`$v`), to the latest before evolve sees it ([domain
events over time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)):
an issue is at v2, which may keep the seller's QST registration
number, and one at v1, which kept none, reads at v2 unchanged. Every e2e
scenario folded holds it equal to `invoice.invoice`, row
for row, each commitment as the fold applied it
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice invoice`) folds a
fixture log by these folds and replays it by evolve, and finds the same
invoices; evolve refuses an issue of an invoice there or off its
series' numbering, a second void and an event on an invoice not there.
`_tests/against.test.ts` holds that the comparison names an
invoice the replay misses, one it holds alone and a changed column.

`_tests/intended.test.ts` (`cella test slice invoice`): marking
it sent dates the invoice a page shows sent on the day, its lines,
payments and standing untouched and its currency its own; one already
sent keeps its first day and a voided one stays unsent, as evolve keeps
them; voiding it dates the invoice voided on the day with the reason
its form sends, and one voided already predicts none; an issue, a
payment and a body's save are predicted by none.

## Handlers

`issue`, `send`, `deliver`, `payment` and `annul`, each taking a list, and the
specs `issuing`, `sending`, `paying` and `voiding`, one item's write
each, which a graft composes with its own state into one write. A
command maps each item to its spec and runs them as one call (core db's
`call`), the atomic its label declares: item by item, each in its own
savepoint, so an issue spends the number after the one the item before
it spent, and a second payment of one bank reference in a call merges
into the first. A send, payment or void loads before the call's
transaction, so no item's load sees what another wrote, and a second
send or void of one invoice in a call is refused as an append over an
invoice moved since its load.

- `issue` (bounded): issues the invoice and its lines on the series'
  next number, amounts and VAT computed in SQL from the lines by the
  [VAT core library](../../core/libs/vat/index.md)'s `priced`, as a bill's
  are; each line's VAT rate comes in thousandths of a percent (5500 for
  5,5 %, 8875 for 8,875 %), since a signed request holds integers only,
  the contract's member added beside the one in hundredths, which a
  line still sending only that is read by
  ([`Line`](../../core/libs/vat/index.md#typescript)), each levy stacked
  on a line by the request's `stacked`, refused first where the
  jurisdiction does not stack it ([stacked taxes](#stacked-taxes)), and a
  line taxed at the sale's destination the rate its rate service gave
  ([sales tax](#sales-tax)); the payload holds
  the number, the amounts and what the fold issues again, the sales tax
  read among it, the name and address billed as their commitments.
- `send` (confluent): dates it sent once, its entry carrying the
  delivery it asks where it names a receiver, delivered over Peppol only
  once the write commits ([delivery](#delivery)); a voided invoice is
  left unsent, and its send returns no day, or is refused where it names
  a receiver.
- `deliver` (confluent): records the receipt of a send's message under
  the message's key, the moment the receiver's access point acknowledged
  it as the access point the build binds holds it (`receipt`), never as
  its caller says it: its request names only the invoice and the key. A
  send writes it, a write of its own naming the send's entry it follows
  (`$cause`), its entry keeping the receipt the access point answered; a
  key already holding a receipt keeps it, and the command answers the
  receipt kept. It is refused before it is signed where the build binds
  no access point, where no send of the invoice asked the delivery or
  its reader cannot read it, where the delivery was asked of another
  access point, and where the access point holds no receipt of it ("Send
  the invoice again, which delivers it") or answers no instant.
- `payment` (confluent): records the payment with a receipt, in its
  invoice's currency; a payment of a voided invoice is refused before
  anything is written, in `invoice.payable`'s words, and one naming
  another currency too, `<id> is owed in <currency>, and this payment is
  in <currency>`, as its fold refuses it. A reference already recorded
  for the invoice merges and returns `merged`.
- `annul`, the void write (ordered; `void` is a keyword): dates it
  voided with its reason; the payload holds the reason as its
  commitment.

Issue and payment can still be refused at rung 1, by a gap, a void or
a closed period, so a call of them names its refused items beside those that
applied although their labels never wait.

Each item writes by load, decide, evolve and append
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), as
expense's do, its load as its reader and the rest inside the notary's
transaction `write` opens:

- **Load** reads the invoice the command names as evolve holds it, and
  its circle, as the actor reads it, before the write's transaction,
  under every row-level policy they read by; a send, payment, void or
  body's save of an invoice not there, or of one the actor cannot read,
  is refused here, before its payload is built, in its guards' words,
  `no invoice <id>. Name an invoice the coop holds.`, so a refusal never tells that an invoice exists.
  Inside the transaction a send or a void reads the write's verdict
  date. A payment reads only the invoice's currency and circle, which no
  write changes, so it has no version to append over. A send naming a
  receiver loads its delivery too, judged and never delivered: the
  message and whether the receiver takes it
  ([delivery](#delivery)). An issue loads
  only the sales tax at the destination it names, where it names one:
  the coop's rate service and the verdict date, as its reader reads
  them, then the rate the service gives there on that day
  ([sales tax](#sales-tax)). Inside the transaction it spends the series' next number (`invoice.spend`), prices its
  lines, sums its amounts, fills in its due day thirty days after issue
  where the request named none, and names the seller as the coop's
  particulars name it then (`invoice.seller`), its circle, the root's,
  and its currency, the coop's base.
- **Decide** reads the command as the event its entry will be (`event`),
  on the verdict date and by the actor, evolves the invoice by it, and
  judges what evolve leaves by invoice's rules (`decide`), so a write its
  rules refuse is refused before anything is written, in the rule's
  words, its reason and its fix with the values it read, kept apart for
  the call's result. A
  void of an invoice voided already is refused before evolve's
  step, in its trigger's words: `<id> was voided on <day>`.
- **Evolve** gives the next invoice, an issue's from none, by invoice's
  own evolve (`shared/models/evolve.ts`). A payment, a row of its own,
  leaves the invoice as it is.
- **Append** writes it: an issue inserted with its lines as priced; a
  send or a void updated only where the invoice is still sent and voided
  on the days it was loaded with, its version, since an invoice has no
  status, so an append over an invoice another write sent or voided
  since changes no row and is refused, `<id> moved on since it was
  read`. A send that changes nothing, of one sent or voided already,
  appends nothing. A payment inserts the payment, with a receipt. It
  returns what the entry carries.

The guards and the triggers still judge each write as the notary
settles it, the authority. A body's save stays the body's, as
expense's does.

They reach the database only through the `Invoices` port
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for `load` and on the write's
transaction for the rest: `taxing` reads the coop's rate service and
the verdict date, `claim` spends an issue's number, prices its
lines, a taxed line's at the rate read, and names its seller, circle and currency, `load` reads an
invoice as the reader reads it, `printed` what its PDF prints, which a
delivery carries, `by` who writes and the verdict date,
`append` writes the next state,
`receive` a payment, merging into one recorded under the same bank
reference, and `lock` and `save` its body. Its pg driver,
`server/drivers/pg/invoices.ts`, holds their SQL; the api binds each
handler to it, and an issue to the rate services its build serves,
`cdtfa`'s, and a send to the access point its build binds, none yet
([delivery](#delivery)), so `issuing`, `paying` and `voiding`, as the graft calls
them, take no port. The api exports `annul` as `void`, the verb its op
names. The collection's actions are `plural` (`@cella/org-db`): a
form's post calls its command with one item and answers its write's
outcome, and a post of `items`, over REST or by `send`, calls it once
with them all, answering 200 where any applied and 422 where none did,
each refused item by its place with its reason and fix ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

Its queries by id, `invoice(db, ids)` and `printed(db, ids)`, take the
ids they read and return, in the order asked, each invoice with its
lines and payments, and what each one's PDF prints; one the reader
cannot read or that is not there is left out. `invoices(db)` returns
every one.

`_tests/handlers.test.ts` (`cella test slice invoice`): each
handler, signed by a member holding its power in the root, writes the
invoice evolve leaves, which its entries replay to, row for row; a send
of one sent keeps its first day, and of one voided appends nothing; a
write of no invoice and a second void are refused before the append;
an append over an invoice another write sent since its load is
refused, that write standing; and a command on an invoice its actor
cannot read, its body's save among them, is refused as one on an
invoice not there, in the same words, logging nothing. An issue of several is one
entry, each invoice numbered in its place, a refused one spending no
number; a void of several that one item's refusal rolls back applies
none and is no entry, that item refused by its place with its reason
and every other with the call's; and a caller asking item by item of a
command that declares atomic is refused before it signs. An issue
naming a destination, under data naming the `given` service, taxes
the lines it names at the rate given there and no other, keeps the
rate read in `invoice.rated` and replays to it from its entry; one
under data naming no service, or naming a line the invoice lacks, is
refused before anything is written, as is one whose rate service read
its rate for a day other than the issue's verdict date, in its words. A
line typed at 8,875 % issues at it, and a line sending only hundredths
prices as before.

## Code

Invoice is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the invoice, its domain events and their evolve, its body, its actions, its rules and its codecs, in `codecs/`, and its jurisdiction data's shape and each country's; `./models` |
| `server/ports/` | interfaces | `Invoices`, what its handlers need of storage, `Rates`, what an issue needs of a rate service, and `AccessPoint`, what a send needs of a Peppol access point |
| `server/handlers/` | handlers | `issue`, `send`, `deliver`, `payment`, `annul`, the specs and the body's save, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Invoices` port over `invoice.*`, its reads of `invoice.*` and its body's, its rules compiled to its guards' SQL, and its folded invoices compared for replay equality |
| `server/drivers/cdtfa/`, `server/drivers/given/` | drivers | the `Rates` port over California's rate service, and over the rates a suite hands it; the `AccessPoint` port over the network a suite hands it, its test access point |
| `server/api/` | api | its slice, forms, PDF, its formats in `queries/`, published queries and analytical contract; `./api` |
| `client/hooks/` | hooks | `IssueState`, a new invoice's lines while they are typed, reached through `useIssue` |
| `client/components/` | components | `Issue`, `Lines`, `Payments` and `Send` |
| `client/api/` | bindings | the handle of its `invoices` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `invoicesTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `invoices` collection and its page, which the shell mounts by spec; `./app` |

Its migrations kept their names and order as they moved from `core/sql/`,
and so their ids, `org:invoice/001-invoice.sql` and on.

Each form declares its fields beside its reader, in
`server/api/forms.ts`, a body's save in `server/api/body.ts`, and a
command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): an invoice
issued its `bill_to`, `bill_address` and `label`, each required,
`series`, `due`, a date, its lines, the VAT core library's `lined`,
each a list of texts, one per line, and the sale's destination,
`destination_street`, `destination_city` and `destination_zip`, its
taxed lines those whose rate is left empty, `issued`; a payment its `at`, a
date, its `amount`, money in the base currency, and the bank's
`reference`, each required, and `method`, `paid`; a void its `reason`,
required, `voided`; sending none, `sent`; and a body's save core body's
`saved`. invoice-transaction's issue, payment and void declare theirs by
the same declarations. So `cella invoice issue --help` lists them, and a
flag or a field none declares is refused before anything is signed.

## Shell

The `invoices` collection, grouped by standing, overdue first, the
soonest due first, each with whom it bills, its label, what is owed and
its due day; its calendar places each on the day it is due; overdue reads the
server's clock, a read no guard depends on. New issues one (`issue`) in a
series the feat offers, to a name and the address billed, and, where
the coop's data names a rate service, the address it is delivered to,
each line's rate then left empty to tax it there, `Sales tax %` in
place of `VAT %`. An invoice's
page, its header's crumb its number, is titled by what it bills for,
with whom it bills among its properties; it marks it sent (`send`),
whose result the page shows at once, dated the day the page read it,
predicted by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's answer
reads the invoice again; refused, the invoice returns as read. A void,
its own command, which `invoice-transaction`'s form makes, its page
predicts the same way: the invoice voided on the day at once, the
reason its form sends shown as its Why, where evolve keeps only its
commitment; its standing, which `invoice.standing` reads, moves when
the write's answer reads it again. It links
its PDF and its UBL. It is laid out as `panels`
([record page layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)):
it opens on its Lines, its lines with their net, VAT and total ruled off
under them, and, for one taxed at its destination, the sales tax's
rate, its jurisdiction and code, the service and the day it was read, then its Payments, what was paid and is owed, its standing
and due day at the panel's head, then the panels its extenders add and
its Notes, its body; its postings are its Postings tab. `server/api/forms.ts` reads the shell's forms into the handlers' inputs,
amounts typed in the base currency, read by string into its minor units, and VAT rates in percent (`5,5`), so a graft's writes read the same forms:
`invoice-transaction` replaces issue, payment and void with the writes
that post them. No form records a receipt: `deliver` is
mounted as no action, since a receipt is the access point's word and
only a send writes it. Whom an invoice bills is `contact-invoice`'s.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its standing's tone is its own map, `standingTone` in `shared/models/invoice.ts`,
read with `standing`, which the collection, the properties and the
Payments panel all call alike, never a literal in a block's markup.

## The PDF

An issued invoice's bytes, `/invoices/<id>/content`, are its PDF, which
the slice's `content` makes on the server from the invoice as issued
(`printed`, then `pdf`, through [`@cella/org-pdf`](../../core/libs/pdf/index.md))
and whoever reads the invoice may open. It is in English, since the
prototype is not bound to French law (the operator, 2026-10-25): its
amounts read in the invoice's currency, `€1,500.00` in the euro and
`ISK 5,000` in another, written from its minor units by string, its
dates `24 October 2026`, its rates `5.5%`, and its words "Net amount",
"VAT 20% on …", each levy by the name the jurisdiction gives it, "GST 5%
on …" and "QST 9.975% on …" in Quebec, "Total incl. VAT", "Payment
terms". A line's rate reads its VAT's and each levy stacked on it, "5% +
9.975%". It prints, in English, the mentions a client's accountant
checks: the list is the customs' control sheet of March 2026, which
cites each article (code de commerce L441-9; CGI, annexe II, art. 242
nonies A), and the registry's sheet on business papers (code de commerce
R123-237).

| Mention | Printed from | Law |
|---|---|---|
| seller's legal name, form, seat; capital where it is fixed | `seller`, from the particulars' `particulars_legal_name`, `_form`, `_seat`, `_capital` | L441-9; R123-237; "with variable capital" for a capital that varies |
| SIREN, the trade register ("RCS") and its town | `seller`, from `particulars_siren`, `_rcs` | R123-237; 242 nonies A, I, 2° |
| seller's VAT number, under the name its jurisdiction prints it by ("EU VAT number" in France, "GST/HST registration number" in Canada) | `seller`, from `particulars_vat` | 242 nonies A, I, 2° |
| in Quebec, the seller's QST registration number, where a line carries the QST | `seller`, from `particulars_qst` | Act respecting the Québec sales tax, s. 201; its regulation, s. 201R1 |
| buyer's name and address | `bill_to`, `bill_address` | L441-9; 242 nonies A, I, 1° |
| number, in one gapless series, and date of issue | `id`, `issued` | 242 nonies A, I, 6° and 7° |
| each line's quantity, description, unit price before tax and VAT rate | `invoice.line` | 242 nonies A, I, 8° bis |
| net, VAT at each rate on its base, each levy stacked on it apart, total | `net`, `invoice.taxed`, `total` | 242 nonies A, I, 10° bis |
| due date; no discount for paying early; late penalties at the ECB's rate plus ten points; the 40 € recovery indemnity owed by a professional | `due`, and the code's terms | L441-9, I, al. 5; L441-10; D441-5 |

The seller's mentions close every page, with its number; a voided
invoice is marked "VOID" and its date. Payments are not printed: the
PDF is the invoice as issued, its seller too: the mentions are kept with
the invoice when it issues, so a seat that moves later never alters the
PDF of an invoice issued before. Every mention of the seller and the
buyer in the table is on every PDF, since `invoice.identified` issues
no invoice without them; only the capital, printed where it is fixed,
may be absent.

Not printed yet:

- the date of the service, where it differs from the date of issue
  (242 nonies A, I, 10°): an invoice keeps none, and its label says it;
- the buyer's SIREN, the delivery address and whether it bills goods,
  services or both, which the e-invoicing reform asks of an SME's invoices
  from 1 September 2027;
- the ground of a VAT exemption, for a line at 0 %;
- Factur-X and sending through an approved platform, at rung 3.

Légifrance refuses the box this was written on, so the articles are cited
as the customs and the registry quote them; the variable capital
mention's article in the code de commerce (among L231-1 to L231-8) was
not verified.

## Standards

The ledger keeps the invoice in cella's own shape; a standard meets it
only at the edge ([standards](../../../../_corpus/doc/architecture/locales.md#standards)).

### Codecs

Its codecs, in `shared/models/codecs/`, are pure mappings to and from a
standard, with no I/O. `gobl.ts` maps the invoice to and from a GOBL
invoice, through the [GOBL core library](../../core/libs/gobl/index.md):

- `standard(printed)` is an issued invoice as a standard carries it
  (`Standard`): its number and series, its days, its currency, whom it
  bills and their address as issued, what it bills for, each line with
  its quantity and VAT rate as plain decimals and its unit price and
  amount in minor units, each levy stacked on it, its key and rate, its VAT by
  rate, each levy stacked on it by rate, lowest first, its net, its tax,
  every levy's, and its total, and the seller's legal name, VAT number,
  its spaces dropped, SIREN and seat, and its QST registration number
  where a line carries the QST. A void is a fact about
  the invoice, posted as a credit note, and is not carried; the seller's
  form, capital and trade register are printed on the PDF and carried by
  no field of GOBL's.
- `toGobl(standard, country, at, codes)` writes it as a GOBL
  `bill/invoice`: its number within its series as `code`, the buyer's
  address lines as GOBL's parts in `country`, the coop's where they name
  none, the seller by its VAT number as a `tax_id`, a Canadian business
  number, which carries no country's prefix, under the coop's country
  whole, and its SIREN and its QST number as identities, each line's VAT
  and each levy stacked on it a tax of its own, in the category `codes`
  names, the build's jurisdiction's where none is named (`coded`): a
  value-added tax's `VAT`, Canada's GST and HST their own, `GST` and
  `HST`, and a provincial sales tax stacked on the GST, Quebec's QST and
  British Columbia's, Saskatchewan's and Manitoba's, `PST`, as GOBL's
  Canadian regime names them, each line's VAT in the category of the levy
  whose standard rate it bears, so a Quebec coop's line delivered in
  Ontario, bearing the HST at 13%, carries its VAT as `HST` beside its
  other lines' `GST`, and a rate no levy of the country takes as its
  standard, 0% among them, in the build's own; its taxes by category and
  rate and its tax their sum, the day
  it is due for the whole total, and what it bills for as its `general`
  note; a standard whose lines bear a levy and that names no tax is
  refused (`Unmapped`), since its totals would leave the levy out.
- `fromGobl(doc, mode, country, codes)` reads one back exactly or refuses it
  with why (`Unmapped`), and rounds nothing, each tax in a category
  `codes` names, a levy stacked on a line read as the jurisdiction's
  levy of that category, Quebec's PST as its QST, and judged as its VAT
  is, by rate, by category and in the sum of its taxes, Canada's `GST`
  and `HST` each read as a line's VAT and judged apart, a line taxed twice
  in one category, a line bearing both the GST and the HST, a line's VAT
  in a category other than the one its rate's levy takes, as 13% under
  `GST` or 5% under `HST`, a line bearing a levy where the document names no tax,
  which is never read as untaxed, a levy's category it does not list and
  a category listed twice refused: each line's sum must be its
  quantity times its unit price with no rounding, its total its sum and
  its number, where it says one, its place from 1, its VAT, at a rate,
  there exactly where the document names VAT, so an untaxed line is never
  read as one at 0% nor one at 0% as untaxed, a price no more decimals than its currency has, the sum the lines',
  the VAT each line's at its rate rounded alone by `mode`, the coop's,
  as the notary counts it, and the total the two; every other amount it
  states is judged against the invoice those make, never set aside: its
  total without VAT the sum, each VAT rate it lists one its lines carry,
  once, its base those lines' sum and its tax their VAT, every rate its
  lines carry listed, its VAT category's amount and its taxes' sum the
  VAT, what is payable the total, and its one due day's amount what is
  payable, and its percent, where it says one, the whole, 100%, so a
  document whose rates or totals say other than its lines, that lists
  taxes by rate and names no VAT, carries a tax but VAT, on a line or in
  its totals, is due on more than one day, on no day or for part of its
  total is refused,
  naming the amount, what it says and what its lines make; a credit note
  is refused, and so is any value it carries no field for, named by its
  path: a line's discount or charge, a part of its item but its name and
  price, or of its VAT but its rate, a party's tax ID
  or identity the invoice does not keep, as the buyer's VAT number or
  SIREN, a party's Peppol endpoint (`inboxes`), a second address, a part
  of the billed address its lines leave out or a country but `country`,
  the coop's, a part of the seller's seat but its street, a part of its
  payment terms but its due day's day, amount and percent, and a second
  note, a note but its `general` one or a part of it but its key and
  text, so an invoice read back is never less than the document said.

`ubl.ts` maps the invoice to and from UBL 2.1, as EN 16931 and Peppol
BIS Billing 3.0 lay it out, through GOBL: `toUbl(standard, country, at,
codes)` writes it by `toGobl` and the GOBL library's UBL, and
`fromUbl(xml, mode, country)` reads it back by the library's UBL and
`fromGobl`, exactly or not at all, a refusal of either `Unmapped`.
EN 16931 carries one tax a line, its VAT, so a line's VAT travels in UBL
as `VAT` whatever its jurisdiction names it, Canada's GST or HST among
them, a Canadian business number prefixed with `CA` as the seller's VAT
identifier, and an invoice a line of which bears a levy stacked on its
VAT is refused, naming it: `line 1 bears the QST beside its VAT, and
UBL, as EN 16931 lays it out, carries one tax a line`. It travels as
GOBL alone.

`peppol.ts` maps the invoice onto Peppol: `participant(text)` reads a
participant's identifier, a four-digit ISO 6523 scheme, a colon and the
id, `0192:987654321`, refusing anything else, a Norwegian
organisation number, scheme 0192, that is not nine digits, a UK VAT
number, scheme 9932, that is not GB and nine or twelve digits, or a
government department's `GD` or a health authority's `HA` and three,
and a Global Location Number, scheme 0088, that is not thirteen digits
ending in its GS1 check digit; `profiled`
gives the profile it travels under, `ehf`, Norway's EHF Billing 3.0,
for a Norwegian seller's, by its VAT number's country or the coop's
where it carries none, and `bis`, Peppol BIS Billing 3.0, for any
other; and `message(standard, from, to, country)` is the message an
access point delivers: its key, `<id> to <receiver>`, the same however
often it is sent; the sender and the receiver; the document type, BIS
Billing 3.0's UBL invoice, and the process, billing, which EHF Billing
3.0 shares; and the invoice in UBL, each party's endpoint its
participant. A Norwegian seller's is judged by Norway's rule on its VAT
number first (NO-R-001): NO, its nine-digit organisation number and
MVA. An invoice its UBL cannot carry, a line bearing the QST or a PST,
is refused too, saying how it is delivered instead: "Send it without a
Peppol address, and deliver its GOBL another way." A refusal of any is
`Unsendable`, which carries its fix where it is no correction of the
invoice.

Every invoice Lanterne issued maps to GOBL and back, and to UBL and
back, the same invoice, and travels as a BIS Billing 3.0 message whose
UBL names both endpoints, which `fromUbl` refuses, since the invoice
keeps no field for them, and reads back the same invoice without them
(`cella test e2e standards`). Ruche's first invoice, its website's line bearing the GST and
the QST and its brochures' the HST alone, maps to GOBL and back, its
business number a `tax_id` under CA, its QST number an identity, its
GST, its HST and its QST each a category, `GST`, `HST` and `PST`, the
brochures' 13% under `HST` alone, and its tax all three; its brochures'
HST labelled `GST`, its website's GST labelled `HST` and a line bearing
both are refused, naming the line and its rate; a QST
whose category says other than its lines, a QST its categories leave
out, a tax that is not the sum of its levies and a PST read where the
jurisdiction stacks none are refused; its UBL and its Peppol message are
refused naming the QST, and its brochures' line alone travels under BIS
Billing 3.0 as its VAT and reads back from UBL the same (`cella test e2e
ruche`).

### Exports

An invoice is served in a standard's format as a query of its slice, its
collection's `formats` in `server/api/queries/formats.ts`, each read as
its reader reads it, so whoever reads the invoice may have it, and no
one else: `GET /api/invoices/<id>?format=ubl` is the invoice in UBL,
`application/xml`, and `?format=gobl` as a GOBL invoice,
`application/json`, each its `standard` written by its codec, downloaded
as `<id>.xml` and `<id>.json`. A format the invoice has none of, UBL
for an invoice a line of which bears a levy stacked on its VAT among
them, and an invoice the reader does not read, are a 404. Its page links the UBL
beside the PDF. Formats are never shaken out of a build, since a coop
may be sent any.

### Delivery

A send naming a receiver's Peppol participant (`peppol`) delivers the
invoice over Peppol once the send that dates it sent commits. It goes
through the `AccessPoint` port (`server/ports/`), which says what an access point
of the coop's own does, never one hosted provider's API: the
participant it sends for, the coop, as it is registered; whether a
participant receives a document type under a process, as the
receiver's capabilities name them in its metadata publisher (SMP),
found by the network's locator (SML); and a message delivered to the
receiver's access point (AS4), answered with the moment that access
point acknowledged it; and the receipt it holds of a message by its
key, the only word a receipt is recorded on. A message's key delivered again answers its
first receipt and delivers nothing, so sending twice does no harm over
Peppol too.

A delivery cannot be taken back, so it follows only a send the log
holds. A send's load ([handlers](#handlers)), before the write's
transaction, judges it and delivers nothing: the invoice as its reader
reads it, as its PDF prints it (`printed`); the message from the coop
to the receiver, by `message`; whether the receiver takes it; and
whether its message already holds a receipt. Its write asks the
delivery in its transaction, `invoice.delivery`, only of an invoice not
voided there, and its entry carries it, `delivering`: the access point
by its driver's name, the receiver, the profile and the message's key.
Only once that write commits does the access point deliver the message,
outside any transaction, so none waits on the network; its receipt, the
moment the receiver's access point acknowledged it, is recorded by
`deliver` as the access point holds it, a write of its own naming the
send's entry it follows, judged by the power the send was, and the send
answers with it (`delivered`). No member writes a receipt: `deliver`
takes no moment from its caller and is mounted as no form, so none can
mark a delivery received that its access point never acknowledged, and
none stops a send delivering it.
A dry run, a send refused by its guards or its power, one over an
invoice moved since its load and one rolled back append no send and
deliver nothing; a send made inside another write's transaction, as an
effect, delivers nothing either, its delivery pending; a fold asks the
delivery and never delivers, and a replay delivers nothing.

A delivery that has no receipt yet, its access point unreachable or
failing, leaves the send standing and the invoice sent, its delivery
pending in its record, and the send answers with the failure's words
(`pending`). Sending it
again to the same receiver delivers the same message by its key, and
the access point delivers each key once, so the receiver holds it once
however often it is sent; one that has its receipt is not delivered
again, its send asking no delivery and answering that receipt.

The UK's public sector receives over Peppol: the NHS in England takes
its suppliers' invoices there, each trust a participant by its Global
Location Number, `0088:…`, and a UK society sends as its VAT number,
`9932:GB…` (the building lane's reading of the NHS's e-procurement
practice, not reviewed). A UK seller's invoice travels under BIS
Billing 3.0, as every seller's but a Norwegian's does, its seller's VAT
number its GB one and its mentions the UK's
([jurisdiction data](#jurisdiction-data)). What it does not carry yet
is the buyer's reference: BIS Billing 3.0 asks every invoice for a
buyer reference or an order reference (PEPPOL-EN16931-R003), and a UK
public body matches an invoice to the purchase order it raised by it,
paying none without one; the invoice keeps no field for it, so its UBL
names neither, and an access point validating BIS Billing 3.0's rules
refuses it.


A send naming a receiver is refused before it is signed, with what
would fix it, where the invoice is voided ("Deliver the invoice
reissued in its place"); where the build binds no access point ("Send
it without a Peppol address, and deliver its UBL another way"); where
the receiver is no participant, or the invoice breaks Norway's rules
for a Norwegian seller ("Correct it, or send it without a Peppol
address"); where its UBL cannot carry it, a line bearing the QST or a PST
("Send it without a Peppol address, and deliver its GOBL another way");
and where the receiver takes no BIS Billing 3.0 invoice
("Check the receiver's Peppol address, or send it another way").

No build binds an access point yet, so every build refuses a send
naming a receiver, and cella holds no provider's account or key. An
access point of cella's own, with its OpenPeppol membership, its
certificate and its server, is planned on its own stream, held until it
is costed. The port's one driver is `given`
(`server/drivers/given/delivery.ts`), the suites' test access point: it
sends for the participant a suite hands it, takes the document types
each receiver it is handed takes, delivers each key once, keeps
each message it delivered and each key it was asked to deliver for the
suite to read, and fails, delivering nothing, while the suite sets it
`down`. Delivery to an agency
is a port and a driver of the feat that files with it: HMRC's Making
Tax Digital is `transaction`'s `Filing`
([VAT return](../transaction/index.md#vat-return)), and Spain's
Verifactu is not built.

`_tests/handlers.test.ts` (`cella test slice invoice`) holds a send
through the `given` access point: the invoice delivered in UBL, both
parties' endpoints in it, only after its send committed and once
however often it is sent, the send's entry keeping the delivery it
asked and `deliver`'s its receipt, naming the send's entry, both
replaying to the invoice sent and folding to its delivery, delivering
nothing; a dry run, a send refused by its power, one over an invoice
moved since its load and one whose transaction rolls back each
delivering nothing; an access point failing leaving the invoice sent
and its delivery pending, and sending it again delivering it once,
with its receipt; a receipt recorded again keeping the first, and one
of a delivery no send asked or naming no instant refused; a send under no
access point, to no participant, to a Norwegian organisation number of
five digits, to a receiver taking no such invoice and of a voided
invoice each refused in its words, delivering nothing and marking
nothing sent; a Norwegian seller's invoice under EHF, refused where
its VAT number is not NO, nine digits and MVA; and a UK seller's
invoice to an NHS trust under BIS Billing 3.0, from its VAT number,
`9932`, to the trust's Global Location Number, `0088`, a GLN whose
check digit is wrong and a UK VAT number not GB and nine or twelve
digits refused. `cella test e2e
standards` holds a send naming a receiver refused under the build's
own binding, which names no access point.

## Lanterne

- Series F-2026 runs from 0041 to 0055; the next is 0056. Each is the
  circle's whose project it bills, Web's, Brand's or Marketing's.
- Clients owe 57 180 €. Compagnie Mauve Horizon's posters (0044, 7 440 €)
  are three months overdue.
- Vélo Solidaire has paid 1 980 € of 0051's 3 960 €: the invoice is
  partial.
- 0050 was voided the day after issue, before any payment, and reissued as
  0051 at the solidarity rate.
- Every invoice carries its client's address. Lanterne prints as
  Lanterne, a worker co-operative limited company with variable capital
  registered at the Bobigny trade register (RCS), the registry for
  Montreuil; its SIREN and VAT number are placeholders.

## Queries

Its published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)) read as their reader reads them, under its row-level policies: `invoice.booked`, `server/drivers/pg/012-queries.sql`, each invoice as the books post it, its net, VAT and total and the days it was issued and voided; `invoice.received`, in the same file, each payment against an invoice and its amount; `invoice.numbering`, in the same file, each numbering series, the next number it spends and the last its right covers, by which the invoice-transaction graft's import numbers in the current series; `invoice.levied`, in the same file, each invoice's tax by levy in cents, its VAT and each levy stacked on it, which invoice-transaction posts each to its own account; `invoice.billing`, `server/drivers/pg/013-billing.sql`, each invoice, its label, the day it was issued, its currency and net, and the day it was voided; and `invoice.standing`, in `server/drivers/pg/001-invoice.sql`, where each invoice stands, its total, paid, owed and credit in cents of its currency and its state. A graft joining the invoice feat reads it only through them, never its tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): contact-invoice, invoice-project and invoice-transaction do. They are declared among its calls, in `server/api/queries.ts`, and the web shell serves each as any query.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `invoice.invoices`, `invoice.taxes` and `invoice.payments` to the analytics shell: each invoice with its figures and standing, its tax by levy and rate, `levy` its key, and its payments. Whom it is billed to is contact-invoice's. All three are scoped by `circle`, the circle that owns the invoice or the payment. An invoice's net is what a client is charged, no person's figure, so the contract publishes no contributions beside it: a total of it, as invoice-project's `invoiced`, what each project was invoiced, is counted by no one and released with no floor ([one release path](../../../../_corpus/doc/26-12-18-one-release-path.md)). Each of its views is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside them, `invoice.readable`, in `server/api/readable.ts`: each invoice its reader reads, its id and its circle, reading as its reader, by which a command that names an invoice loads it as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
