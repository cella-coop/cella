+++
title = "invoice-transaction"
updated = 2026-12-26
+++

An issued invoice, its payments and its void post balanced transactions,
in the same database transaction as the invoice write and under the same
verdict.

Each line it posts names an account role, `customer` or `sales`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts, for an issue, a payment or a void, is in the
invoice's currency, which the entry and its payload name ([money](../../../../_corpus/doc/architecture/locales.md#money)).

## Postings

For a French SCOP's chart:

| Event | Debit | Credit |
|---|---|---|
| issue | `411` clients, the total | `706` services, the net; `44571` VAT collected, the VAT |
| payment | `512` the bank, the amount | `411` clients, the amount |
| void | `706`, the net; `44571`, the VAT | `411`, the total: the credit note |

The tax is posted levy by levy, from invoice's `invoice.levied`, each to
the account the journal's data names it, `transaction.levy_code(levy,
'collected')`: the VAT to `vat-collected`, and in Quebec the GST to
`2200` and the QST stacked on it to `2210`, each apart
([taxes](../../feats/transaction/index.md#taxes)); a levy of no tax
posts no line. A void reverses each.

A payment beyond what is owed leaves the client's `411` in credit: the
credit owed to them. A merged payment, a bank reference already recorded,
posts nothing.

## Schema

`invoice_transaction` (`server/drivers/pg/`):

- `invoice_transaction.posting`: the entry, the invoice, the event
  (`issue`, `payment`, `void`) and, for a payment, the invoice feat's
  payment id; one issue and one void per invoice.
- `invoice_transaction.lines(invoice, event)` and `.payment_lines(payment)`:
  the lines an event posts. The handlers ask the database for them, so the
  postings are SQL's, never TypeScript's.

The app role may select and insert postings; the guards role,
`cella_guards`, may select.

`posting` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link an entry in the journal to the invoice event it posts and are no
records of their own, so it keeps no circle of its own and declares its
ends, `entry = transaction.entry.id, invoice = invoice.invoice.id`. It
takes core's policy `ends`, so a posting reads where the entry and
the invoice both read, each under its own feat's row-level policies,
in its own circle. A posting is made by the invoice's own write,
which names the invoice's circle, and names none of its own. Its read
of an invoice's postings reads it through core's `circle.linked`
instead, the postings either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a posting
shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Guards

- `invoice_transaction.issued`, on `invoice:invoice:issue`, and
  `invoice_transaction.voided`, on `invoice:invoice:void`: the invoice has
  a posting for the event, the entry the payload names, dated on the issue
  or the void, whose lines are exactly the event's.

Neither guard's condition is a rule ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)):
each reads several records, the posting, its entry and its lines against
the event's, and returns `invoice_transaction.unposted`, no `SELECT
CASE`. So `shared/models/rules.ts` declares none, the driver,
`server/drivers/pg/rules.ts`, lists both `sqlOnly`, with why, and
`_tests/conformance.test.ts` (`cella test conformance
invoice-transaction`) holds that every guard the graft registers is
listed, and that, declaring no rule, it says no words a rule's could
drift from. Each refusal still says its reason and its fix, as
`unposted` words it: `<invoice> posted no issue entry. Post the event's
entry with it.`, `the write names <named>, not <entry>, the entry
<invoice>'s issue posted. Name the entry the event posted.`, `<entry> is
not dated on <invoice>'s issue. Date the entry on the day of the event.`
and `<entry> does not post <invoice>'s
issue. Post exactly the event's lines.`, a void's alike.

Payments are confluent and carry no guard; that their entry lands in an
open period is `account-transaction`'s trigger.

Each guard reads the entry its event posted, so `invoice:invoice:issue` and `invoice:invoice:void`
bind the transaction too ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
the graft registers each op's `entry` end, the entry its payload names,
by `circle_person.register_binding`, asked `post-approved`, the power to
post on the assembly's behalf the entry a write carries.
`invoice_transaction.bound` reads the entry through transaction's published
query, `transaction.entries`, and answers the circle of the invoice it
posts, never the entry's own, the assembly's: the assembly grants
`post-approved` by a mandate it adopts, scoped as any mandate is to the
circles it names, so it reaches only the entries of records in those
circles.
Each guard holds the entry the payload names, `entry`, to its invoice's
own posting for the event, before anything else it judges of the entry:
a write naming no entry, or another invoice's or another event's, is
refused, `the write names <named>, not <entry>, the entry <invoice>'s issue
posted. Name the entry the event posted.`, so the entry an op binds is
its own invoice's and the circle it is judged over its own invoice's too.
Core's guard on the power judges `issue-invoice` over the invoice's
circle, then `post-approved` over the same circle, and refuses at the
first the actor lacks, naming that circle; an event of no amount posts
no entry and binds none. `post-approved` posts no free entry:
`transaction:transaction:post` and `transaction:transaction:adjust` ask
`record-entry`, and this graft's guard holds the entry to exactly the
lines the event derives, on its day. It reads nothing: transaction's
reading policies name `record-entry`, `carry-books` and
`close-period`, never it.

