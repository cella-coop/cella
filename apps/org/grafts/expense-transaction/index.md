+++
title = "expense-transaction"
updated = 2026-12-25
+++

An expense's approval and its reimbursement post balanced entries, in the
same database transaction as the expense write and under the same
verdict. Declared by `expense`.
An approval's and a reimbursement's forms declare no field: their
record is the expense
([rest](../../../../_corpus/doc/architecture/shells.md#rest)).

Each line it posts names an account role, `staff` or `bank`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts is in the currency of the expense it posts, which the
entry and its payload name ([money](../../../../_corpus/doc/architecture/locales.md#money)).

## Postings

For a French SCOP's chart:

| Event | Debit | Credit |
|---|---|---|
| approval (charge) | its category (`6xx`), before VAT; `44566` deductible VAT, the VAT | `421`, what is owed the member, the total |
| reimbursement (payment) | `421`, the total | `512` the bank, the total |

The charge debits the tax levy by levy, from expense's `expense.levied`,
each to the account the journal's data names it owed back in,
`transaction.levy_code(levy, 'deductible')`: the VAT to `vat-deductible`,
and in Quebec the GST to `1250`, input tax credits, and the QST to
`1260`, input tax refunds, each apart, so each takes its own place in the
return, `transaction.taxes` ([taxes](../../feats/transaction/index.md#taxes)).
A levy no credit recovers, British Columbia's, Saskatchewan's and
Manitoba's retail sales tax, names no such account: its tax is charged
with the category, a cost of the expense, and the return does not read
it. What is owed the member is the total, every levy included.

## Schema

`expense_transaction` (`server/drivers/pg/`): `posting`, the entry, the expense and the
event, one of each per expense; `lines(expense, event)`, the lines an
event posts, which the handlers ask the database for; `posts(entry,
expense, event)`, whether an entry's lines are exactly those.

`posting` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link an entry in the journal to the expense event it posts and are no
records of their own, so it keeps no circle of its own and declares its
ends, `entry = transaction.entry.id, expense = expense.expense.id`. It
takes core's policy `ends`, so a posting reads where the entry and
the expense both read, each under its own feat's row-level policies,
in its own circle. A posting is made by the expense's own write,
which names the expense's circle, and names none of its own. Its read
of an expense's postings reads it through core's `circle.linked`
instead, the postings either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a posting
shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Guards

- `expense_transaction.charged`, on `expense:expense:approve`, and
  `.paid`, on `expense:expense:reimburse`: the expense has a posting for
  the event, the entry the payload names, dated on it, whose lines are
  exactly the event's.

Each guard's conditions are expense-transaction's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
that order: the expense is there, the event posted an entry, the one
the payload names, dated on the event's day; that its lines are exactly the event's reads several
records, `expense_transaction.posts`, so that rule is `sqlOnly`, its
`WHEN` written by hand. Each guard says its rules' words, the `sqlOnly`
rule's among them, their reason and their fix with the values it read:
the expense by the id the payload names, the event, charge or payment,
the entry, the day it is dated and the event's day, so a refusal reads
the same in the preview and from the notary: `<entry> is dated <day>,
not on <expense>'s charge, <day>. Date the entry on the day of the
event.` The driver, `server/drivers/pg/rules.ts`, lists both guards
with the columns their rules read, and `_tests/conformance.test.ts`
(`cella test conformance expense-transaction`) holds each guard's
`WHEN`s equal to its rules compiled and its `THEN`s to their words, and
refusing and allowing as `decide` does over generated states, by the
same rule and in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Each guard reads the entry its event posted, so `expense:expense:approve` and `expense:expense:reimburse`
bind the transaction too ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
the graft registers each op's `entry` end, the entry its payload names,
by `circle_person.register_binding`, asked `post-approved`, the power to
post on the assembly's behalf the entry a write carries.
`expense_transaction.bound` reads the entry through transaction's published
query, `transaction.entries`, and answers the circle of the expense it
posts, never the entry's own, the assembly's: the assembly grants
`post-approved` by a mandate it adopts, scoped as any mandate is to the
circles it names, so it reaches only the entries of records in those
circles.
Each guard holds the entry the payload names, `entry`, to its expense's
own posting for the event, before anything else it judges of the entry:
a write naming no entry, or another expense's or another event's, is
refused, `the write names <named>, not <entry>, the entry <expense>'s charge
posted. Name the entry the event posted.`, so the entry an op binds is
its own expense's and the circle it is judged over its own expense's too.
Core's guard on the power judges `approve-expense` or `reimburse-expense` over the expense's
circle, then `post-approved` over the same circle, and refuses at the
first the actor lacks, naming that circle; an event of no amount posts
no entry and binds none. `post-approved` posts no free entry:
`transaction:transaction:post` and `transaction:transaction:adjust` ask
`record-entry`, and this graft's guard holds the entry to exactly the
lines the event derives, on its day. It reads nothing: transaction's
reading policies name `record-entry`, `carry-books` and
`close-period`, never it.

## Folds

An expense's approval and its reimbursement fold by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), once the
expense feat's fold has moved the expense: the entry each posted, as its
payload keeps it, its date, its label and its lines (`logged`), linked
as the event it is.

Its evolve, `shared/models/evolve.ts`, makes the same links from its own
domain events, `charged`, an approval's, and `paid`, a reimbursement's,
each the entry and the expense its payload names, from the links the
founding carried; the entry itself is the transaction feat's evolve's to
post from the same payload. It refuses, as the fold does, an approval or
a reimbursement whose entry keeps no posting, and an entry or an
expense's event linked twice. The expense feat's two ops' entries carry
the version of each, registered in `002-folds.sql` beside the journal's
`posted` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: each
command is the expense feat's, atomic as its label in the expense
feat's `shared/models/commands.ts` declares, `true` for both, so a
call of several expenses is approved or reimbursed whole or not. Its
api names the writes `approve` and `reimburse`, the expense feat's
commands it replaces. A call of several is one entry, signed once,
each item posting its own entry through the transaction feat's
published write in its own savepoint; a call of one is the write it
always was. Decide and evolve stay singular, the handlers mapping them
over the call's items.
 Its read of an expense's postings takes the ids it reads and
answers one list for each, in their order.

`approve` and `reimburse` wrap the expense feat's specs: the expense
moved by its own load, decide, evolve and append, then the posting,
then `cella.submit` once. The posting loads, decides, evolves and
appends, as expense's handlers do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/post.ts`: it loads the event's lines,
`expense_transaction.lines`, the expense's currency and its postings,
with the verdict date, an event the expense posted already refused
there; records the entry in the expense's currency through the
transaction feat's published write, `record`; reads the command as its
domain event, `charged` or `paid`, by the actor on the verdict date, and
evolves the postings loaded by it; judges the link evolve made by
expense-transaction's rules, refusing in the rule's own words; and
appends the link only where no other write linked the expense's event
since the load, its version. One of no amount posts nothing. The guards
judge the write again as the notary settles it, the authority, and
alone check that the entry's lines are the event's. Each payload keeps
the entry it posted, for its fold.

## Tests

`_tests/folds.test.ts` (`cella test slice expense-transaction`): a
charge and a payment fold the entries their payloads keep, each linked
as its event, and one that keeps none is refused.
`_tests/evolve.test.ts`: a fixture log folded by its folds and replayed
by its evolve gives the same links, row for row, from the links the
founding carried; evolve refuses an approval keeping no posting and an
expense charged twice. `_tests/conformance.test.ts` replays a fixture
log holding `charged` and `paid` at every version through its upcaster
chain into its evolve. `_tests/reads.test.ts`: an expense's postings, read as a reader of the expense alone, show
each entry as one Restricted row, its event alone; as a reader of the
books alone, none; and as a reader of both, every line whole. From the entry's side, an entry's postings, read as a reader of the books alone, show the expense it posts as one Restricted row, its event alone; as a reader of both, the expense; and as a reader of the expense alone, nothing. `_tests/bound.test.ts`: an expense's approval and its reimbursement each refuse an actor holding `approve-expense` or `reimburse-expense` and no `post-approved` over the expense's circle, naming it, and let them once they hold it there; one holding `post-approved` over another circle alone is refused, and one holding it and no reading power reads no journal line a member does not; an event posting no entry binds none, and an entry not there is refused as such; and the guards refuse a write naming another expense's entry, in another circle, or the expense's own entry of its other event, or none.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: an expense through expense's `expense.booked`, its total in cents among its columns, and its tax by levy through `expense.levied`, and its currency, which the Books port's `load` reads, through `expense.claims`, and an entry's lines through transaction's `transaction.lines`, each reading as its reader, so `lines` and `posts` answer for a reader only what they read. Its guards, `charged` and `paid`, read the expense they judge through `expense.booked` and the entry it posted through the journal's guard query, `transaction.journal_entries`, which only `cella_guards` reads.

Its read of an expense's postings reads them through `circle.linked`, so a posting shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its title: an expense's postings, on its page, show an entry its reader cannot read as one Restricted row after those they read, its event alone, its id, day, account, side and amount null, drawn in its Postings tab as a Restricted row linking nowhere and in its Related as Restricted, its charge or its payment; none of its amounts shows. It reads only the postings of an expense its reader reads, through `expense.booked`, and each entry and its lines through transaction's `transaction.entries` and `transaction.lines`, as their reader reads them. Its read of an entry's postings, `posts`, reads them from the entry's side through `circle.linked` too, each of an entry its reader reads, through `transaction.entries`, and the expense each posts through `expense.booked`, as its reader reads it: an entry's page shows, in its Related, the expense it posts, linked to its page, and an expense its reader cannot read as Restricted, linking nowhere, its charge or its reimbursement alone, its id null; no title, party or amount of it shows. So a reader of the books alone reads the expense an entry posts as Restricted, and a reader of the expense alone, who reads no posting of the expense from the entry's side, since they cannot read the entry, reads its entry as Restricted on the expense's page. `_tests/reads.test.ts` (`cella test slice expense-transaction`) holds both sides as a reader of the expense alone, of the books alone and of both.

## Code

Expense-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a posting as an expense's page shows it, its rules, and its evolve; `./models` |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `approve` and `reimburse`, each taking a list and handed the port, and `posting`, one item's write wrapped with its posting |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, an event's lines, the expense's currency and its postings loaded and the posting that links its entry appended; its reads of an expense's postings; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Books` |
| `client/api/views/` | app | its extensions of the expenses collection and of the journal's transactions, which the shell mounts; `./app` |

`approve` and `reimburse` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Replaces the expense feat's approve and reimburse with these, and adds an
expense's postings to its page in a Postings tab, an entry its reader
cannot read a Restricted row linking nowhere and Restricted in its
Related; and to a journal entry's page, in its Related, the expense it posts, linking to its page, or Restricted, linking nowhere, where its reader cannot read it.

Its Postings tab draws only the UI core's own `Table` and `Value`
kinds; no raw element, no `class=` and no `Intl` of its own.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `expense_transaction.postings` to the analytics shell: which entry posted which expense, and on what event. It shows the expense's circle, `circle`, read from the expense feat's own contract, `expense.expenses`, never its table, and is scoped by it, so a posting shows in its expense's circle, never always the assembly's; the entry's circle it leaves out, since the journal reads past its circle, by whose its accounts are, and a contract shows no row of it. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
