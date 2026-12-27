+++
title = "account-transaction"
updated = 2026-12-25
+++

A transaction's lines post to accounts. The graft resolves each line's
account code, refuses an entry dated in a closed period, keeps money from
leaving a cash account except through the writes with their own power and
limit, and draws the financial statements from the journal.

## Schema

`account_transaction` (`server/drivers/pg/`):

- `account_transaction.posts`, a line check its migration registers by
  the transaction feat's `transaction.register_line_check`, which the
  journal's own trigger runs before each line is inserted, whichever
  write posts it (a transaction's own, or an invoice's through
  `invoice-transaction`): the line's account exists.
- `account_transaction.dated`, an entry check its migration registers by
  `transaction.register_entry_check`, which the journal's own trigger
  runs before each entry is inserted: the entry's month, by the date on
  its own row, is a period of the books and is open. It never reads the
  entry back from the journal, so a dry run, which reads as its reader,
  judges an entry its reader may not read as its signed write would, and
  draws a verdict its holder may make available. It reads the period
  row `FOR SHARE`, and `account:period:close` updates it, so a post and a
  concurrent close are serialised. It raises SQLSTATE `09000`, so the
  write is refused and uses no verdict number.
- `account_transaction.balance`: the trial balance, each account's debits,
  credits and signed balance (debit positive) in cents, from the journal;
  `agrees()`, whether the whole journal's debits and credits agree.
- `account_transaction.figures(sheet, since, until)`: each account's
  figure on a sheet over a span, its lines dated from `since` (from the
  start when null) to `until`, signed by the side of the rubric the
  account feat places it in; `statement(sheet, since, until)`, the sheet
  rubric by rubric in its order, a line the sum of its accounts, a total
  what it adds less what it subtracts, expanded down to its lines, a
  heading none. The income statement is drawn over a span, the balance
  sheet over every entry up to its last day. The returns feat reads a
  year's result from it; the `report` feat draws the same sheets through
  the analytics port, from the movements below, and equals it to the
  cent.

The app role and the guards role, `cella_guards`, may select the balance.

## Guards

The open-period guard is an entry check rather than a guard `submit` runs,
since it holds for every write that posts, whatever its action; the
transaction feat's own trigger runs it, never one of this graft's on
the journal. At rung 2 a late
post is re-dated into the first open period and flagged, instead of
refused.

