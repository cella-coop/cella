+++
title = "GOBL"
updated = 2026-12-22
+++

GOBL, the Go Business Language, as cella reads and writes it
(`@cella/org-gobl`): the shape of a GOBL invoice and the decimals GOBL
writes, for a feat's codec to map its own document to and from. It is a
core library so a standard's churn before its 1.0 stays inside one
library and the codecs that use it ([standards](../../../../../_corpus/doc/architecture.md#standards)).
It knows no feat, keeps no state and does no I/O, and depends on
nothing but [db](../db/index.md)'s currencies and money.

## The invoice

`Invoice` is GOBL's `bill/invoice` in its draft-0 schema
(`https://gobl.org/draft-0/bill/invoice`), as much of it as cella writes
and reads, each name GOBL's own, so a document it holds is a GOBL
document:

| Part | Holds |
|---|---|
| `type`, `series`, `code`, `issue_date`, `currency` | `standard` or `credit-note`; the number within its series; the day it was issued; its ISO 4217 currency |
| `supplier`, `customer` | each a `Party`: its `name`, `tax_id` (a country and the code after its prefix), other `identities` (France's `SIREN`), `addresses` and `inboxes`, where it receives documents, a Peppol participant's scheme and code |
| `lines` | each its number `i`, `quantity`, `item` (`name`, `price`), `sum`, VAT `taxes` (`cat`, `percent`) and `total` |
| `payment.terms.due_dates` | the day it is due, the amount and its percent |
| `totals` | `sum`, `total`, `taxes` by category and rate (`base`, `percent`, `amount`), `tax`, `total_with_tax` and `payable` |
| `notes` | `general`, what it bills for |

## Decimals

Every amount, quantity and percentage in GOBL is a decimal string, and
each is read by string, never through a float:

- `amount(minor, currency)` writes minor units in the currency's own
  decimals, `14400.00` in EUR and `5000` in ISK; `minor(written,
  currency)` reads one back, refused past the currency's decimals, never
  rounded.
- `plain(written)` writes a decimal by its digits alone, `2.50` as `2.5`;
  `percent(rate)` writes a rate as GOBL does, `5.5%`, and `rate(written)`
  reads one back, `20.0%` as `20`.
- `times(minor, quantity, mode)` is a line's amount as the notary's
  `cella.line_amount` makes it, rounded by `mode`, and says whether it
  needed rounding; `tax(minor, rate, mode)` is its VAT as
  `cella.line_vat` makes it ([vat](../vat/index.md)). A codec reads a
  document exactly by them: a line whose sum is not its quantity times
  its price with no rounding is refused.

## Addresses

cella keeps an address as its lines; GOBL keeps parts. `address(text,
country)` maps the lines to them, the first the `street`, those between
it and the last its `street_extra`, and the last, where it starts with a
word holding a digit, the postal `code` and the `locality`; `country` is
the one the lines do not name. `lines(address)` gives the same lines
back.

## Tests

`ts/_tests/gobl.test.ts`, run by `cella test slice gobl`: amounts in EUR,
ISK and KWD written and read back, refused past their decimals; rates and
quantities by their digits; a line's amount and VAT rounded by each mode
as the notary rounds them; and addresses to parts and back, the same
lines.
