+++
title = "Ruche"
updated = 2027-01-01
+++

# Ruche

The fourth mock coop, which proves Canada's data as Arbor proves the
United States': a web development studio, a worker cooperative in
Montréal, Quebec, whose three worker-members build websites for housing
coops and community groups. It answers to Quebec's Cooperatives Act
(CQLR, c. C-67.2). Its name, Ruche, French for a hive, is the building
lane's coinage. Every name, address and identifier here is invented.

## Its build

Its `app.toml` installs the feats and grafts the tree's coop installs, so
the tree's shell serves it, and names its jurisdiction record at three
levels: Canada, the province of Quebec (`CA-QC`) and the city of
Montréal, its seat; the Canadian dollar, a calendar year and money
rounded to the cent half away from zero.
`cella db reset --seed ruche` migrates its database under that file, so
the database holds that record and the ledger's feats' data for it,
`transaction`'s, `account`'s and `invoice`'s, Canada's, which Quebec
changes only by naming the accounts of the QST it stacks on the GST,
`transaction`'s `taxes`
([the jurisdiction record](../../../../_corpus/doc/architecture/locales.md#the-jurisdiction-record)).

The tree's build is Lanterne's: its record is France's. That build
refuses to migrate Ruche's database, naming both records, so the tree's
shell never serves it. A shell serves Ruche once built from its own
file, `cella registry --app apps/org/fixtures/ruche/app.toml`, which
writes Canada and Quebec into the libraries, so a line left without a
rate takes the GST's 5 % and the QST's 9.975 % stacked on it, each its
own tax, and the shell
writes days and amounts in Canada's English, 2026-10-16 and $1,234.56;
`cella registry` writes Lanterne's build back. The language a province's
law asks of a coop's papers, French in Quebec, is not yet the build's.

## What it holds

- **Its founding**: on 1 September 2026 its three founders, Camille
  Tremblay, Youssef Haddad and Mei Lin Gagnon, each seated in the
  assembly, the general meeting, decided its founding motion by
  consent. The motion adopts every default of its legal form,
  `worker-coop-qc`
  ([legal forms](../../../../_corpus/doc/forms.md#worker-cooperative-quebec)),
  a capital clause (a share is worth 100 CAD, each member holds at least
  ten), mandates letting any member record a supplier's bill, approve
  one and pay a supplier up to 2 000 CAD a write, approve and reimburse
  another's expense up to 2 000 CAD a write, one granting them
  `post-approved`, so the entry of a bill or an expense they approve or
  pay posts in the books with it, and one letting any member issue
  invoices; and it grants `log-time`, `claim-expense` and
  `apply-membership` to every circle's members, as Lanterne grants them
  to the circles each hire makes its worker a member of, each over its
  holder's own records.
- **Its installs**: the finance category, the invoices, `invoice`, and
  its workers' employment and expenses, `employment` and `expense`, and
  the assembly enables the books, `account` and `transaction`, the
  invoices and bills they post, and the employment and expenses.
- **Its workers**: its three members, each employed full time since the
  founding, so each logs their time and claims their expenses by the
  founding's mandates.
- **Its books**: a chart in the four-digit numbering Canadian small
  businesses keep, each code the one Canada's data maps a role to, the
  members' capital accounts under the members' capital, `3100`, and a
  journal of four entries: the members' capital paid in, a website sold
  with its GST owed in `2200` and its QST in `2210`, its payment, and an
  illustrator's bill left owed. Each levy's input credit is its own
  account too, the GST's `1250` and the QST's `1260`.
- **Its invoices**: the series `A-2026`, none issued yet. Its invoices
  carry the mentions Canada's data asks, its legal name and seat, and
  its GST/HST registration number where a line carries tax, and its QST
  registration number beside it where a line carries the QST
  ([jurisdiction data](../../feats/invoice/index.md#jurisdiction-data)).

The fixture check holds it to every check but the richness, which is
Lanterne's alone (`tools/fixture-check.mjs`).

## Its scenario

`cella test e2e ruche` resets a database of its own and seeds Ruche into
it, then reads its record, Canada, Quebec and Montréal, in Canadian
dollars, and its codes from it, each levy's accounts and a line's GST
and QST, each rounded on its own; its founding on `worker-coop-qc` with
every default taken, and its books in the Canadian chart; a member pays
the illustrator, posted to `2000` and `1010`, and a payment past their
mandate's limit is refused; a member issues an invoice, its website at
the GST's 5 % with the QST's 9.975 % stacked on it and its brochures
delivered in Ontario at the HST's 13 %, the GST and HST posted to `2200`
and the QST to `2210`, the seller's GST/HST and QST numbers kept with
it and printed on its PDF, after a levy Quebec does not stack is refused, as is one carrying the QST
while the coop holds no QST number; the invoice maps to GOBL, its GST and its QST
each a tax of its own, and back the same, and is refused in UBL and over
Peppol, which carry one tax a line, naming the QST, while its brochures'
line alone travels under BIS Billing 3.0 as its VAT; a member records a
printer's bill taxed alike and another approves it, its GST posted to
`1250` and its QST to `1260`; a worker claims a taxi, its GST and its QST
each its own levy as the receipt prints them, after a PST, which Quebec
does not stack, is refused, and another approves it, its GST posted to
`1250`, its QST to `1260` and the whole owed the worker in `2100`; the
return reads each levy apart by month,
what it collected, what is owed back and what is owed; the tree's
build's migration of its database is refused, naming both records; and
its log verifies.