An account the chart marks `cash` (the account feat's flag) holds the
coop's money, and money leaves one only through the writes with their own
power or right and a guard that checks the entry is exactly what they say:
`transaction.pay`, a supplier payment; `account.draw`, a member's draw;
`expense.reimburse`, an expense paid back; `payslip:run.pay`, a pay run.

- `account_transaction.cashless`, on `transaction:transaction:post`: the
  entry posts to no cash account, in or out. Keeping the books is not
  moving money.
- `account_transaction.restores`, on `transaction:transaction:adjust`: the
  entry credits no cash account by more than the entry it corrects
  debited it, so a correction returns cash and never pays it out.

Each reads the accounts of the entry's lines through the chart's guard
query, so `transaction:transaction:post` and
`transaction:transaction:adjust` bind the account too ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
the graft registers each op's `lines` end, each line its payload names,
by `circle_person.register_binding`, the circle of the line's account
read through account's published query, `account.accounts`, by
`account_transaction.lined`, and asked `record-entry`, the power by
which the chart reads to whoever keeps the books. Core's guard on the
power judges `record-entry` over the entry's circle, then over each
line's account's circle in the payload's order, and refuses at the
first the actor lacks, naming that circle; a line naming an account the
actor cannot read is refused as one not there.

Money received posts through the writes that receive it, such as
`invoice.payment`.

## Carrying the books over

A coop switching to cella brings its books from its last tool as a FEC,
the file every French accounting tool exports (Livre des procédures
fiscales, art. L47 A and A47 A-1). Each of its entries is carried over by
`account-transaction:entry:carry` (confluent, `carry-books`, each item alone): the accounts
it names that the chart lacks, opened of the kind their class makes them
(`account.kind_of`), and the entry recorded, in one write. Its opening
balances are the à-nouveaux entry, dated in the first open month. Unlike a
post, a carried entry may touch a cash account, since it records money
that moved before cella; so it needs a power of its own, which no mandate
to keep the books grants by itself. The journal's triggers still refuse
an entry that does not balance or falls in no open period. A carry
binds each account it opens too, so it needs `carry-books`, the power
the chart reads by, over each account's circle as well: `004-carry.sql`
registers that end, each code of the payload's `opened` read by
`account_transaction.bound(code)`, the account's owning circle through
account's `account.accounts`, with `circle_person.register_binding`;
core's guard on the power judges the entry's circle first, then each
account's in the list's order, and a carry opening none binds none. The
entry is an end too, its record's own: the payload's `entry` read by
`account_transaction.owning(id)`, its circle through transaction's
`transaction.entries`, by `carry-books`, so the entry's circle is
judged as the entry holds it, not only as the payload names it
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

- `account_transaction.carries`, on `account-transaction:entry:carry`:
  the entry the payload names is in the journal on its date with its
  lines, and each account the payload names as opened is in the chart, of
  its class's kind.

Each guard's conditions are account-transaction's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): a
carry's entry is there, on the date the payload names. Whether its lines
are those the payload names, and whether each account it opened is in
the chart of its kind, read several records and are `sqlOnly`, as are
`cashless` and `restores` whole, which read an entry's lines. The
carry's guard stays hand-written SQL, the authority, and each `THEN`
says its rule's words, its reason and its fix with the values it read,
a `sqlOnly` rule's among them: the entry the payload names, the entry
by its id and the date it is on against the date carried, and the
accounts not opened as the write names, by code, so a refusal reads the
same in the preview and from the notary; the carry's handler refuses in
the same words, filled from what it loaded. The driver,
`server/drivers/pg/rules.ts`, lists each guard the graft registers, and
`_tests/conformance.test.ts` (`cella test conformance
account-transaction`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic` `false`: a carry of several entries carries each one it can,
each item an entry with the accounts it names. A call of several is one
entry, signed once; a call of one is the entry it always was. Its api
names the write `carryEntry`, its verb and the entity it writes. Its
reads of an account's ledger and a period's entries take the codes and
months they read and answer one value for each, in their order.

The FEC is read by this graft's importer, `fec`, one carry for each
entry, a call of one, by its journal and number ([import](../../feats/import/index.md)),
each amount read by string into the base currency's minor units
(`decimal`, [db](../../core/libs/db/index.md)): an entry with an amount of
more decimals than the currency has is refused, never rounded.

## Folds

A carry folds by `account_transaction.fold_carry`
(`server/drivers/pg/006-folds.sql`, [folds](../../../../_corpus/doc/architecture/commands.md#folds)): the
accounts the entry asked to open, by `account.fold_opening`, which
opens those the chart lacked as `opening` did, then the entry as the
journal keeps it, by `transaction.fold_record`. Its payload keeps the
accounts asked for with their labels, beside those it opened.

Its evolve, `shared/models/evolve.ts`, makes the same carries from its
own domain event, `carried`, a carry's: the entry, its date and the
accounts it opened, by entry, from no carry, since the founding carries
the journal and the chart, never a carry. The graft holds no table of
its own: the accounts are the account feat's evolve's to open and the
entry the transaction feat's to post, each handed the part of a carry
it makes, read by this graft's own keys, `opening`, the accounts it
asked to open with their labels, and `posting`, the entry with its
date, label and lines. It refuses, as the journal's keys do, an entry
carried twice. A carry's entry carries the version of `carried`,
registered in `006-folds.sql` beside account's `opened` and the
journal's `posted` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds each carry equal to the fold over every e2e
scenario folded and in its slice test: its entry in the journal on its
date, and each account it opened in the chart, of its class's kind
([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`carrying`, one item's write of `carry`, opens the
accounts through the account feat's `opening`, then records the entry
through the transaction feat's `record`, each a published write; loads
the circle and the date the journal holds the entry on, with who writes
and the verdict date; reads the command as its domain event, `carried`,
and evolves the carry by it; and judges what evolve made by
account-transaction's rules against the entry loaded, refusing in the
rule's own words. It appends nothing, the graft holding no table. The
guard, `carries`, judges the write again as the notary settles it, the
authority, and alone checks the entry's lines and the accounts' kinds.

## Tests

`_tests/statements.test.ts` (`cella test slice account-transaction`): from a small journal, the income
statement sums a span's entries, its result the income less the expenses,
two months adding up to both; the balance sheet balances at every end,
its result of the period the income statement's; a line's accounts add
up to it. `_tests/evolve.test.ts`: a fixture log folded by its fold and
replayed by its evolve gives the same carries, each entry in the journal
on its date and each account it opened in the chart, and evolve refuses
an entry carried twice. `_tests/conformance.test.ts` replays a fixture
log holding `carried` at every version through its upcaster chain into
its evolve. `_tests/reads.test.ts`: the trial balance reads each account
and its lines as its reader, a member her own capital account and the
line on it and not the coop's bank, which she reads in no circle, and
one who reads neither no row of either. `_tests/bound.test.ts`: a post and a
correction each refuse an actor holding `record-entry` over one line's
account's circle and not over another's, naming it, and let them once
they hold it over both; a write naming no line binds none, and a line
naming an account not there is refused as such.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: the chart, its months and the statements' rubrics through account's `account.accounts`, `account.months` and `account.sheets`, and the journal through transaction's `transaction.entries` and `transaction.lines`, each reading as its reader, the Entries port's `load` and `against`'s replay check among them, so `balance` shows each account and line only to whoever reads it and the line check judges a line as its writer reads the chart, and the entry check an entry by its own date as its writer reads the months. Its guards, `cashless`, `restores` and `carries`, judge an entry's lines and the chart past what any actor reads, through the feats' guard queries, `transaction.journal_entries`, `transaction.journal_lines` and `account.whole_chart`, which only `cella_guards` reads. Its analytical contract reads the journal and the chart through the feats' own contracts (below).

It says whose an account's lines are (`server/drivers/pg/005-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)), registered in `cella.reach` for `transaction` in both forms: `held(reader)`, the codes of every account whose lines the reader reads, which the journal's row-level policy asks once per query through `cella.reached`, and `holds(code, reader)`, whether one account is among them, which `cella.reaches` asks; `holds` reads `held`, so the two answer alike by construction. Each reads the chart as its owner and answers only for the reader, naming only accounts they read in the chart itself: a line on an account no one holds reads for whoever reads in its circle, as every member reads the assembly's, and for no one with no mandate, one on a capital account for its holder and capital's readers. `balance` reads as its reader, each account whole where its lines are; `statement` and `agrees` run as their owner, so the statements by rubric and whether the trial balance agrees are the whole journal's for every member, `statement` declared `audience: shared by sheet, id` ([reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)), while an account's `figures` read as its lines.

