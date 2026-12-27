+++
title = "account-membership-returns"
updated = 2026-12-17
+++

What of a worker's part of the work share buys shares: the split of each
part between the associates' capital and cash, whose a statement is, and
the work share's terms read back on a person's page. Declared by
`returns`.

The parent of the members' capital accounts is named by its account role,
`paid-capital`, its code in the jurisdiction's chart from `account.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); `1013` below is France's, Lanterne's.

## Schema

`account_membership_returns` (`server/drivers/pg/`):

- `split`: each worker's part of a year's work share split as the year's
  terms say: an associate employed in the coop (an active member on the verdict date, as `membership.active` says, whose
  capital account is not frozen) takes as many whole shares at the
  share's value (`account_membership.value`) as the terms' percent of their
  part buys, and the rest is paid; anyone else is paid it all (Code du
  travail, art. R3323-11). Shares so taken are blocked until the first
  day of the sixth month after the year, five years on (art. L3324-10).
  It reads today's members and the share's value on the verdict date;
  what a distribution employed when it posted is
  `account-membership-returns-transaction`'s record, whose guard checks it
  against this split.

The app role and the guards role may select.

## Tests

`_tests/split.test.ts` (`cella test slice account-membership-returns`):
an associate's part buys whole shares, blocked until the first of June
five years after the year, and the rest is paid; one whose capital is
frozen, or who is no member, is paid it all.

## Reads

`split` reads as its reader, each worker's row as their part does (`server/drivers/pg/002-reads.sql`).

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: the statements through returns' `returns.statement`, the terms through `returns.adopted`, the capital accounts through account's `account.accounts` and the members through membership's `membership.roster`, each reading as its reader, so `split` shows a worker's row only to whoever reads their statement, and an associate's capital account only where its reader reads it. `_tests/reads.test.ts` holds that a reader in no circle, whose statement none is, reads no split.

## Calls

The graft declares no command. Its read of whose each statement is,
`named`, takes the statements it reads and answers one name for each, in
their order, null where the worker is no member, in one query for the
call; the work share's terms on a member's page, `statutes`, are the
scope's, read once whoever's page it is. It is held by
`tools/calls.mjs` ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Code

Account-membership-returns is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a worker named on a statement's split, and the statutes' clause on shares |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its reads of a statement's split and of the statutes |
| `server/api/` | api | its slice; `./api` |
| `client/components/` | components | `Shares` |
| `client/api/views/` | app | its extension of the statements and people collections, which the shell mounts; `./app` |

It has no handler and no port. Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to a statement its member by name, and to a person's page, under
Membership, how the work share divides and what of it buys shares,
read back as a sentence from the returns terms in force.

## Lanterne

Half of each associate's part buys shares of 50 €, as the founding rules `m-2021-001/43` and `m-2021-001/44` say.
