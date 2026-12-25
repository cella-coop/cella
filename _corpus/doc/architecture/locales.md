+++
title = "Locales"
updated = 2026-12-28
+++

# Locales

Jurisdiction, language and formats vary apart, so each has its own
owner. Of this, the money is built: an amount in its currency's minor
units, a document's currency, one parser and no float path, its
allocation and its rounding by a named mode; and so is the jurisdiction
record; the rest is not yet, and each rule below carries its label.
The detail lives in the
27 Nov streams, *Money carries its currency, and no amount passes
through a float*, *A coop's jurisdiction sets its base currency, fiscal
year, rounding and account codes through its pack* and *A person reads
cella in their own language and formats, and legal documents in the
jurisdiction's*; this section says only how they fit the axioms.

## Three axes

| Axis | Whose | Decides |
|---|---|---|
| Jurisdiction | what it governs: the incorporation, each tax registration, each employment | legal form, statutory funds, chart of accounts, VAT and its rounding, fiscal year, statutory reports, payslip rules, base currency, the language of legal documents |
| Language | a person, then the org | the shell's words |
| Formats | a person, from their language | how dates and numbers are shown and typed |

| | |
|---|---|
| Attached | A jurisdiction attaches to what it governs, so a second VAT registration or an employment abroad is a row, not a rewrite. |
| Federated | Several legal entities are several scopes, meeting by federation. |
| A hierarchy | A jurisdiction is a country, then a state or province, then a locality. |

## The jurisdiction record

A coop has one jurisdiction record, its incorporation's, in core:
`cella.jurisdiction`, one row in the notary's schema beside the
currencies. Sealing places it there, since a feat's SQL reads only its
own schema, `cella.*`, circles and people, and every feat's document
defaults to the record's base currency ([I. Sealing](axioms.md#i-sealing)).

