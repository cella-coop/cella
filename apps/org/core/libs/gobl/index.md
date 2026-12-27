+++
title = "GOBL"
updated = 2026-12-26
+++

GOBL, the Go Business Language, as cella reads and writes it
(`@cella/org-gobl`): the shape of a GOBL invoice and the decimals GOBL
writes, for a feat's codec to map its own document to and from. It is a
core library so a standard's churn before its 1.0 stays inside one
library and the codecs that use it ([standards](../../../../../_corpus/doc/architecture/locales.md#standards)).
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

## UBL

`toUbl(invoice)` writes a GOBL invoice as a UBL 2.1 invoice, as EN 16931
and Peppol BIS Billing 3.0 lay one out, which Norway's EHF Billing 3.0
is (`customization`, `profile`): its number, days, currency and what it
bills for as its note; each party's Peppol endpoint from its inbox, its
address, its VAT number and its legal name, and France's SIREN as its
legal registration, scheme 0002; its VAT by rate, each in EN 16931's
category, S above nothing, Z at nothing and O where it is not subject to
VAT; its totals; and each line, its quantity in units (C62), amount,
name, VAT and price. `fromUbl(xml)` reads one back into the same parts,
or refuses it with why (`Unread`): a document that is no UBL 2.1
Invoice, by its root's name and namespace, a type but a commercial
invoice (380), an amount in another currency than the document's, and
anything GOBL's parts here cannot hold, each named by its path. What it
reads is a list of the elements it carries, at every depth: under the
root, each party, each tax and each line's item and price. An element
holding a value that is on no list is refused, never dropped: an
allowance, a charge, a prepaid amount, a price for more than one unit,
a buyer's reference, a means of payment, and a party's, a tax's or an
item's field the parts have no place for. An element on a list but read
once is refused where it comes twice, and so is what the parts would
read as less than it says: a tax scheme but VAT, a VAT category but S, Z
and O or one its rate contradicts, a document subject to VAT in part, a
line numbered other than its place from 1, the number GOBL gives it, a
quantity in a unit but one (C62), a party's trading name apart from its
legal name, a legal registration in a scheme but SIREN's, an item with
both a name and a description, two due dates that differ, and a UBL
version but 2.1. A document is subject to VAT where its taxes or its
lines name a category but O, so a line's rate is never read as none;
one that is not keeps no tax in GOBL's parts, so `fromUbl` judges its
one subtotal itself, never setting it aside: a second subtotal, a
taxable amount but the sum of its lines, and a tax or a VAT but nothing
are refused. Both are pure.

Its XML is written and read by hand, with no dependency (`xml.ts`): an
element is named by its local name, its namespace prefix dropped, since
UBL's names are unique within it, and the root keeps the namespace it
declares, which `fromUbl` judges; comments, a declaration, a doctype,
CDATA and XML's entities are read, and anything malformed is refused
with its line.

## Tests

`ts/_tests/gobl.test.ts`, run by `cella test slice gobl`: amounts in EUR,
ISK and KWD written and read back, refused past their decimals; rates and
quantities by their digits; a line's amount and VAT rounded by each mode
as the notary rounds them; addresses to parts and back, the same lines;
and an invoice to UBL and back, an allowance, a credit note, a price in
another currency, a buyer's reference, a means of payment, a party's, a
tax's and an item's element it does not carry, a root in another
namespace and malformed XML each refused by name.