## Code

Account-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, a balance and its tone, its rules, and its evolve |
| `server/ports/` | interfaces | `Entries`, what its handler needs of storage |
| `server/handlers/` | handlers | `carry`, taking a list, handed the port, and `carrying`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Entries` port, the circle and the date an entry is booked on; its reads of balances, ledgers and entries; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its FEC importer, its write bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Balance`, `Entries`, `Month` and `Movements` |
| `client/api/views/` | app | its extension of the accounts, periods and transactions collections, which the shell mounts; `./app` |

`carry` reaches the database only through the `Entries` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds each account's debits, credits and balance to the chart, from
`account_transaction.balance`, with whether the whole trial balance agrees
(`agrees`, the collection's `about`) as the collection's status; an
account's balance, its debits, credits and balance with the latest
lines posted to it, the panel its overview opens on, and its ledger,
every line posted to it, in a Ledger tab; and a period's entries summed,
how many and what they moved, the panel its overview opens on, and
every entry dated in its month as its reader reads the journal, each
with what it moved, in an Entries tab. The financial
statements are the `report` feat's.

Each entry in the journal wears its category as a chip, the chart's
names of the income or expense accounts it posts to, else, for a
payment or a return, of its non-cash accounts, "Members" where one is
held: green what came in, amber what was spent, plain a move. It comes
from `about()` (`server/drivers/pg/007-about.sql`), one pass over every line as its
owner, declared `audience: shared by id, category, flow`, which the
list joins onto the entries its reader reads; reading each line by its
row-level policy again took the list seconds.

Its pages and blocks draw only the UI core's own components: its
Ledger, Entries and Balance panels are the kit's `Table` and `Value`
kinds; no raw element, no `class=` and no `Intl` of its own. A negative
balance's tone is its own, `balanceTone` in `shared/models/balance.ts`, never
a literal in a block's markup.

## Lanterne

July to September 2026 are closed; October to December are open. The
seeded books give the bank, `512`, its one cash account, 39 190,40 € and
clients 57 180 €. A post touching `512` is refused; Julien pays suppliers
through pay. The statements: a loss of 22 860 € over the
third quarter, which paid three months' wages against two quarters'
invoices, and of 265 € over 2026 so far, after October's approved expenses; a
balance sheet of 97 001,80 €,
with the 2025 result of 61 400 € still to distribute.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `account_transaction.movements` to the analytics shell: the journal by account and day, what every statement and the trial balance sum. It sums transaction's `transaction.postings`, what each entry posted to each account, by day, and a member's capital account into its parent's code by account's `account.held`, so no row is one member's. It is shared by `code` and `day`. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it. It reads the feats only through their contracts, never their tables: a contract's view reads as its owner, and Postgres reads a reader's query nested in it as `cella_analytics`, which reads the feats' contracts and none of their other queries ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)). `_tests/contract.test.ts` holds its rows equal to the journal's lines summed by their accounts, as it read them before.
