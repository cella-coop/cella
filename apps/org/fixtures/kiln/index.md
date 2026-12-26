+++
title = "Kiln"
updated = 2026-12-28
+++

# Kiln

The third mock coop, which proves the UK's data as Telar proves Spain's:
a ceramics studio and shop in Bristol, a co-operative society whose three
worker-members make and sell tableware to cafés and restaurants. It is
registered by the Financial Conduct Authority under the Co-operative and
Community Benefit Societies Act 2014, as a bona fide co-operative, the
Act's own kind (s. 2). Its name, Kiln, is the building lane's coinage.
Every word a reader sees in it is English. Every name, number and
identifier here is invented.

## Its build

Its `app.toml` installs the feats and grafts the tree's coop installs, so
the tree's shell serves it, and names the UK's jurisdiction record: the
United Kingdom by its ISO 3166-1 code, `GB`, the pound sterling, a
calendar year and money rounded to the penny half away from zero, one of
the ways HMRC lets a line's VAT be rounded, kept consistently (VAT Notice
700, section 17.5.1). `cella db reset --seed kiln` migrates its database
under that file, so the database holds the UK's record and the ledger's
feats' data for the UK, `transaction`'s and `account`'s `gb.ts`, which
`cella migrate --app` reads as `cella registry` would make them of it
([the jurisdiction record](../../../../_corpus/doc/architecture/locales.md#the-jurisdiction-record)).
A database is migrated under one record and keeps it, so Kiln's is
always its own.

The tree's build is Lanterne's, its record France's, and it refuses to
migrate Kiln's database, naming both records, so the tree's shell never
serves Kiln. A shell serves Kiln once built from its own file,
`cella registry --app apps/org/fixtures/kiln/app.toml`, which writes the
UK into the libraries, so a line left without a rate takes the UK's
standard 20 %; `cella registry` writes Lanterne's build back. Its words
are English, as the whole app's are: no language is added for it.

## What it holds

- **Its founding**: on 1 September 2026 its three founders, Rosa Okafor,
  Tom Pryce and Priya Nair, each seated in its general meeting, decided
  its founding motion by consent, three being the fewest members the Act
  registers a society with (s. 2). The motion adopts every default of its
  legal form, `society-gb`
  ([legal forms](../../../../_corpus/doc/forms.md#co-operative-society-great-britain)),
  the cap on a member's withdrawable shares among them, its particulars,
  a capital clause (a share is worth 1 GBP, each member holds at least
  five hundred), a mandate letting any member pay a supplier up to
  2 000 GBP a write, one granting them `post-approved`, so the
  payment's entry posts in the books with it, one letting any member
  record entries in the books, `record-entry`, and `log-time`,
  `claim-expense` and `apply-membership` granted to every circle's
  members, as Lanterne grants them to the circles each hire makes its
  worker a member of, each over its holder's own records.
- **Its registration**: its legal name ends in "Limited", as the Act asks
  of every society's (s. 10), and its particulars say it is registered
  with the Financial Conduct Authority. The register number the FCA
  gives a society is no particular yet, so it holds none.
- **Its installs**: the finance category, and the general meeting
  enables the books, `account` and `transaction`.
- **Its books**: a nominal ledger, each code the one the UK's data maps
  a role to, `2202` among them, the VAT a filed return leaves due, the
  members' share capital accounts under share capital, `3000`, and a
  journal of four entries: the members' shares paid in,
  tableware sold at the UK's standard VAT, 20 %, its payment, and a clay
  merchant's bill left owed.

It issues no invoice yet, though the invoice's mentions for the UK are
its `gb.ts` ([the invoice feat](../../feats/invoice/index.md#jurisdiction-data)). The fixture check
holds it to every check but the richness, which is Lanterne's alone
(`tools/fixture-check.mjs`).

## Its scenario

`cella test e2e kiln` resets a database of its own and seeds Kiln into
it, then reads the UK's record and codes from it, its founding on
`society-gb` with every default taken, the cap on withdrawable shares at
100 000 GBP, and its books in the UK's nominal ledger, a line's VAT at
the UK's reduced 5 % rounding half a penny away from zero; a member pays
the clay merchant, posted to `2100` and `1200`, and a payment past the
rules' limit is refused; its VAT return for its first quarter,
September to November 2026, is read from its books, 200 GBP of VAT
charged, 100 GBP reclaimed, 100 GBP to pay, 1 000 GBP of sales and
500 GBP of purchases, and filed through the Making Tax Digital driver
to a server standing in for HMRC, which receives it in HMRC's body for
the period of its open obligation
([VAT return](../../feats/transaction/index.md#vat-return)); a member
then posts the first quarter's clearing on 2 December, an entry of its own moving its VAT
into `2202`, and its second quarter's own sale and purchase in December,
and the second quarter, December 2026 to February 2027, is read and
filed in turn, 60 GBP of VAT charged, 20 GBP reclaimed, 40 GBP to pay,
300 GBP of sales and 100 GBP of purchases, the clearing left out, while
the first quarter still reads as it was filed; its
accounts for the same quarter are drawn from its books, 1 000 GBP of
turnover, 500 GBP of cost of sales and 500 GBP of profit, and on 30
November 2 100 GBP at the bank, 100 GBP owed, the VAT, and net assets of
2 000 GBP equal to its 1 500 GBP of share capital and its profit, and
written as iXBRL naming the society's legal name
([accounts](../../feats/transaction/index.md#accounts)); the tree's build's migration of its database is
refused, naming both records; and its log verifies.
