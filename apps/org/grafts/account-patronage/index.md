+++
title = "account-patronage"
updated = 2026-11-23
+++

A year's surplus is approved only once its books are closed, and its
interest share is drawn at the rate the capital's terms pay. The period
and the capital's terms are an account's and the distribution
patronage's; neither feat sees both, so the guard and the rate are this
graft's. Declared by `patronage`. It has no table of its own, and no
shell.

## Guards

- `account_patronage.closed`, on `patronage:distribution:approve`: every
  period of the distribution's year is closed, or the refusal names the
  first one still open.

## Reads

- `account_patronage.rate(year)` (`sql/002-interest.sql`): the highest
  rate of interest, in percent, the capital earns on a year's surplus:
  the capital's terms (`account.interest_for`) on
  the year's last day, the latest that set one; or, for a year no
  capital terms set one, as terms adopted before the account feat held
  the rate do not, the rate of the work share's terms governing the
  year (`patronage.terms`); or 0, from none, where neither governs it.
  `account-membership-patronage-transaction`'s guard caps the interest
  share by it.

## Lanterne

The books moved here on 1 July 2026, so no period of 2025 is kept here,
and the 2025 distribution is approved on the books the previous tool
closed. The founding assembly's capital rule marks no rate of interest,
so 2025's 3,5 % is read from the work share's terms, `m-2021-001-44`.

Slice tests: none of its own; the guard is covered by the `finance`
scenario, which names its owner among the guards the approval ran, and
the rate by `account-membership-patronage-transaction`'s
`interest.test.ts`.
