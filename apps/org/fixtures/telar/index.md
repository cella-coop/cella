+++
title = "Telar"
updated = 2026-12-27
+++

# Telar

The second mock coop, which proves Spain's data as Lanterne shows every
feature: a translation and localisation studio, a cooperativa de trabajo
asociado whose three worker-members live in Madrid, Valencia and Seville
and work for coops, federations and charities across Spain. Working in
more than one region, it answers to Spain's state law of cooperatives,
Ley 27/1999, and to no region's. Its name, Telar, a loom, is the
building lane's coinage. Every word a reader sees in it is English, as
Lanterne's is; its people's names, its address and the Spanish legal
words it cites stay as recorded. Every name, number and identifier here
is invented.

## Its build

Its `app.toml` installs the feats and grafts the tree's coop installs, so
the tree's shell serves it, and names Spain's jurisdiction record: Spain,
the euro, a calendar year and money rounded to the cent half away from
zero, as Spain rounds it (Ley 46/1998, art. 11).
`cella db reset --seed telar` migrates its database under that file, so
the database holds Spain's record and the ledger's feats' data for
Spain, `transaction`'s and `account`'s `es.ts`, which `cella migrate
--app` reads as `cella registry` would make them of it
([the jurisdiction record](../../../../_corpus/doc/architecture/locales.md#the-jurisdiction-record)).
A database is migrated under one record and keeps it, so Telar's is
always its own, never a Lanterne's changed.

The tree's build is Lanterne's: its record is France's, and so is the
country it writes into the libraries, which the VAT library's default
rate reads. That build refuses to migrate Telar's database, naming both
records, and `cella serve` migrates before it serves, so the tree's shell
never serves Telar. A shell serves Telar once built from its own file,
`cella registry --app apps/org/fixtures/telar/app.toml`, which writes
Spain into the libraries, so a line left without a rate takes Spain's
21 %; `cella registry` writes Lanterne's build back.

## What it holds

- **Its founding**: on 1 September 2026 its three founders, Lucía
  Romero, Marc Puig and Aitana Ferrer, each seated in the assembly, the
  asamblea general, and holding its member role, decided its founding
  motion by consent. The motion
  adopts every default of its legal form, `cta-es`
  ([legal forms](../../../../_corpus/doc/forms.md#cooperativa-de-trabajo-asociado-spain)),
  all forty-seven, each worded as the form offers it and taking it:
  its procedures, mandates, rights and funds, open books and its
  disclosure rule, and the five rules of what only a person decides. A
  default the form gains is one more action the motion takes, or
  `policy.standing` reads it not taken and the scenario fails. Beside
  them it adopts its particulars, a capital clause (a share is worth
  100 €, each member holds at least thirty), a mandate letting any
  member pay a supplier up to 2 000 € a write, and one granting them
  `post-approved`, so the payment's entry posts in the books with it.
- **Its installs**: the finance category, and the assembly enables the
  books, `account` and `transaction`.
- **Its books**: a part of the Plan General de Contabilidad, each code
  the one Spain's data maps a role to, the members' capital accounts
  under the capital social, `100`, and a journal of four entries: the
  members' capital paid in, a translation sold at Spain's standard VAT,
  21 %, its payment, and a proofreader's bill left owed.

It holds no SIREN and no trade register, which are France's and which
its invoices need not carry: Spain's data asks its name, its NIF, which
its VAT number carries, and its seat
([jurisdiction data](../../feats/invoice/index.md#jurisdiction-data)).
It installs no invoice, so issues none. The fixture check
holds it to every check but the richness, which is Lanterne's alone,
since Lanterne is the coop the app is shown on (`tools/fixture-check.mjs`).

## Its scenario

`cella test e2e telar` resets a database of its own and seeds Telar into
it, then reads Spain's record and codes from it, its founding on
`cta-es` with every default taken, and its books in Spain's chart, a
line's VAT at 21 % rounding half a cent away from zero; a member pays the
proofreader, posted to `400` and `572`, and a payment past the
statutes' limit is refused; the tree's build's migration of its database is
refused, naming both records; and its log verifies.
