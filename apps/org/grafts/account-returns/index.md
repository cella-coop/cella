+++
title = "account-returns"
updated = 2026-12-23
+++

A year's surplus is approved only once its books are closed, and its
interest share is drawn at the rate the capital's terms pay, shown
beside art. 14's ceiling at the assembly that approves it. The period,
the capital's terms and the TMO are an account's and the distribution
returns'; neither feat sees both, so the guard, the rate and the
ceiling beside it are this graft's. Declared by `returns`. It has no
table of its own.
## Guards

- `account_returns.closed`, on `returns:distribution:approve`: every
  period of the distribution's year is closed, or the refusal names the
  year and the first period still open: `2025 has a period still open:
  2025-12. Close every period of the year before approving its
  surplus.`

Its guard reads every period of the distribution's year, several
records of the account feat's, so its one condition is a rule declared
`sqlOnly` with why in `shared/models/rules.ts`, and its one `WHEN` is
SQL's alone ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)). The
guard stays hand-written SQL, the authority, and its `THEN` says the
rule's words, its reason and its fix with the values it read, the year
and the first period of it still open. Its driver,
`server/drivers/pg/rules.ts`, lists the guard with the columns the
rule's words name, and `_tests/conformance.test.ts` (`cella test
conformance account-returns`) holds every guard it registers listed,
its `WHEN` its rule's, and its `THEN` the rule's words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Reads

- `account_returns.rate(year)` (`server/drivers/pg/002-interest.sql`): the highest
  rate of interest, in percent, the capital earns on a year's surplus:
  the rate of the capital's terms governing the year's last day
  (`account.interest_for`); where they set none, as terms adopted before
  the account feat held the rate do not, the rate of the work share's
  terms governing the year (`returns.adopted`); or 0 where neither does.
  `account-membership-returns-transaction`'s guard caps the interest
  share by it.
- `ceilings(db, distributions)` (`server/drivers/pg/ceiling.ts`): for
  each distribution it reads, in their order, its year's rate,
  `account_returns.rate`, and art. 14's ceiling at the assembly that
  approves it, held the year after its year, from account's
  `account.ceiling`: the ceiling, or the first year of the TMO missing
  where one of the three is not held, or neither in a jurisdiction
  whose data holds no TMO. A distribution the reader cannot read, or
  that is not there, is null.

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: a distribution's year through returns' `returns.booked`, the months of the books through account's `account.months`, the work share's terms through returns' `returns.adopted` and the ceiling through account's `account.ceiling`, each reading as its reader. Its guard runs as `cella_guards`, which reads every row of them, so it judges every period of the year, and needs no guard query.

## Calls

The graft declares no command: its rule and guard are SQL's alone, so
it has no call to take a list. Its read of the rate and the ceiling,
`ceilings`, takes the distributions it reads and answers one for each,
in their order, in one query for the call. It is held by
`tools/calls.mjs` as it stands, so a call it gains is held plural from
its first ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Code

Account-returns is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its rule, and a year's rate and ceiling as a distribution's page shows them |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its guard, listed with the columns its rule's words name; its read of the rate and the ceiling |
| `server/api/` | api | its slice; `./api` |
| `client/api/views/` | app | its extension of the distributions collection, which the shell mounts; `./app` |

It has no handler and no port. Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to a distribution's page, beside its other properties, the rate
of interest the terms pay on its year, `Interest at most 3.5 %`, and
art. 14's ceiling at the assembly the year after, `Ceiling in 2026
5.36 %`, the ceiling shown to the hundredth, rounded down, so a rate
within what it shows is within the ceiling; where a year of the TMO is
missing it says so, `No TMO held for 2022`, and in a jurisdiction
whose data holds no TMO it shows no ceiling. It refuses nothing: that
the rate is within the ceiling is the members' to adopt.

## Lanterne

The books moved here on 1 July 2026, so no period of 2025 is kept here,
and the 2025 distribution is approved on the books the previous tool
closed. The founding assembly's capital rule marks no rate of interest,
so 2025's 3,5 % is read from the work share's terms, `m-2021-001-44`,
which its page shows beside the 5,36 % ceiling at the 2026 assembly.

Slice tests: `_tests/ceiling.test.ts` (`cella test slice
account-returns`) reads a distribution of 2025 under terms paying 3.5 %
beside the 5.3633333333333333 % ceiling at the 2026 assembly, shown
5.36, one of 2023 naming 2021, the first year of the TMO its 2024
assembly lacks, and a distribution not there as null; the guard is
covered by the `finance` scenario, which names its owner among the
guards the approval ran, and the rate by
`account-membership-returns-transaction`'s `interest.test.ts`.
