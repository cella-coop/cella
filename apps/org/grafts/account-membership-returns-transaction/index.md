+++
title = "account-membership-returns-transaction"
updated = 2026-12-22
+++

The work share employed in the associates' capital: once a year's
distribution posts, what each associate's part buys in shares is
credited to their capital account, by an effect citing it, and added to
the shares they hold; what each worker's part became, their own
statements, and the year's return to the federation. It joins four
feats because crediting a share needs the capital account (account), the
associate (member), the part (returns) and the entry (transaction); it
builds on `account-membership-returns` for the split and
`returns-transaction` for the distribution's entry. Declared by
`returns`.

Each line it posts names an account role, its code in the
jurisdiction's chart from `transaction.code`, and the parent of the
members' capital accounts its own, `paid-capital`, from `account.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); the codes below are France's, Lanterne's.

## Schema

`account_membership_returns_transaction` (`server/drivers/pg/`):

- `credit`: what each associate's part of a distribution's work share
  bought: the shares, their value in the distribution's `currency`,
  which the employing write's payload carries, the capital account they
  credit, the day they are blocked until and the entry that posted them, one per
  associate and distribution.
- `employable(distribution)`: the associates whose part of a distributed
  split buys shares and who are not credited yet, in the order of their
  capital accounts. It runs as its owner, since whoever approved the
  split may read no colleague's part, and says no more than who, and
  that only to whoever reads the distribution in its circle and to a
  write; it is declared `audience: shared by ref` ([reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)).

No trigger credits a distribution: what `424` owes in shares is paid
out by the writes that follow it, and what it still owes after them is
paid in cash, through a write of its own, not built.

The app role may select and insert; the guards role may select.

The graft keeps no link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): a credit
is a capital line, a record of its own commented `'record: …'`, and no
row of it only links an associate to a part or an entry. So it names
its owning circle, `circle`, a foreign key into core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

## Commands

`returns:part:employ` (ordered, `approve-distribution` by motion), the returns feat's, whose
handler is this graft's `employ`: what an associate's part of a
distributed split buys in shares, as `account_membership_returns.split`
gives it, posted on the verdict date through the journal's `record`,
`424` (the work share owed) debited and their capital account under
`1013` credited, recorded in `credit`, and added to the shares they hold
by the membership feat's `crediting`. Its payload names the
distribution, the member, the entry and the motion; the guard reads the
shares and their value from the row the write made. It cites the motion
that approved the split, which `motion-returns` checks.

## Reactions

- To `returns:distribution:distribute`: `employ`, once for each
  associate `employable` names, in turn, each an effect citing
  the distribution in its transaction, its actor whoever signed the approval,
  and citing the same motion. A refused one is forgone, leaving the
  distribution and every other credit settled, and says why; what
  it would have bought stays owed in `424`. Where no associate's part
  buys a share, no write is made.

## Guards

- `account_membership_returns_transaction.employs`, on
  `returns:part:employ`: the member's part of the distribution buys
  shares, as the split gives on the verdict date; this write made their
  one credit, of exactly those shares at that value, blocked until the
  day the law sets, on a capital account under `1013` they hold, not
  frozen; and its entry posts exactly `424` debited and that account
  credited by it, and no other line, so it touches no cash account. That
  the shares were added to what the member holds is not checked: the
  membership feat keeps no history of a member's shares to read it from.
- `account_membership_returns_transaction.interest`, on
  `returns:distribution:approve` (`server/drivers/pg/007-interest.sql`): the
  interest share is at most the rate of the members' capital
  `account_returns.rate` gives the year, the capital's terms' or,
  where they set none, the work share's, to the cent below (loi n°
  47-1775, art. 14). The capital is what the journal holds on the day the
  split is approved (`returns_transaction.capital`), before the shares
  the work share buys; a year no terms govern pays no interest. It is
  this graft's as the lowest existing graft that sees account, returns
  and the journal: the guard needs no membership. That the rate is
  within art. 14's ceiling, the TMO plus
  two points, is not checked: the TMO is the account feat's French
  data, and no guard reads it.