| | |
|---|---|
| Country | ISO 3166-1 alpha-2, `FR`. |
| State or province | Optional, its ISO 3166-2 code within the country, `US-CA` or `CA-QC`. |
| Locality | Optional, by the name its law gives it, within the state or province where there is one. |
| Base currency | A code `cella.currency` holds; `cella.base()` reads it, and refuses where no record is written. |
| Fiscal year | The month and day it starts, every year; `cella.fiscal_year(day)` is the year a day falls in. |
| Rounding | The mode its money rounds by to a minor unit, `cella.rounding()` ([money](#money)). |

The record is a build input, as the catalogue is: `cella registry` makes
it from the build's `app.toml`, its `[jurisdiction]`, into
`core/notary/jurisdiction.json`, and the same base currency into the
libraries' `base`; `cella migrate` writes it into the database as soon as
core makes its table, before any feat's migration. No command writes it
and no entry carries it, so a fold's database holds the one its build
names. A database keeps the record it was made with, written in the run
that makes its table, before any write could read it: a coop changes it
by a rebuild, and `cella migrate` refuses a build naming another. Lanterne's is France, the euro and a
calendar year. A fixture coop may name its own record in its own
`app.toml`, installing the build's feats: `cella db reset --seed` migrates
its database under that file (`cella migrate --app`), so Telar's holds
Spain, the euro and a calendar year, and the ledger's data for Spain
([Telar](../../../apps/org/fixtures/telar/index.md)), Arbor's the
United States, its state California, `US-CA`, and its locality Oakland,
the dollar and a calendar year, and the ledger's data for the country
with California's level merged over it
([Arbor](../../../apps/org/fixtures/arbor/index.md)), Kiln's the UK,
by its ISO 3166-1 code `GB`, the pound sterling and a calendar year, and
the ledger's data for the UK ([Kiln](../../../apps/org/fixtures/kiln/index.md)),
and Ruche's Canada, its province Quebec, `CA-QC`, and its locality
Montréal, the Canadian dollar and a calendar year, the ledger's data
Canada's ([Ruche](../../../apps/org/fixtures/ruche/index.md)).

- *enforced* (`cella check registry`, `cella migrate`): a build names its
  jurisdiction, with a country and any state or province in ISO 3166's
  form (which codes ISO assigned, no check reads), a base currency the
  notary holds and a fiscal year every year starts; a database keeps the
  one it was made with.

## Priority markets

The EEA (the EU with Norway, Iceland and Liechtenstein), the UK, the US
and Canada come first:

| | |
|---|---|
| Indirect tax | The EEA's VAT, e-invoicing to EN 16931 over Peppol; the UK's VAT with Making Tax Digital, filed through HMRC's API by a port and a driver; US sales tax by destination, its rates filled by a rate service's driver, no rate tables shipped, California's by its tax agency's free service through `invoice`'s `Rates` port ([sales tax](../../../apps/org/feats/invoice/index.md#sales-tax)); Canada's GST or HST with PST or QST. |
| Currency | EUR, NOK, CHF, ISK (no decimals, the test of the exponent table), GBP, USD and CAD. |
| Languages | English and French first, then Spanish; French is Quebec's requirement. |
| Peppol | One network covers the EEA, the UK's public sector and Canada. EN 16931 carries one tax a line, so a Canadian line bearing the GST or the HST alone travels over it as its VAT, and one bearing the QST or a PST stacked on the GST travels as GOBL, each levy its own tax ([codecs](../../../apps/org/feats/invoice/index.md#codecs)). |
| Coop law | National in the EEA, societies registered with the FCA under the 2014 act in the UK, state law with Subchapter T in the US, federal and provincial acts in Canada. No open standard models it, so it stays cella's. |

## Jurisdictions in the feats

Core keeps the shared primitives; each feat owns its jurisdiction data
and rules, keyed by jurisdiction, as each slice owns its messages. No
pack folder holds a country.

| | |
|---|---|
| Core | The jurisdiction record, its hierarchy, the currencies with their exponents, the rounding modes, and the VAT lib (`core/libs/vat`), which holds each country's VAT rates, France's, Spain's and the UK's, the United States' none and Canada's, the GST, with each province's own where it levies one beside it or in its place, the HST or the QST summed with it. |
| Each feat | Its models declare the shape, `models/jurisdiction.ts`, and each jurisdiction fills it, `models/jurisdictions/<code>.ts`: `transaction`'s `fr.ts` holds the codes its account roles post to and its `es.ts`, `us.ts`, `gb.ts` and `ca.ts` Spain's, the United States', the UK's and Canada's, the UK's with the codes its VAT return sums and its accounts gather, `account`'s `fr.ts` the TMO art. 14's ceiling on the capital's interest is drawn from, each half-year's rate citing its notice, and its `us.ts`, at its `US-CA` level, the ceiling California's law sets outright, `invoice`'s the seller's particulars an invoice carries in each country and, in its `us.ts` at its `US-CA` level, the rate service a sale's tax is read from at its destination, `expense`'s the categories an expense may be charged to, each an expense account of the country's chart, `payslip/…/fr.ts` the contributions ([on disk](on-disk.md)). |
| A pack | `fr` is a registry view of what each installed feat holds for France, `cella registry --view FR`, not a folder. |
| Ledger exports | SAF-T or FEC, and XBRL, live in the ledger's feats, keyed by jurisdiction: the UK's accounts in iXBRL are `transaction`'s, drawn from the codes its `gb.ts` names ([accounts](../../../apps/org/feats/transaction/index.md#accounts)). |
| A national feature | Spain's Verifactu is a feat, its own records and their chain, tied to `invoice` by a `verifactu-invoice` plugin. Verifactu requires invoice, so the plugin runs in the invoice's transaction ([plugins](plugins.md)). |

A feat's data for a jurisdiction is plain data, its file holding its
shape's type import and one default export of literals, so the build
reads it as it reads `app.toml`, never running it, and refuses anything
else: `cella registry` reads each installed slice's file for the
coop's country into `core/notary/jurisdiction-data.json`, and `cella
migrate` writes it into core's `cella.jurisdiction_data`, one row per
slice, in every run, so a database holds the data of the build that
last migrated it. A slice's SQL reads its own row through
`cella.jurisdiction_data(slice)`, and its TypeScript reads it from its
SQL, never from the file, so the two never disagree.

A feat that holds a file for any country keeps jurisdiction data, and
serves only the countries it holds a file for: a build installing it
for a coop whose country it holds no file for is refused, and so is an
install of it by motion, which reads the countries `cella migrate`
wrote beside it in the catalogue. A feat holding no file serves every
country ([IV. Composition](axioms.md#iv-composition)).

A file holds one country's data, keyed by level, as the jurisdiction
record's hierarchy is: the country by its ISO 3166-1 code, `FR` or
`US`, whole, in the shape the feat declares; a state or province by
its ISO 3166-2 code, `US-CA` or `CA-QC`, and a locality by the name
its law gives it after its state's or its country's code and a slash,
`US-CA/San Francisco`, each holding only what it sets apart from the
level above (`Levels`, in `@cella/org-models`). The registry reads the
levels the coop's record names and merges them, the most specific level
that sets a value winning, objects merged key by key and any other value
replaced whole: a US state's sales tax, a Canadian province's tax and
language. A key naming another country, or a level the file sets twice,
is refused.

The registry's view of a jurisdiction, `cella registry --view <code>`,
lists what each installed slice holds for it, its levels each as its
file writes them: `FR` is France's pack, a view and
never a folder. It reads the files as the build does and writes
nothing.

- *enforced* (`cella registry`): a level is the country's or under it,
  set once in its file, and the build holds the levels the record names,
  merged.

### Account roles

A posting names an account role, never a code: `bank`, `supplier`,
`customer`, `sales` and the others an entry posts to. The ledger's
feats map each role to its code in their jurisdiction's chart, in their
own data: `transaction` the roles an entry posts to, read by
`transaction.code(role)`, and `account` the accounts its chart keeps
for members' capital, read by `account.code(role)`, for every graft that
keeps or reads a capital account. France's are the plan comptable général's
codes Lanterne has always posted to: `bank` is `512`, `supplier`
`401`. Spain's are the Plan General de Contabilidad's (Real Decreto
1514/2007): `bank` is `572`, `supplier` `400`, and the members'
capital sits under the capital social, `100`. No law sets the United
States' chart, so its data holds a small business's customary
four-digit codes: `bank` is `1010`, `supplier` `2000`, `sales` `4000`,
what the VAT roles mean there sales tax payable, `2200`, and
receivable, `1250`, the work share the members' patronage dividends
payable, `2300`, and their capital under `3100`, in the equity's `31`;
no state's or locality's code differs from the country's. The UK
prescribes no chart, so its codes are a four-digit nominal ledger of
cella's own: `bank` is `1200`, `supplier` `2100`, and the members'
withdrawable shares sit under share capital, `3000`. A role the data leaves out is refused by name, never guessed.
An entry keeps the codes it posted, and a write that opens an account
under a role's code keeps that code in its payload, so a fold rebuilds
what was written, whatever the build's data maps today.

- *enforced* (`cella check registry`, `cella migrate`): a database holds
  the data of its build, `jurisdiction-data.json` what the registry
  makes of the installed slices' files.
- *convention*: a slice's SQL reads only its own data, and a posting
  names a role, never a code.

## Shaken at install

Building is installing ([Composition](axioms.md#iv-composition)), so a coop's
build carries only what it uses.

| | |
|---|---|
| Jurisdictions | The coop's jurisdiction record is a build input, in `app.toml` beside its feats, and the build holds only those jurisdictions' data. Lanterne's names France ([the jurisdiction record](#the-jurisdiction-record)), and the registry reads only France's files; Telar's, its fixture's own, names Spain, and its database holds only Spain's data; Arbor's names the United States, California and Oakland, and its database holds the country's data with California's merged over it; Kiln's names the UK, and its database holds only the UK's; Ruche's names Canada, Quebec and Montréal. A feat that keeps jurisdiction data and holds none for the coop's country is refused, by the build and by an install by motion alike. |
| Languages | A person chooses from the set the coop offers, so messages are shaken to that set and loaded on demand. |
| Formats | Never shaken: `Intl` has them all. |

- *enforced* (`cella check registry`; `circle.installs`): a build and
  an install by motion are refused where the coop's country lacks data
  in a feat that keeps jurisdiction data, a file per country in its
  `models/jurisdictions/`; a feat that keeps none passes in every
  country ([IV. Composition](axioms.md#iv-composition)).
- *proposed* (the registry): an install is refused where an offered
  language lacks messages in an installed feat.

## Compliance

*proposed*, until the operator rules it: an org complies with a set of
rulebooks, a word the design coins, each a jurisdiction, a legal form
within one or a standard a third party publishes, nested where one
refines another; each contributes dated mandates, constraints and
values, a jurisdiction's data being one kind; its jurisdiction and its
legal form follow from registration, and a standard is adopted and
dropped by motion. The design, its forks and art. 14's ceiling as its
worked example are
[26-12-27-compliance](../26-12-27-compliance.md), its reviewable page
[26-12-27-compliance.html](../26-12-27-compliance.html) beside it.

## The interest cap

The ceiling on interest paid on members' shares is drawn from the TMO,
the account feat's French data, each half-year's rate as the minister
published it with its notice, a year added each January or February;
the rate is the statutes' choice within it. A rule refuses a rate
above the ceiling ([rules, enforced twice](record-changes.md#rules-enforced-twice)):

```ts
// account/shared/models/rules.ts
export const withinCeiling = rule({
  on: setInterest,
  // In France, TMO plus 2 points (art. 14), the TMO kept current in France's data.
  when: (s, fr) => s.rate.lte(fr.tmo.plus(2)),
  refuse: { reason: 'above the legal ceiling', fix: 'Choose a rate at or below the ceiling.' },
})
```

`fr`, the jurisdiction's data, is a proxy as `s` is, so the rule names
no free variable ([rules, enforced twice](record-changes.md#rules-enforced-twice)).

- *accepted* (no tool yet): the ceiling is the jurisdiction's data, the
  rate the statutes'. The TMO is held and the ceiling drawn from it,
  `account.ceiling`, shown beside the rate on a distribution's page;
  no rule reads it yet.

## Money

Currency belongs to the document, and an amount alone has no unit.

| | |
|---|---|
| Currency | On each document row and payload, the org's base by default ([decided by default, 29 Nov](../../update/26-11-29-a-cella-document-carries-its-currency-not-every-value-decided-by-default-and-the-money-stream-waits-for-the-architecture-pilot.md)). |
| Minor units | `cella.amount` holds integers, its exponent from `cella.currency`: 0 for JPY, 2 for EUR, 3 for KWD. The notary holds the table from 0.14.0, and `cella.minor` unwraps an amount. |
| Rounding | `cella.round(x, mode)`, a named mode, `half-away-from-zero`, `half-even`, `toward-zero` or `away-from-zero`; the coop's is its jurisdiction record's, `cella.rounding()`, half away from zero unless it names another, and every rounding of money to a minor unit names it, in SQL and in TypeScript (`round` in `@cella/org-db`), never an implicit `round()`. VAT rounds per line; per rate or per document, as a jurisdiction may say, is not built. |
| Float paths | One string parser into minor units, refusing extra decimals: `@cella/org-db`'s money, `minor` for a typed amount, `decimal` for a typed rate or quantity, `whole` for an amount SQL gives. An importer refuses a row, never rounds it. No float reads, never `parseFloat`, `Number` or a unary plus over a decimal, and formatting by `Intl` over a decimal string. |
| Allocation | Largest remainder with a fixed tie-break, so parts always sum to the whole: `cella.allocate`, built today in `core/libs/guards`, ties to the earlier part. |

- *enforced* (`sql-check`, `feat-check`): every document row and payload
  carries one currency ([I. Sealing](axioms.md#i-sealing)). A row's is its table's
  `currency char(3) NOT NULL`, or, where the table carries none, that of
  the one document its foreign keys reach, followed table to table, as an
  invoice's lines and payments reach the invoice: a `cella.amount` on a
  table that carries none and reaches none is refused, and so is one on a
  table whose keys reach two documents' currencies, which its amounts
  could name either of. A payload's is its `currency`, the document's.
  A command's request carries it: `feat-check` reads every command's
  request as `cella check public` reads a public one, by the TypeScript
  type its handler takes, and refuses one holding a member its op's fold
  gives a `cella.amount` column and no `currency` member, naming the op,
  the member and the file. The fold registered for its op reads it
  wherever it gives a `cella.amount` column a value from its entry, and
  `sql-check` holds that what it reads is the entry's own, `currency`
  read from the payload the fold is given, and that it binds: written
  into the `currency` column of the row its amount goes onto, where its
  table carries one, or compared with the reached document's `currency`
  in a refusal, where it reaches one. A fold that writes an amount and
  reads no `currency` from its entry is refused, and so is one whose only
  `currency` is read from another object than its entry, or read from its
  entry and neither written onto the row nor compared with the
  document's, and an upsert whose update gives the row its amount and
  keeps its currency, which sets `currency = excluded.currency` there
  too. Each names the file, the line and what would fix it. A
  column a fold sets only to NULL, a personal figure whose commitment its
  entry keeps, takes no amount from it, and an amount written by a
  function the fold calls is that function's, which no tool follows.
- *enforced* (`feat-check`, `tools/floats.mjs`): no float path: no
  amount parsed or read through a JavaScript number. In a slice's
  TypeScript and Svelte, outside its `_tests/`, the check refuses every
  `parseFloat`, and a `Number` or a unary plus over a value the slice
  types as money: a column its SQL, or that of a feat it joins, types
  `cella.amount` or `numeric`, a view's column of `kind: 'money'` and a
  form's field of `type: 'money'`, read as a property, a string key
  (`r['t.burn']` reads `burn`) or a form's `get('price')`. It names the
  file, the line and the parser to use; `@cella/org-db`'s money is the
  parser, no slice, and is not read. A count, an id or a year read by
  `Number` passes, and so does a name built at run time, which no tool
  sees.

## Language

Paraglide JS 2 compiles each message to a typed function. A slice keeps
its own messages, so a feat still imports no other, and the shell
gathers them into one project, prefixed by slice. None of
it is in the tree yet.

| | |
|---|---|
| Text | Titles, captions and labels take a branded `Text`, which only a message returns, so a literal fails the type check. |
| Legal documents | Render in their jurisdiction's language and formats, not the reader's. |
| A person | Holds their language and formats; the org's language is the default. |

- *proposed* (`cella check strings`, no tool yet): a text node or a
  literal label is refused, and so is a key missing in an enabled
  language.

## Standards

The ledger stays cella's own. Standards live only at the edges, each
in its layer ([where code lives](code.md)):

| | |
|---|---|
| Codecs | `shared/models/codecs/`: a pure mapping of a domain document to and from a standard, as invoice to and from GOBL or UBL, declared by the feat that owns the document. A heavy library, as GOBL is, is a core lib, so its churn before 1.0 stays inside one codec. |
| Importers | `server/api/importers/`, fed by core's import engine; a UBL importer is one more. |
| Exports | `server/api/queries/`: a query the shells serve in a format, a collection's `formats`, `GET /api/invoices/<id>?format=ubl` ([invoice's](../../../apps/org/feats/invoice/index.md#exports)). |
| Delivery | A port of the feat that delivers, and a driver per network or agency beside `drivers/pg/`: Peppol through `invoice`'s `AccessPoint`, its driver a test access point until cella runs its own ([delivery](../../../apps/org/feats/invoice/index.md#delivery), [drivers](code.md#drivers)), and HMRC's Making Tax Digital API through `transaction`'s `Filing`, `server/drivers/mtd/`. |
| No standard | Coop law, payroll and filing calendars, which stay cella's to model. |

I/O with something outside cella is a driver, pure translation is a
codec, and how data gets in or out is the api.

- *proposed* (no tool yet): a codec is pure, I/O with the outside is
  a driver, and the ledger never stores a standard's shape.