## Folds

The graft has no action of its own; it folds the invoice feat's issue,
payment and void, on which its handler writes its schema, by
`server/drivers/pg/002-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)), once the
invoice feat's fold has issued, paid or voided the invoice: the entry
each posted, its date, label and lines as its payload keeps them,
posted again by the transaction feat's `transaction.fold_record`, and
linked as the event it is, a payment's with its payment. A payment that
merged posted nothing, and folds nothing.

Its evolve, `shared/models/evolve.ts`, makes the same links from its own
domain events, `billed`, `received` and `credited`, each the entry and the
invoice its payload names, a payment's with its payment, from the links
the founding carried; the entry itself is the transaction feat's
evolve's to post from the same payload, and a merged payment links
nothing. It refuses, as the fold does, an entry posted that keeps no
posting, and an entry, an invoice's issue or void, or a payment linked
twice. The invoice feat's three ops' entries carry the version of each,
registered in `002-folds.sql` beside the journal's `posted` ([domain
events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Tests

`_tests/folds.test.ts` (`cella test slice invoice-transaction`):
an issue, a payment and a void fold the entries their payloads keep,
each linked as its event, and a merged payment posts nothing.
`_tests/evolve.test.ts`: a fixture log folded by its folds and replayed
by its evolve gives the same links, row for row, from the links the
founding carried; evolve refuses a void keeping no posting and an
invoice issued twice. `_tests/conformance.test.ts` replays a fixture
log holding `billed`, `received` and `credited` at every version through its
upcaster chain into its evolve. `_tests/reads.test.ts`: an invoice's postings, read as a reader of the invoice alone, show
each entry as one Restricted row, its event alone; as a reader of the
books alone, none; and as a reader of both, every line whole. From the entry's side, an entry's postings, read as a reader of the books alone, show the invoice it posts as one Restricted row, its event alone; as a reader of both, the invoice; and as a reader of the invoice alone, nothing. `_tests/bound.test.ts`: an invoice's issue and its void each refuse an actor holding `issue-invoice` and no `post-approved` over the invoice's circle, naming it, and let them once they hold it there; one holding `post-approved` over another circle alone is refused, and one holding it and no reading power reads no journal line a member does not; an event posting no entry binds none, and an entry not there is refused as such; and the guards refuse a write naming another invoice's entry, in another circle, or the invoice's own entry of its other event, or none.

## Handlers

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: each
command is the invoice feat's, atomic as its label in the invoice
feat's `shared/models/commands.ts` declares: an issue and a payment
`false`, each invoice or payment of a call standing alone, a refused
issue spending no number and posting nothing; a void `true`, a call
of several voided whole or not. Its api names the writes `issue`,
`payment` and `void`, the invoice feat's commands it replaces, the
void written `annul` inside it. A call of several is one entry, signed once,
each item posting its own entry through the transaction feat's
published write in its own savepoint; a call of one is the write it
always was. Decide and evolve stay singular, the handlers mapping them
over the call's items.
 Its read of an invoice's postings takes the ids it reads and
answers one list for each, in their order.

`issue`, `payment` and `annul` (the void) wrap the invoice feat's write
specs: the invoice moved by the invoice feat's own handler, then the
posting, then `cella.submit` once, the payload carrying the entry as the
journal shows it (`logged`). The posting loads, evolves and appends, as
expense's handlers do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/post.ts`: it loads the event's lines,
`invoice_transaction.lines` or `.payment_lines`, the invoice's currency
and its postings, with the verdict date, an event or a payment posted
already refused there; records the entry in the invoice's currency
through the transaction feat's published write, `record`; reads the
command as its domain event, `billed`, `received` or `credited`, by the actor
on the verdict date, and evolves the postings loaded by it; and appends
the link only where no other write linked the event since the load. It
declares no rule, so the guards alone judge the entry, as the notary
settles it. A refusal by any guard
or trigger rolls all of it back; the void of a paid invoice leaves no
credit note behind.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: an invoice and a payment through invoice's `invoice.booked` and `invoice.received`, and an invoice's currency, which the Books port's `load` reads, through `invoice.billing`, and an entry and its lines through transaction's `transaction.entries` and `transaction.lines`, each reading as its reader, so `lines`, `payment_lines` and `unposted` answer for a reader only what they read. Its guards, `issued` and `voided`, ask `unposted`, run as `cella_guards`, which the journal's and the invoice's row-level policies let read every entry, line and invoice.

