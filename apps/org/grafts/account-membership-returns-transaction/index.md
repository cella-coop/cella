+++
title = "account-membership-returns-transaction"
updated = 2026-12-16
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
([account roles](../../../../_corpus/doc/architecture.md#account-roles)); the codes below are France's, Lanterne's.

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
  write; it is declared `audience: shared by ref` ([reading](../../../../_corpus/doc/architecture.md#reading)).

No trigger credits a distribution: what `424` owes in shares is paid
out by the writes that follow it, and what it still owes after them is
paid in cash, through a write of its own, not built.

The app role may select and insert; the guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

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
  two points, is not checked: the TMO is not known here.

The employ guard's conditions are this graft's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), in
the order above: the part buys shares, the write credited them, as the
split gives, to an open capital account of the member's. Whether the
entry posts exactly those lines reads its lines, several records, and is
`sqlOnly`, as is `interest` whole, which reads the distribution's
portions and the journal's capital. The driver, `server/drivers/pg/rules.ts`,
lists both guards, and `_tests/conformance.test.ts` (`cella test
conformance account-membership-returns-transaction`) holds the employ
guard's `WHEN`s equal to its rules compiled, and refusing and allowing as
`decide` does over generated states.

## Folds

A part employed in shares folds by
`account_membership_returns_transaction.fold_employ`
(`server/drivers/pg/005-folds.sql`, [folds](../../../../_corpus/doc/architecture.md#folds)): the entry
by `transaction.fold_record`, the credit as its entry keeps it, and
what the member holds once it credits them by `membership.fold_credit`,
as its handler calls `record` and `crediting`. Its payload keeps the
credit and the entry for it, the shares and the amount of the credit as
their commitments, their member the subject (`server/drivers/pg/006-personal.sql`),
and the entry's lines as theirs, so no entry shows a member's part in
plain; and what the member holds after it, as the register every member
reads shows it, from which the shares it bought follow, an open question
([trust](../../../../_corpus/doc/trust.md#personal-data)).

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

## Reads

A credit reads as the member's capital account does, for the member and capital's readers (`server/drivers/pg/002-reads.sql`, [the pattern](../../../../_corpus/doc/architecture.md#sql)). The year's return to the federation, `federation(distribution)` (`server/drivers/pg/003-return.sql`), runs as its owner: its counts and sums are the coop's, whole for every reader, and name no one, so it is declared `audience: shared by year` ([reading](../../../../_corpus/doc/architecture.md#reading)).

## Code

Account-membership-returns-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a credit, a statement's employed shares and the year's figures, their tones, and its rules |
| `server/ports/` | interfaces | `Credits`, what its handlers need of storage |
| `server/handlers/` | handlers | `employ`, `employing`, the write as another composes it, and `credited`, the reaction to a distribution, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Credits` port, a worker's part, whether it was credited, the credit recorded and who is employable; its reads of statements and figures; and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`) and its analytical contract; `./api` |
| `client/components/` | components | `Employed`, `Return` and `Statements` |
| `client/api/views/` | app | its extension of the statements, distributions and people collections, which the shell mounts; `./app` |

Its handlers reach the database only through the `Credits` port, opened
on the write's transaction, and `credited` on the connection it is
handed to find who is employable ([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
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

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `account_membership_returns_transaction.credits` to the analytics shell: what each distribution credited to the members' capital, summed over every member, and the last day its shares are blocked until; and `account_membership_returns_transaction.posted`, what each distribution's entry and the credits that follow it posted, account by account, a member's capital account summed into its parent's code, which the `report` feat's federation figures read. Both are shared: `credits` by `distribution` and `currency`, the distribution's, which its amount names, `money: currency`, and `posted`, held to the base, `money: base`, by `distribution` and `code`. `credits` is counted: `account_membership_returns_transaction.credits_contributions` holds each member's credit, its shares and its amount, read by account's powers, which only the port reads, to withhold a distribution from a reader where open books does not share it; `posted`, the journal's, is not yet ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
