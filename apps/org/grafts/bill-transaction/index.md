+++
title = "bill-transaction"
updated = 2026-12-25
+++

A bill's approval and its payment post balanced entries, in the same
database transaction as the bill write and under the same verdict.
Declared by `bill`.

Each line it posts names an account role, `bank` or `supplier`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts is in the currency of the bill it posts, which the
entry and its payload name ([money](../../../../_corpus/doc/architecture/locales.md#money)).

## Postings

For a French SCOP's chart:

| Event | Debit | Credit |
|---|---|---|
| approval (charge) | its category (`6xx`), the net; `44566` deductible VAT, the VAT | `401` suppliers, the total |
| payment | `401`, the total | `512` the bank, the total |

The charge debits the tax levy by levy, from bill's `bill.levied`, each
to the account the journal's data names it owed back in,
`transaction.levy_code(levy, 'deductible')`: the VAT to `vat-deductible`,
and in Quebec the GST to `1250` and the QST to `1260`, each apart
([taxes](../../feats/transaction/index.md#taxes)). A levy no credit
recovers, British Columbia's PST, names no such account: its tax is
charged with the category, a cost.

The charge moves the income statement by the bill's net and any tax no
credit recovers, the day it is approved; the payment moves only the
balance sheet.

## Schema

`bill_transaction` (`server/drivers/pg/`): `posting`, the entry, the bill and the
event, one of each per bill; `lines(bill, event)`, the lines an event
posts, which the handlers ask the database for, so the postings are
SQL's, never TypeScript's; `posts(entry, bill, event)`, whether an
entry's lines are exactly those.

`posting` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its
rows link an entry in the journal to the bill event it posts and are
no records of their own, so it keeps no circle of its own and declares
its ends, `entry = transaction.entry.id, bill = bill.bill.id`. It
takes core's policy `ends`, so a posting reads where the entry and
the bill both read, each under its own feat's row-level policies,
in its own circle. A posting is made by the bill's own write, which
names the bill's circle, and names none of its own. Its read of a
bill's postings reads it through core's `circle.linked` instead, the
postings either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a posting
shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Guards

- `bill_transaction.charged`, on `bill:bill:approve`, and `.paid`, on
  `bill:bill:pay`: the bill has a posting for the event, the entry the
  payload names, dated on it, whose lines are exactly the event's.

Each guard's conditions are bill-transaction's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
that order: the bill is there, the event posted an entry, the one the
payload names, dated on the event's day; that its lines are exactly the event's reads several
records, `bill_transaction.posts`, so that rule is `sqlOnly`, its `WHEN`
written by hand. The driver, `server/drivers/pg/rules.ts`, lists both
guards with the columns their rules read, and
`_tests/conformance.test.ts` (`cella test conformance
bill-transaction`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does, in the same words, over generated states. Each guard
says its rule's words, its reason and its fix with the values it read,
the `sqlOnly` rule's among them, the bill by its id, the entry and the
days it is and should be dated, so a refusal reads the same in the
preview and from the notary: `je-0007 is dated 2026-10-23, not
2026-10-24, the event's day. Date the entry on the day of the event.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

That the entry lands in an open period is `account-transaction`'s.

Each guard reads the entry its event posted, so `bill:bill:approve` and `bill:bill:pay`
bind the transaction too ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
the graft registers each op's `entry` end, the entry its payload names,
by `circle_person.register_binding`, asked `post-approved`, the power to
post on the assembly's behalf the entry a write carries.
`bill_transaction.bound` reads the entry through transaction's published
query, `transaction.entries`, and answers the circle of the bill it
posts, never the entry's own, the assembly's: the assembly grants
`post-approved` by a mandate it adopts, scoped as any mandate is to the
circles it names, so it reaches only the entries of records in those
circles.
Each guard holds the entry the payload names, `entry`, to its bill's
own posting for the event, before anything else it judges of the entry:
a write naming no entry, or another bill's or another event's, is
refused, `the write names <named>, not <entry>, the entry <bill>'s event
posted. Name the entry the event posted.`, so the entry an op binds is
its own bill's and the circle it is judged over its own bill's too.
Core's guard on the power judges `approve-bill` or `pay-supplier` over the bill's
circle, then `post-approved` over the same circle, and refuses at the
first the actor lacks, naming that circle; an event of no amount posts
no entry and binds none. `post-approved` posts no free entry:
`transaction:transaction:post` and `transaction:transaction:adjust` ask
`record-entry`, and this graft's guard holds the entry to exactly the
lines the event derives, on its day. It reads nothing: transaction's
reading policies name `record-entry`, `carry-books` and
`close-period`, never it.

## Folds

The graft has no action of its own; it folds the bill feat's approval
and payment, on which its handler writes its schema, by
`server/drivers/pg/002-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)), once the
bill feat's fold has moved the bill: the entry each posted, its date,
label and lines as its payload keeps them, posted again by the
transaction feat's `transaction.fold_record`, and linked as the charge
or the payment.

Its evolve, `shared/models/evolve.ts`, makes the same links from its own
domain events, `charged`, an approval's, and `settled`, a payment's, each
the entry and the bill its payload names, from the links the founding
carried; the entry itself is the transaction feat's evolve's to post
from the same payload. It refuses, as the fold does, an approval or a
payment whose entry keeps no posting, and an entry or a bill's event
linked twice. The bill feat's two ops' entries carry the version of
each, registered in `002-folds.sql` beside the journal's `posted`
([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Tests

`_tests/folds.test.ts` (`cella test slice bill-transaction`): a
bill's approval and its payment fold the entries their payloads keep,
each linked as its event, and the fold refuses a repeat posting of the
same event and a payload that keeps no posting.
`_tests/evolve.test.ts`: a fixture log folded by its folds and replayed
by its evolve gives the same links, row for row, from the links the
founding carried; evolve refuses an approval keeping no posting and a
bill charged twice. `_tests/conformance.test.ts` replays a fixture log
holding `charged` and `settled` at every version through its upcaster
chain into its evolve. `_tests/reads.test.ts`: a bill's postings, read as a reader of the bill alone, show each entry
as one Restricted row, its event alone; as a reader of the books alone,
none; and as a reader of both, every line whole. From the entry's side, an entry's postings, read as a reader of the books alone, show the bill it posts as one Restricted row, its event alone; as a reader of both, the bill; and as a reader of the bill alone, nothing. `_tests/bound.test.ts`: a bill's approval and its payment each refuse an actor holding `approve-bill` or `pay-supplier` and no `post-approved` over the bill's circle, naming it, and let them once they hold it there; one holding `post-approved` over another circle alone is refused, and one holding it and no reading power reads no journal line a member does not; an event posting no entry binds none, and an entry not there is refused as such; and the guards refuse a write naming another bill's entry, in another circle, or the bill's own entry of its other event, or none.

## Handlers

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: each
command is the bill feat's, atomic as its label in the bill feat's
`shared/models/commands.ts` declares, `true` for both, so a call of
several bills is approved or paid whole or not. Its api names the
writes `approve` and `pay`, the bill feat's commands it replaces. A call of several is one entry, signed once,
each item posting its own entry through the transaction feat's
published write in its own savepoint; a call of one is the write it
always was. Decide and evolve stay singular, the handlers mapping them
over the call's items.
 Its read of a bill's postings takes the ids it reads and
answers one list for each, in their order.

`approve` and `pay` wrap the bill feat's specs: the bill moved by its
own load, decide, evolve and append, then the posting, then
`cella.submit` once, the payload carrying the entry as the journal
shows it (`logged`). The posting loads, decides, evolves and appends,
as expense's handlers do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/post.ts`: it loads the event's lines,
`bill_transaction.lines`, and the bill's postings, with the verdict
date, an event the bill posted already refused there; records the entry
in the bill's currency through the transaction feat's published write,
`record`; reads the command as its domain event, `charged` or `settled`,
by the actor on the verdict date, and evolves the postings loaded by
it; judges the link evolve made by bill-transaction's rules, refusing
in the rule's own words; and appends the link only where no other write
linked the bill's event since the load. One of no amount posts nothing.
The guards judge the write again as the notary settles it, the
authority, and alone check that the entry's lines are the event's. A
refusal by any guard or trigger rolls all of it back.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: a bill through bill's `bill.booked` and an entry's lines through transaction's `transaction.lines`, each reading as its reader, so `lines` and `posts` answer for a reader only what they read. Its guards, `charged` and `paid`, read the bill they judge through `bill.booked` and the entry it posted through the journal's guard query, `transaction.journal_entries`, which only `cella_guards` reads.

Its read of a bill's postings reads them through `circle.linked`, so a posting shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its title: a bill's postings, on its page, show an entry its reader cannot read as one Restricted row after those they read, its event alone, its id, day, account, side and amount null, drawn in its Postings tab as a Restricted row linking nowhere and in its Related as Restricted, its charge or its payment; none of its amounts shows. It reads only the postings of a bill its reader reads, through `bill.booked`, and each entry and its lines through transaction's `transaction.entries` and `transaction.lines`, as their reader reads them. Its read of an entry's postings, `posts`, reads them from the entry's side through `circle.linked` too, each of an entry its reader reads, through `transaction.entries`, and the bill each posts through `bill.booked`, as its reader reads it: an entry's page shows, in its Related, the bill it posts, linked to its page, and a bill its reader cannot read as Restricted, linking nowhere, its charge or its payment alone, its id null; no title, party or amount of it shows. So a reader of the books alone reads the bill an entry posts as Restricted, and a reader of the bill alone, who reads no posting of the bill from the entry's side, since they cannot read the entry, reads its entry as Restricted on the bill's page. `_tests/reads.test.ts` (`cella test slice bill-transaction`) holds both sides as a reader of the bill alone, of the books alone and of both.

## Code

Bill-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a posting as a bill's page shows it, its rules, and its evolve; `./models` |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `approve` and `pay`, each taking a list and handed the port, and `posting`, one item's write wrapped with its posting |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, an event's lines and the bill's postings loaded and the posting that links its entry appended; its reads of a bill's postings; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Books` |
| `client/api/views/` | app | its extensions of the bills collection and of the journal's transactions, which the shell mounts; `./app` |

`approve` and `pay` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

Its approval and payment declare their fields by bill's own declaration,
`forms.acted`, none, their record the bill, and a command's flags, and
its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)). So `cella bill
pay --help` lists them, and a flag or a field none declares is refused
before anything is signed.

## Shell

Replaces the bill feat's approve and pay with these, and adds a bill's
postings, line by line, to its page in a Postings tab, an entry its
reader cannot read a Restricted row linking nowhere and Restricted in
its Related; and to a journal entry's page, in its Related, the bill it posts, linking to its page, or Restricted, linking nowhere, where its reader cannot read it.

Its Postings tab draws only the UI core's own `Table` and `Value`
kinds; no raw element, no `class=` and no `Intl` of its own.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `bill_transaction.postings` to the analytics shell: which entry posted which bill, and on what event. It shows the bill's circle, `circle`, read from the bill feat's own contract, `bill.bills`, never its table, and is scoped by it, so a posting shows in its bill's circle, never always the assembly's; the entry's circle it leaves out, since the journal reads past its circle, by whose its accounts are, and a contract shows no row of it. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
