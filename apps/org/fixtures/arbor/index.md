+++
title = "Arbor"
updated = 2026-12-28
+++

# Arbor

The third mock coop, which proves the United States' data as Telar
proves Spain's: a web development studio, a worker cooperative
corporation in Oakland, California, whose three worker-members build
websites for coops, land trusts and community groups around the Bay.
It answers to California's Cooperative Corporation Law, the
Corporations Code from §12200, and elects in its articles to be
governed as a worker cooperative (§12310.5). Its name, Arbor, is the
building lane's coinage. Every name, address and identifier here is
invented.

## Its build

Its `app.toml` installs the feats and grafts the tree's org installs, so
the tree's shell serves it, and names its jurisdiction record at three
levels: the United States, the state of California (`US-CA`) and the
city of Oakland, its seat; the dollar, a calendar year and money
rounded to the cent half away from zero.
`cella db reset --seed arbor` migrates its database under that file, so
the database holds that record and the ledger's feats' data for it,
`transaction`'s and `account`'s, each level merged, the most specific
winning, which `cella migrate --app` reads as `cella registry` would
make them of it
([the jurisdiction record](../../../../_corpus/doc/architecture/locales.md#the-jurisdiction-record)).
A database is migrated under one record and keeps it, so Arbor's is
always its own, never a Lanterne's changed.

The tree's build is Lanterne's: its record is France's. That build
refuses to migrate Arbor's database, naming both records, and `cella
serve` migrates before it serves, so the tree's shell never serves
Arbor. A shell serves Arbor once built from its own file, `cella
registry --app apps/org/fixtures/arbor/app.toml`, which writes the
United States into the libraries, so a line left without a rate takes
no VAT and the shell writes days and amounts the American way, 10/16/2026
and $1,234.56; `cella registry` writes Lanterne's
build back.

## What it holds

- **Its founding**: on 1 September 2026 its three founders, Dana
  Whitfield, Mateo Alvarez and Keiko Brennan, each seated in the
  assembly, the members' meeting, decided its founding motion by
  consent. The motion adopts every default of its legal form,
  `worker-coop-ca`
  ([legal forms](../../../../_corpus/doc/forms.md#worker-cooperative-corporation-california)),
  its particulars, a capital clause (a share is worth 100 USD, each
  member holds at least ten), a mandate letting any member pay a
  supplier up to 2 000 USD a write, one granting them
  `post-approved`, so the payment's entry posts in the books with it,
  and one letting any member issue invoices; and it grants `log-time`,
  `claim-expense` and `apply-membership` to every circle's members, as
  Lanterne grants them to the circles each hire makes its worker a
  member of, each over its holder's own records.
- **Its installs**: the finance category and the invoices, `invoice`,
  and the assembly enables the books, `account` and `transaction`, and
  the invoices they post.
- **Its books**: a chart in the four-digit numbering US small
  businesses keep, each code the one the United States' data maps a
  role to, the members' capital accounts under the members' capital,
  `3100`, and a journal of four entries: the members' capital paid in,
  a website sold with no tax on it, its payment, and an illustrator's
  bill left owed. The United States levies no VAT, so every line's rate
  is 0 %.
- **Its invoices**: the series `A-2026`, none issued yet. Its invoices
  carry the mentions the United States' data asks, its legal name and
  seat, and a sale's sales tax is read at its destination from
  California's tax agency's rate service, the invoice's data for `US-CA`
  ([sales tax](../../feats/invoice/index.md#sales-tax)).

It holds no SIREN, no trade register and no VAT number, which are
France's and Spain's and which its invoices need not carry
([jurisdiction data](../../feats/invoice/index.md#jurisdiction-data)). The fixture check
holds it to every check but the richness, which is Lanterne's alone,
since Lanterne is the org the app is shown on (`tools/fixture-check.mjs`).

## Its scenario

`cella test e2e arbor` resets a database of its own and seeds Arbor into
it, then reads its record, the United States, California and Oakland,
in dollars, and its codes from it; its founding on `worker-coop-ca` with
every default taken, and its books in the US chart, a line's VAT at
0 %; a member pays the illustrator, posted to `2000` and `1010`, and a
payment past their mandate's limit is refused; the tree's build's
migration of its database is refused, naming both records; the
ceiling California's law sets on what the capital earns in a year, 15 %
of it (Corporations Code §12451), is read from account's data for
`US-CA`, `account.ceiling(2027)`, with no year missing; a member issues
an invoice delivered in Oakland, its taxed line at the 10.75 % a
stand-in for the rate service gives there, its untaxed line at 0, the
rate kept with the jurisdiction the service named, and its tax posted
to sales tax payable, `2200`; one delivered in unincorporated San Mateo
County is taxed at 9.375 %, to the thousandth; an invoice naming no destination charges none; one
whose address the service places with low confidence is refused,
naming the fix; and its log verifies.
