+++
title = "VAT"
updated = 2026-12-28
+++

A document's lines, their amounts and their VAT (`@cella/org-vat`), the
one way every feat that bills or is billed counts them, so an invoice the
coop issues and a bill it receives add up alike. The `invoice` and
`bill` feats each keep their own lines in their own schema and take the
arithmetic from here, never from each other.

## SQL

The vat library has no SQL of its own: the two pure functions every
feat's SQL calls are the notary's, in `cella.*`
(`core/notary/sql/023-lines.sql`), since a core library makes nothing
outside its own schema and a feat reads no core library's schema but
the circles' and the register's
([architecture](../../../../../_corpus/doc/architecture/sql.md)):

- `cella.line_amount(quantity numeric, unit_price bigint)`: a line's
  amount in cents, its quantity times its unit price rounded to the cent by the
  coop's rounding mode, `cella.rounding()`.
- `cella.line_vat(amount bigint, rate numeric)`: the VAT on a line's
  amount at a rate in percent (`5.50`), rounded to the cent by the same
  mode. A document's
  VAT is the sum of its lines' VAT, so its VAT by rate adds up to it.

## Rates

Each jurisdiction's VAT rates, by its country's ISO 3166-1 code, are the
library's (`rates`): its standard rate and its reduced ones, highest
first, in percent as a form types them.

| Country | Standard | Reduced | Law |
|---|---|---|---|
| `FR` | 20 | 10, 5.5, 2.1 | Code général des impôts, art. 278 to 281 nonies |
| `ES` | 21 | 10, 4 | Ley 37/1992 del IVA, art. 90 and 91 |
| `US` | 0 | none | no federal or state VAT |
| `GB` | 20 | 5, 0 | Value Added Tax Act 1994, s. 2, 29A and 30 |

Spain's are the state's VAT, in the peninsula and the Balearic Islands;
the Canary Islands, Ceuta and Melilla levy their own taxes in its place,
and the library holds none of them. The UK's zero rate is a rate, the
lowest of its reduced ones, apart from a supply exempt from VAT, which
bears none. All three countries round a line's VAT to the cent, a half
cent away from zero (in Spain by Ley 46/1998, art. 11; in the UK one of
the ways HMRC's VAT Notice 700, section 17.5.1, allows, kept
consistently), which is the coop's rounding mode unless its record
names another.

The United States levies no VAT, so a line in a coop there carries a
rate of 0 unless it names another, and its VAT is nothing; what a sale
owes is its state's and locality's sales tax, which no table of the
library holds: an invoice reads it from a rate service at the sale's
destination, through invoice's `Rates` port
([sales tax](../../../feats/invoice/index.md#sales-tax)), and its line
carries it as its rate.

Canada levies the GST, 5 %, a value-added tax, and five provinces levy
their own beside it: Ontario, Nova Scotia, New Brunswick, Newfoundland
and Labrador and Prince Edward Island the HST in its place, the federal
part and the province's in one rate, 13 % in Ontario, 14 % in Nova
Scotia and 15 % in the others, and Quebec the QST, 9.975 %, beside it.
The library keys each province by its ISO 3166-2 code, `CA-QC`, its
standard rate the GST and its own summed, 14.975 % in Quebec, so a line
carries one rate, posted to one account, as a US line's sales tax is;
each holds 0 % as its reduced rate, a zero-rated supply's. The provinces
whose sales tax is a retail one, British Columbia's, Manitoba's and
Saskatchewan's PST, which no input tax credit recovers, are not VAT and
not held: a line there carries the GST alone. `standard(of)` reads the
build's province, `subdivision` in `@cella/org-db`, before its
country, and a province the library holds no rates for falls back to
its country's.

## TypeScript

- `Line`: a line as a write's request holds it: its description, its
  quantity as a decimal in text (`2.5`), its unit price in cents and its
  VAT rate in thousandths of a percent, `vat_thousandths` (`5500` for
  5,5 %, `9375` for a Californian 9,375 %), since a signed request holds
  integers only. It is a member each command's contract added beside the
  one in hundredths it held before, `vat_rate` (`550`), which a line
  still sending only that is read by, until every caller has moved and
  a later change retires it; where a line sends both, the thousandths
  are its rate ([V. Evolution](../../../../../_corpus/doc/architecture/axioms.md#v-evolution)).
- `Taxed`: the net at one rate and the tax on it, in cents, as a
  document's VAT by rate reads.
- `rates` and `standard(of)`: each country's rates, and a province's
  where it levies its own, and the standard one, the build's province's,
  else its country's, where none is named; a province it holds none for
  takes its country's, and a country it holds none for is refused by its
  code.
- `lines(form, rate)`: the lines a form types, each field repeated once
  per line in order (`description`, `quantity`, `unit_price` in euros,
  `vat_rate` in percent with up to three decimals, read by
  `thousandths`, so a typed 8,875 % holds, `rate` where it is left
  empty, the build's country's standard rate unless it names another); a
  line without a
  description is dropped, and no line at all is refused. The fields it
  reads are `lined`, each a list of texts, which a slice whose form
  reads its lines by it declares beside its own
  ([rest](../../../../../_corpus/doc/architecture/shells.md#rest)).
- `priced(param)`: the SQL that reads the lines a write's request holds,
  passed as JSON in the parameter named, into rows numbered from 1 with
  each line's `amount` and `vat` in cents and its rate in percent, its
  thousandths divided by 1000, by
  `cella.line_amount` and `cella.line_vat`. A handler inserts its lines
  and sums its document's net and VAT from it, inside its own write.