The employ guard's conditions are this graft's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
the order above: the part buys shares, the write credited them, as the
split gives, to an open capital account of the member's. Whether the
entry posts exactly those lines reads its lines, several records, and is
`sqlOnly`, as is `interest` whole, which reads the distribution's
portions and the journal's capital. The employ guard stays hand-written
SQL, the authority, and each `THEN` says its rule's words, its reason
and its fix with the values it read, a `sqlOnly` rule's among them: the
distribution, the account the credit names, the entry, and the code of
the work share owed, the jurisdiction's chart's, never the member, so a
refusal reads the same in the preview and from the notary; the employ's
handler refuses a part that buys no shares in the same words. The
driver, `server/drivers/pg/rules.ts`, lists both guards, and
`_tests/conformance.test.ts` (`cella test conformance
account-membership-returns-transaction`) holds the employ guard's `WHEN`s
equal to its rules compiled and its `THEN`s to their words, refusing and
allowing as `decide` does over generated states, by the same rule and
in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A part employed in shares folds by
`account_membership_returns_transaction.fold_employ`
(`server/drivers/pg/005-folds.sql`, [folds](../../../../_corpus/doc/architecture/commands.md#folds)): the entry
by `transaction.fold_record`, the credit as its entry keeps it, and
what the member holds once it credits them by `membership.fold_credit`,
as its handler calls `record` and `crediting`. Its payload keeps the
credit and the entry for it, the shares and the amount of the credit as
their commitments, their member the subject (`server/drivers/pg/006-personal.sql`),
and the entry's lines as theirs, so no entry shows a member's part in
plain; and what the member holds after it, as the register every member
reads shows it, from which the shares it bought follow, an open question
([trust](../../../../_corpus/doc/trust.md#personal-data)).

Its evolve, `shared/models/evolve.ts`, makes the same credits from its
own domain event, `employed`, read by its own payload keys, in the
currency its entry names, the coop's base where it names none, from the
rows the founding carried. A credit's shares and amount it holds as the
commitments the log keeps, as the fold applies them, and an erasure of
the member's `books` data takes their commitments, as its fold does. It
refuses, as the folds and the table's key do, a write that keeps no
posting and a part credited twice. The entry is the transaction feat's
evolve's to post and what the member holds the membership feat's to
evolve, from the same entry: `crediting` reads, by this graft's keys,
what the member holds once it credits them, which membership's evolve
applies as its `credited`, as the fold calls `membership.fold_credit`.
Its entries carry the version of `employed` and of membership's
`credited` beside the journal's `posted`, registered in `005-folds.sql`
([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test, every column but each credit's
circle, its shares and amount by the commitments the fold applied
([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

Its command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: `employ` is the
returns feat's `returns:part:employ`, atomic `false` as its label in
the returns feat's `shared/models/commands.ts` declares, each
associate's part of a call standing alone, and its api names it
`employPart`, the function that op names. A call of several is one
entry, signed once, each item recording its own entry through the
transaction feat's published write in its own savepoint; a call of one
is the write it always was, and the reaction to a distribution writes
each part as a call of one. Decide and evolve stay singular, the
handler mapping them over the call's items. Its reads of a statement's
employed shares, a year's figures and a member's statements take the
ids they read and answer one value for each, in their order.

`employ` loads, decides, evolves and appends
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)): it loads
the member's credit of the distribution as evolve holds it, with the
actor and the verdict date, and their part; records the entry in the
journal by the transaction feat's `record`, a published write; reads the
command as its domain event, `employed`, and evolves the credit loaded by
it; appends the credit evolve made, its shares and amount as the write
knows them, refused where another write credited the part since the
load; and adds the shares to what the member holds by the membership
feat's `crediting`, a published write. Its rules are judged by its guard
as the notary settles the write, the authority, since it reads what the
payload only commits to from the row the write appended.

## Tests

`_tests/credit.test.ts` (`cella test slice
account-membership-returns-transaction`): no trigger credits a
distribution, so its entry posts the split alone; `employ` credits half
of an associate's part in whole shares, in an entry of its own, adds
them to what they hold, and names no worker who is no associate, who is
owed all of theirs; a credit posting anything beside `424` and the
capital account, or a second one for the same part, is refused.
`_tests/interest.test.ts`: interest under the capital terms' rate of
the capital passes and over it is refused; a year no capital terms set a
rate for is capped by the work share's terms', and one no terms govern
pays none.

`_tests/evolve.test.ts`: a fixture log folded by its folds and replayed
by its evolve gives the same credits, row for row, and the same
commitments, and membership's evolve, handed `crediting`, the same
shares held, from the rows the founding carried; evolve refuses a write
keeping no posting and a part credited twice.
`_tests/conformance.test.ts` replays a fixture log holding each of its
events at every version through its upcaster chain into its evolve.

## Reads

A credit reads as the member's capital account does, for the member and capital's readers (`server/drivers/pg/002-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)). The year's return to the federation, `federation(distribution)` (`server/drivers/pg/003-return.sql`), runs as its owner: its counts and sums are the coop's, whole for every reader, and name no one, so it is declared `audience: shared by year` ([reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)).

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: the members through membership's `membership.roster`, the capital accounts through account's `account.accounts`, the distributions and the statements through returns' `returns.booked` and `returns.statement`, and the journal through transaction's `transaction.entries` and `transaction.lines`, each reading as its reader, so `employed` shows what a worker's part became only to whoever reads their statement, and their capital account's movements only to whoever reads its lines. `employable` and `federation` read them as their owner, saying only who and the coop's totals; its guards, `employs` and `interest`, read them as `cella_guards`, who reads the whole, so they need no guard query. Its analytical contract's `posted` sums what its entries posted through transaction's contract, `transaction.postings`, a member's capital account into its parent's code by account's, `account.held`, never the journal's or the chart's tables, as a contract reads as its owner and Postgres reads a reader's query nested in it as `cella_analytics` ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)); `_tests/contract.test.ts` holds its rows equal to its entries' lines summed by their accounts, as it read them before. `_tests/credit.test.ts` holds that, read whole, a worker's credit is their capital's one movement, and one in no circle reads nothing of their part.

## Code

Account-membership-returns-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a credit, a statement's employed shares and the year's figures, their tones, its rules, and its evolve |
| `server/ports/` | interfaces | `Credits`, what its handlers need of storage |
| `server/handlers/` | handlers | `employ`, taking a list, `employing`, one item's write, as another composes it, and `credited`, the reaction to a distribution, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Credits` port, a worker's part, the member's credit as evolve holds it, the credit appended and who is employable; its reads of statements and figures; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Employed`, `Return` and `Statements` |
| `client/api/views/` | app | its extension of the statements, distributions and people collections, which the shell mounts; `./app` |

Its handlers reach the database only through the `Credits` port, opened
on the write's transaction, and `credited` on the connection it is
handed to find who is employable ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to a statement, in an Employed tab once its year is distributed,
what the part became:
owed in cash, until a write pays it out, in shares and how many,
blocked until when, and the capital account's movements with the
balance after each. Adds to a person's Membership tab, for the member alone, their
work share statements: each year's part, what it buys in shares and
what it pays, as credited once distributed. Finance reads every
statement in the `statements` collection, and a member their own, its
related links naming the entry that employed the part in shares. Adds
to a distribution's page, under a Return tab once it is distributed,
the year's return to the federation, each figure labelled in
English: the surplus and its split (loi n° 78-763, art. 33), the workers sharing the work share and
the associates among them, what it employed in shares and owed in cash
(Code du travail, art. R3323-11, L3324-10), the legal reserve and the
highest capital, the associates and the capital, and the capital the
employed associates hold, each with its source and whether it was
checked, and the whole as CSV. Which figures the CG SCOP's annual return
and its cooperative review ask for is not verified against their
forms, nor the article setting the employees' 51 % of the capital.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=` and no `Intl` of its own. Its tones are its own,
in `shared/models/returns.ts`: `distributedTone`, a statement's; `verifiedTone`,
a figure's, never a literal in a block's markup.

## Lanterne

The ten credits that follow the 2025 distribution, each signed by
Camille, who approved it, buy the ten members 270 shares, 13 500 €,
blocked until 1 June 2031, and leave 14 130 € to pay in cash. Approving
2025 finds 13 000 € of capital, so the 3,5 % `account-returns` reads
from the work share's terms allows 455 € of interest, and the split pays
448,22 €.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `account_membership_returns_transaction.credits` to the analytics shell: what each distribution credited to the members' capital, summed over every member, and the last day its shares are blocked until; and `account_membership_returns_transaction.posted`, what each distribution's entry and the credits that follow it posted, account by account, a member's capital account summed into its parent's code, which the `report` feat's federation figures read. Both are shared: `credits` by `distribution` and `currency`, the distribution's, which its amount names, `money: currency`, and `posted`, held to the base, `money: base`, by `distribution` and `code`. `credits` is counted: `account_membership_returns_transaction.credits_contributions` holds each member's credit, its shares and its amount, read by account's powers, which only the port reads, to withhold a distribution from a reader where open books does not share it; `posted`, the journal's, is not yet ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
