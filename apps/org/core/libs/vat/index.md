+++
title = "VAT"
updated = 2026-12-28
+++

A document's lines, their amounts and the taxes on them
(`@cella/org-vat`), the one way every feat that bills or is billed counts them, so an invoice the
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
- `cella.line_vat(amount bigint, rate numeric)`: the tax on a line's
  amount at a rate in percent (`5.50`), rounded to the cent by the same
  mode, each levy's on its own. A document's tax is the sum of its lines'
  tax at every levy, so its tax by levy and rate adds up to it.

## Levies

A levy is one tax a jurisdiction levies on a sale (`levies`): its key,
which names its accounts in the journal's data and its place in the
return, the name a document prints for it, and its rates in percent as a
form types them, its standard rate, then its reduced ones, highest
first. Each jurisdiction's levies are the library's, a country's by its
ISO 3166-1 code and a province's by its ISO 3166-2 code where it levies
its own beside the country's or in its place. The first is always its
value-added tax, keyed `vat`, the rate a line carries as its own; a
jurisdiction stacks any number of levies on it, each taxed on the same
net beside it, each a line, an account and a place in the return of its
own.

| Jurisdiction | Levies | Standard | Reduced | Law |
|---|---|---|---|---|
| `FR` | VAT | 20 | 10, 5.5, 2.1 | Code général des impôts, art. 278 to 281 nonies |
| `ES` | VAT | 21 | 10, 4 | Ley 37/1992 del IVA, art. 90 and 91 |
| `US` | VAT | 0 | none | no federal or state VAT |
| `GB` | VAT | 20 | 5, 0 | Value Added Tax Act 1994, s. 2, 29A and 30 |
| `CA` | GST | 5 | 0 | Excise Tax Act, s. 165 and Schedule VI |
| `CA-ON` | HST | 13 | 0 | Excise Tax Act, s. 165(2) and Schedule VIII |
| `CA-NS` | HST | 14 | 0 | the same |
| `CA-NB`, `CA-NL`, `CA-PE` | HST | 15 | 0 | the same |
| `CA-QC` | GST, then QST | 5, 9.975 | 0 | Act respecting the Québec sales tax, s. 16 |
| `CA-BC` | GST, then PST | 5, 7 | 0 | Provincial Sales Tax Act, s. 37 |
| `CA-SK` | GST, then PST | 5, 6 | 0 | The Provincial Sales Tax Act, s. 5 |
| `CA-MB` | GST, then RST | 5, 7 | 0 | The Retail Sales Tax Act, s. 2 |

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
carries it as its rate. A state's and a locality's taxes stacked apart,
as levies of their own, are not yet held.

Canada levies the GST, 5 %, a value-added tax, every province's first
levy. Ontario, Nova Scotia, New Brunswick, Newfoundland and Labrador and
Prince Edward Island levy the HST in its place, the federal part and the
province's in one rate, one levy keyed `vat` on the GST's return and in
its accounts. Quebec stacks the QST, `qst`, 9.975 %, on the GST, taxed on
the price without it and returned to Revenu Québec apart, recovered by an
input tax refund as the GST is by an input tax credit. British Columbia,
Saskatchewan and Manitoba stack their retail sales taxes, `pst`, which no
credit recovers: what a purchase pays of one is its cost. Each holds 0 %
as its reduced rate, a zero-rated supply's, and a line at 0 % bears none
of the levies stacked on its VAT unless it names one.

`stack(of)` reads a jurisdiction's levies, the build's province's where
none is named and the library holds its own, else its country's: the
build's province, `subdivision` in `@cella/org-db`, before its country.
A province the library holds none for takes its country's, and a country
it holds none for is refused by its code. A feat's handler and its reads
name the jurisdiction the database's record holds, `cella.jurisdiction`,
the province's code before the country's.

## TypeScript

- `Levy` and `levies`: one levy, its key, name, standard and reduced
  rates, and each jurisdiction's, the VAT first.
- `stack(of)`, `standard(of)` and `named(levy, of)`: a jurisdiction's
  levies, its standard VAT rate, its first levy's, and the name a
  document prints for a levy, by its key where the jurisdiction does not
  stack it.
- `Line`: a line as a write's request holds it: its description, its
  quantity as a decimal in text (`2.5`), its unit price in cents and its
  VAT rate in thousandths of a percent, `vat_thousandths` (`5500` for
  5,5 %, `9375` for a Californian 9,375 %), since a signed request holds
  integers only. It is a member each command's contract added beside the
  one in hundredths it held before, `vat_rate` (`550`), which a line
  still sending only that is read by, until every caller has moved and
  a later change retires it; where a line sends both, the thousandths
  are its rate ([V. Evolution](../../../../../_corpus/doc/architecture/axioms.md#v-evolution)).
- `Stacked`: a levy stacked on a line's VAT, as a write's request holds
  it in a member of its own beside its lines, `stacked`: the line by its
  number from 1, the levy by its key (`qst`) and its rate in thousandths
  of a percent (`9975`). A line bears only the levies named for it.
- `Taxed`: the net at one rate of one levy and the tax on it, in cents,
  as a document's tax by levy and rate reads.
- `taxed(form, rate, of)`: the lines a form types and the levies stacked
  on them, each field repeated once per line in order (`description`,
  `quantity`, `unit_price` in the base currency, `vat_rate` in percent
  with up to three decimals, read by `thousandths`, so a typed 8,875 %
  holds, `rate` where it is left empty, the build's standard rate unless
  it names another, and `<levy>_rate` for each levy the jurisdiction
  stacks, its standard rate where it is left empty on a line that bears
  VAT, none on one that bears none); a line without a description is
  dropped, and no line at all is refused. The fields it reads are
  `lined`, each a list of texts, which a slice whose form reads its lines
  by it declares beside its own
  ([rest](../../../../../_corpus/doc/architecture/shells.md#rest)). `lines(form,
  rate)` reads the lines alone.
- `unstacked(stacked, count, of)`: what is wrong with the levies a
  request stacks, or null: a line it does not hold, a levy the
  jurisdiction does not stack, its VAT's key among them, a rate not in
  whole thousandths or below nothing, or a levy named twice on a line,
  each with what would fix it. A handler refuses it before its write.
- `Levied`: a levy stacked on a document's VAT by the tax it came to,
  as a write's request holds it where it holds no lines, as an
  expense's does: the levy by its key (`qst`) and its tax in the
  document's minor units (`9975`), as its receipt prints it, each levy
  rounded on its own.
- `levying` and `levied(form, of)`: the fields a form types a levy's tax
  in, one amount in the base currency for each levy the build's
  jurisdiction stacks on its VAT, named by its key (`qst`), which a
  slice whose form reads them declares beside its own; and the levies
  they read, each by string into its minor units, one left empty or at
  nothing left out.
- `unlevied(levied, of)`: what is wrong with the levies a request names
  by their tax, or null: a levy the jurisdiction does not stack, its
  VAT's key among them, a tax not in whole minor units or below
  nothing, or a levy named twice, each with what would fix it. A
  handler refuses it before its write.
- `priced(param, stacking)`: the SQL that reads the lines a write's
  request holds, passed as JSON in the parameter named, into rows
  numbered from 1 with each line's `amount` and `vat` in cents and its
  rate in percent, its thousandths divided by 1000, by
  `cella.line_amount` and `cella.line_vat`; and, where the levies stacked
  on its lines are passed in `stacking`, each line's `stacked`, each
  levy's key, rate and tax, null where it bears none, and their sum,
  `levied`. A handler inserts its lines and sums its document's net and
  tax from it, inside its own write.