Its read of an invoice's postings reads them through `circle.linked`, so a posting shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its title: an invoice's postings, on its page, show an entry its reader cannot read as one Restricted row after those they read, its event alone, its id, day, account, side and amount null, drawn in its Postings tab as a Restricted row linking nowhere and in its Related as Restricted, its issue, a payment or its void; none of its amounts shows. It reads only the postings of an invoice its reader reads, through `invoice.booked`, and each entry and its lines through transaction's `transaction.entries` and `transaction.lines`, as their reader reads them. Its read of an entry's postings, `posts`, reads them from the entry's side through `circle.linked` too, each of an entry its reader reads, through `transaction.entries`, and the invoice each posts through `invoice.booked`, as its reader reads it: an entry's page shows, in its Related, the invoice it posts, linked to its page, and an invoice its reader cannot read as Restricted, linking nowhere, its issue, a payment or its void alone, its id null; no title, party or amount of it shows. So a reader of the books alone reads the invoice an entry posts as Restricted, and a reader of the invoice alone, who reads no posting of the invoice from the entry's side, since they cannot read the entry, reads its entry as Restricted on the invoice's page. `_tests/reads.test.ts` (`cella test slice invoice-transaction`) holds both sides as a reader of the invoice alone, of the books alone and of both.

## Code

Invoice-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a posting as an invoice's page shows it, its rules, and its evolve; `./models` |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `issue`, `payment` and `annul`, each taking a list and handed the port, and `posting`, one item's write wrapped with its posting |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, an event's or a payment's lines, the invoice's currency and its postings loaded and the posting that links its entry appended; its reads of an invoice's postings; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its importers, `invoices` and `ubl`, in `importers/`, its writes bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Books` |
| `client/api/views/` | app | its extensions of the invoices collection and of the journal's transactions, which the shell mounts; `./app` |

`issue`, `payment` and `annul` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

Its issue, payment and void declare their fields by invoice's own
declarations, `forms.issued`, `forms.paid` and `forms.voided`, and a
command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)). So `cella
invoice payment --help` lists them, and a flag or a field none declares
is refused before anything is signed.

## Shell

Adds an invoice's postings, line by line, to its page in a Postings tab,
an entry its reader cannot read a Restricted row linking nowhere and
Restricted in its Related,
with the payment and void forms; adds to a journal entry's page, in its Related, the invoice it posts, linking to its page, or Restricted, linking nowhere, where its reader cannot read it; and replaces the invoice feat's issue, payment and void
with this graft's `issue`, `payment` and `annul`, which post in the same
verdict, reading the same forms through the invoice feat's `forms`.
A void shows the invoice voided at once, predicted by the invoice's
page, its own command's evolve on the invoice it shows; the credit
note's entry, which the server numbers, shows in the Postings tab once
it settles, so its extension declares no `intends`. A payment is a
create, a receipt and an entry the server numbers, and shows once it
settles ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

Its Postings tab draws only the UI core's own `Table` and `Value`
kinds; no raw element, no `class=` and no `Intl` of its own.

## Import

Invoices to issue from a spreadsheet, a CSV with a row for each line,
rows sharing an `invoice` making one and an `address` column giving the
address billed, without which an invoice is refused at issue: the
importer `invoices`, each issued now, a call of one, as the importing
member, numbered in the coop's current series, the latest with numbers left, as the invoice feat's published `invoice.numbering` reads it, and posted.
Invoices issued before cella are in the old books and come in through the
FEC as entries, so nothing is posted twice
([import](../../feats/import/index.md)). A unit price is read by string into
the base currency's minor units (`minor`, [db](../../core/libs/db/index.md)): an
invoice with a line priced past the currency's decimals is refused, never
rounded.

An invoice in UBL 2.1 from another tool, as EN 16931 and Peppol BIS
Billing 3.0 lay it out, one to a file: the importer `ubl`, read through
the invoice's UBL codec ([standards](../../feats/invoice/index.md#standards))
and issued now as the CSV's are, in the coop's current series, as the
importing member, and posted, its line labelled by the other tool's
number and due the day it names, refused with why where that day is
before the one it is issued. It is read exactly or not at all: a
line whose amount is not its quantity times its price, a price past the
currency's decimals, a total that does not add up, a VAT subtotal's
taxable amount, tax or rate, or a total without VAT or payable, that
says other than its lines make, a tax stated where it is not subject to
VAT, VAT the coop would
round otherwise, a rate past two decimals, a currency but the coop's,
and anything the codec does not read are refused with why, never
rounded: an allowance or a charge, a buyer's reference or a means of
payment, a buyer's VAT number, registration or Peppol endpoint, an
address part the billed address does not keep, and a party's, a tax's
or an item's element it carries no field for, each named by its path,
whether the UBL reading or the invoice codec finds it, so an imported
invoice never issues as less than the file said.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `invoice_transaction.postings` to the analytics shell: which entry posted which invoice or payment, and on what event. It shows the invoice's circle, `circle`, read from the invoice feat's own contract, `invoice.invoices`, never its table, and is scoped by it, so a posting shows in its invoice's circle, never always the assembly's; the entry's circle it leaves out, since the journal reads past its circle, by whose its accounts are, and a contract shows no row of it. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
