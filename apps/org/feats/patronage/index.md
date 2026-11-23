+++
title = "Patronage"
updated = 2026-11-23
+++

The year-end cycle of a worker coop's surplus: the statutes' terms for
the work share, each financial year's distribution of its surplus, the
split the law and the statutes make of it, each worker's part of the
work share, and the lifecycle that takes a distribution from a draft to
the assembly's approval and on to the books. This is what profile 1.1
keeps in a spreadsheet at year end, opaque to the members
([users](../../../../_corpus/doc/users.md)); here every figure is a rule
anyone can replay from the log.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| terms | `id`, `policy`, `from`, `salary`, `hours`, `equal`, `capital`, `interest`, `adopted` | the statutes' terms for the work share, copied from the rule (`policy`) a motion adopted, from the fiscal year it applies in: the weights, in percent, by which it divides by pay, by time worked and in equal parts, adding up to 100, the percent of an associate's part that buys shares, and the highest rate of interest, in percent, the capital earns where the rule marks one, 0 where it does not: the capital's terms (`account`) hold the rate, and this one governs a year only until they set one |
| distribution | `id`, `year`, `surplus`, `basis`, `approved?`, `distributed?` | one per financial year's surplus; `basis` is how the work share divides, as its year's terms say: by `salary`, `hours`, `equal` or a `mix` |
| share | `kind`, `percent`, `amount` | `work`, `legal` (the legal reserve), `development` (the development fund) or `interest` (on capital); a share of nothing has no row |
| part | `distribution`, `worker`, `basis`, `quantity`, `amount` | a worker's part of a distribution's work share on one basis: what they were paid (cents), the minutes they worked, or one equal part, and the cents it gave them |
| statement | `id`, `distribution`, `year`, `worker`, `amount`, `salary`, `hours`, `equal` | a worker's part of a year's work share, in all and by basis: a view of the parts |

A SCOP gives at least 25 % of its surplus to all its employees,
associates or not, who count in it at the year's close (loi n° 78-763,
art. 33, 3°; BOI-BIC-PTP-10-30, § 90), divided in proportion to pay, to
time worked, in equal parts, or by a mix of these (Code du travail, art.
L3324-5; BOI-BIC-PTP-10-30, § 170 and 280). The work share never divides
by revenue, which the law does not offer. Employing a part in shares is
reserved to the associates employed in the coop (art. R3323-11), and
what is employed so is blocked five years from the first day of the
sixth month after the year (art. L3324-10). The interest on capital is
at most the rate the statutes set, a clause of the capital's terms, the
account feat's, which this feat reads through `account-patronage`; the
law caps it at the average of
the rates of return on private companies' bonds (the TMO) the minister
published in the three calendar years before the assembly, plus two
points (loi n° 47-1775 du 10 septembre 1947, art. 14): 5,36 % for an
assembly in 2026, from the Trésor's six rates published in 2023 to 2025
(3,14, 3,37, 3,18, 3,26, 3,525 and 3,705 %). The
fiscal year is the calendar year.

## Lifecycle

| Thing | States |
|---|---|
| terms | adopted (copied once from a rule, citing the motion that adopted it) |
| distribution | draft → approved (by the assembly, once its year is closed) → distributed (posted, once, by the write that follows the approval) |
| part | made (by the approval) → employed (its shares credited, once, by the write that follows the distribution; an associate's alone) |

An approved split never changes, nor do its parts, made in the write that
approves it. A distributed one never changes again: its entry is in the
books, and the shares its parts buy are credited by the writes that follow
it, each once. Adopted terms never
change, and later terms govern from their year, never over a year whose
distribution is approved.

## Actions

| Action | Label | Why |
|---|---|---|
| `POST /api/patronage/terms.adopt` | ordered, `adopt-policy` by motion | the work share rule a passed motion adopted copied into its terms, once |
| `POST /api/patronage/distribution.draft` | confluent | finance drafts a year's split for the assembly to approve; drafted again, the latest stands until it is approved |
| `POST /api/patronage/distribution.approve` | ordered, `approve-distribution` by motion | the assembly's motion approves the split, once, and fixes each worker's part |
| `POST /api/patronage/distribution.distribute` | ordered, `approve-distribution` by motion | the approved split posted to the books, once, following the approval and citing its motion |
| `POST /api/patronage/part.employ` | ordered, `approve-distribution` by motion | what an associate's part buys in shares credited to their capital, once, following the distribution and citing its motion |

- **distribution.draft** is a register: a draft is the year, and drafting
  it again replaces it, the latest standing, until it is approved, after
  which it never changes. A split's shares make the whole surplus,
  split from it to the cent with `cella.allocate`, under the basis of the
  adopted terms governing its year (`patronage.drafts`); the law's
  floors are judged at its approval. Percents are sent in hundredths.
- **terms.adopt** follows the adoption of a rule whose values are named
  for this feat (`patronage_salary`, `patronage_hours`, `patronage_equal`,
  `patronage_capital`, each a share in percent, and `patronage_interest`,
  which a rule may leave out since the capital's terms hold the rate),
  which `motion-patronage` carries once the adoption settles
  ([policies](../../../../_corpus/doc/architecture.md#policies)); it
  cites the motion that adopted the rule, settles only if that motion
  closed and passed, and never over a year whose distribution is
  approved. Terms divide the whole work share.
- **distribution.approve** cites the assembly's motion approving the
  split (`motion-patronage`); it settles only if that motion closed
  and passed, the year is over and its books closed (`account-patronage`).
  In the same write, the grafts that know each basis make the workers'
  parts (`patronage-payslip`, `patronage-timesheet`), and their guards
  check them.
- **distribution.distribute** is ordered because the split is posted
  once, after its approval. It follows the approval as an effect in its
  transaction, citing it, its actor whoever signed the approval, and citing the same motion
  (`motion-patronage`), so it settles only if that motion closed, passed
  and approved this split. Its handler is `patronage-transaction`'s,
  which wraps this feat's `distributing` spec with the entry and reacts
  to the approval with it.
- **part.employ** is ordered because a part buys shares once. It follows
  the distribution as an effect citing it for each associate whose part
  buys some, citing the motion as the distribution does. Its
  handler is `account-membership-patronage-transaction`'s, which posts
  the credit, records it and adds the shares to what the associate holds.
  A refused one leaves the distribution and every credit before it
  settled, and says why; what it would have bought stays owed in `424`.

## Powers

No role is hard-coded. A write needs a power held through a mandate, and
the holder is whoever holds the role the mandate is granted to.

| Action | Power | Lanterne |
|---|---|---|
| distribution.draft | `distribute-surplus` | Julien, as finance |
| terms.adopt | none: decided by the members | the founding assembly's rule, `m-2021-001/44` |
| distribution.approve | none: decided by the assembly | m-2026-006, for 2025 |
| distribution.distribute, part.employ | none: they follow the approval, citing its motion | whoever signed the approval: Camille, for 2025 |

`006-draft.sql` registers the drafts' power in `cella.power`; the
membership feat checks it.

## Invariants

The patronage feat owns the guards about its own collection:

- a distribution's shares add up to its surplus, to the cent, each its
  percent of it;
- the shares honour a SCOP's floors, loi n° 78-763 du 19 juillet 1978,
  art. 33 (text in force since 2 August 2014, checked on Légifrance): the
  work share is at least 25 % of the surplus (3°), and the interest on
  capital exceeds neither what goes to the reserves, the legal reserve and
  the development fund (1° and 2°), nor the work share (4°);
- a split is approved once its year is over, and once;
- the work share divides as its year's terms say: the year has adopted
  terms, the distribution names their basis, and each basis's parts add up
  to its portion of the work share, to the cent;
- a split is distributed once, after it is approved;
- a part is employed in shares only once its split is distributed;
- terms are what their rule marks, divide the whole work share, and are
  copied once, never over a year already approved.

What it does not own:

- that the members approved a split, and adopted the rule terms copy:
  `motion-patronage`'s;
- that every period of the year is closed: `account-patronage`'s, since
  the periods are the account feat's;
- each worker's part on a basis: `patronage-payslip`'s by pay and in equal
  parts, `patronage-timesheet`'s by time worked, each the graft that knows
  the basis;
- that 15 % goes to the legal reserve until it reaches the highest amount
  the capital ever reached (art. 33, 1°), and the split's entry:
  `patronage-transaction`'s, since the reserve and the capital are
  balances of the journal;
- the rate of interest the capital earns in a year: `account-patronage`'s,
  read from the capital's terms, or from this feat's terms for a year
  no capital terms set one; and that the interest on capital is at most
  that rate of the capital (loi n° 47-1775, art. 14):
  `account-membership-patronage-transaction`'s, the graft that sees the
  rate and the journal's capital both;
- what of a part buys shares and what is paid: `account-membership-patronage`'s,
  and the shares credited to the associates' capital accounts and the
  return to the federation: `account-membership-patronage-transaction`'s.

## What it does not know

Patronage knows no accounts, transactions, members, motions, payslips
or time. Its approval, its parts, its posting and its credits arrive
through grafts. Paying the cash left owed in `424`, presence at the
year's end and seniority (art. 33, 3°), and a fiscal year other than the
calendar year are not built. The surplus a draft divides is typed by
finance, from the books the accountant keeps: the journal here does not
yet hold every entry it is drawn from.
The TMO is held only as the ceilings `patronage.ceiling` records, which
a terms page shows the cap against: that the terms' rate is within
art. 14's ceiling at each assembly that applies them is the members' to
adopt, and an assembly whose ceiling falls under the terms' rate is
shown, never refused.

## Schema

`patronage` (`core/sql/`):

- `patronage.terms`: the statutes' terms for the work share, each
  copied from its rule, `stays_adopted` keeping them as they were;
  `terms_for(year)` names the terms governing a year and
  `basis_of(terms)` what they divide by. Their `interest`, added by
  `005-interest.sql`, is the rate of interest on capital that terms
  adopted before the capital's terms held it carry: the rate is the
  capital's clause, the account feat's terms', and
  `account-patronage` reads it from here only for a year no capital
  terms set one; since `012-interest.sql` a rule need not mark it, and
  terms whose rule marks none carry 0.
- `patronage.ceiling`: art. 14's ceiling on the interest on capital by
  the year of the assembly, its rate in hundredths and the six TMO rates
  it averages, plus two points, each with the Trésor's publication it is
  from: the law's figures, held in the feat's SQL as its floors are, a
  year at a time; 2026's is 5,36 %. `ceiling_for(year)` reads one, or
  null for a year it does not hold.
- `007-rule.sql`: `patronage.work(marked)`, `patronage.reads(marked)` and
  `patronage.terms_flaw(marked)`, a rule's values by name, typed, whether
  it marks a value of this feat's, and what is wrong with the terms they
  would make, or null: the four shares of the work share marked, and
  `patronage_interest` where it is, each a share of at most all, the
  weights adding up to 100; `patronage.terms_from(ref)` copies a rule's
  values into terms, or refuses them (SQLSTATE `09000`).
- `patronage.distribution` and `patronage.share`: a year's surplus, the
  basis of its work share, the days it was approved and distributed, and
  its shares; `stays_approved` and `share_fixed` keep an approved split as
  it was, and let it be distributed once. `share_of(distribution, kind)`
  reads a share's cents, and `portion(distribution, basis)` the cents of
  the work share a basis divides, split by the terms' weights with
  `cella.allocate`.
- `patronage.part`: each worker's part by basis, which `part_fixed` lets
  in only in the write that approves and never changes after. The feat's
  own approve writes them: it asks each division an extender registered
  by `patronage.register_division(basis, division)`, its published
  register, a function of the distribution answering each worker's
  quantity and amount on that basis, called by its schema and name with
  the distribution cast to the type it was registered with, so a
  division overloaded under its name runs the overload registered, and
  inserts what it answers; it
  knows no basis's graft by name, and no graft writes a part or puts a
  trigger on `patronage.distribution`;
  `divided(distribution)` sets each basis's parts against its portion, and
  `patronage.statement` sums each worker's parts for a year.

Triggers raise SQLSTATE `09000`. The app role may select, insert parts and
terms, set a distribution's `approved` and `distributed`;
the guards role, `cella_guards`, may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Personal data

A part's quantity and amount are what a worker was paid or worked and
what it earned them: personal data of class `payroll`, registered by the
worker (`003-personal.sql`), kept five years (Code du travail, art.
L3243-4) and redacted after.

## Body

Terms and a distribution each keep a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `patronage:body:save-terms` and `-distribution` (`sql/010`, `011`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`patronage.legible_<kind>`), and `based` refuses one that did not merge the body it replaces.

`stays_adopted` and `stays_approved` leave the body free, and an update that changes another column beside it is refused as that column alone is. `stays_adopted` passes an update that changes no column but the body, keys included. `stays_approved` fires by the columns an update sets, every one but the body (`BEFORE UPDATE OF`), not by the values it changes: a save of the body alone passes once the split is fixed and when repeated, and distributing again on the day it was distributed, which sets `distributed` to the date it holds, is refused as on any other day.

`core/ts/_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, is refused with another column beside it, refuses a distribution distributed again on its own day, and holds that every column of `patronage.distribution` but the body fires `stays_approved`.

## Guards

- `patronage.splits`, on `patronage:distribution:approve`: the write
  approved the split on the verdict date, its year over; the shares add up
  and honour art. 33's floors, citing the article when refused.
- `patronage.divides`, on `patronage:distribution:approve`: the year has
  adopted terms, the distribution names their basis, and each basis's
  parts add up to its portion.
- `patronage.distributes`, on `patronage:distribution:distribute`: the
  split was approved, and this write distributed it on the verdict date.
- `patronage.employs`, on `patronage:part:employ`: the split was
  distributed, and the worker the payload names has a part in it. What
  the part buys and its credit are `account-membership-patronage-transaction`'s.
- `patronage.adopts`, on `patronage:terms:adopt`: the write copied the rule
  it names into terms on the verdict date, their weights add up to 100,
  and no year they would govern is approved; `patronage.copies`, on the
  same op, that they are what the rule marks, from the year it applies
  in.

## Folds

Each action folds by `sql/009-folds.sql` ([folds](../../../../_corpus/doc/architecture.md#folds)):
terms adopted by the SQL the handler runs, `patronage.terms_from`,
which must make the terms the entry names; a split drafted from the
surplus and the percents its entry keeps, as its handler drafts it; an
approval on its entry's day with the parts the entry keeps, each
worker's quantity and amount as their commitments, since the divisions
that made them read pay and time the log keeps no value of; and a
distribution on its entry's day, whose entry patronage-transaction
folds.

## Handlers

- `adopt` (ordered): copies the rule's values into terms by
  `patronage.terms_from`, adopted the day the rule was.
- `approve` (ordered): sets the distribution's `approved` to the verdict
  date, after which the basis grafts' triggers make its parts.
- `distributing`: the spec that marks a distribution distributed on the
  verdict date, which `patronage-transaction` wraps with its entry.
- `part.employ` has no spec here: it changes nothing of this feat's, and
  its handler is `account-membership-patronage-transaction`'s.

## Tests

`core/ts/_tests/distribution.test.ts` (`cella test slice patronage`):
Lanterne's 2025 split passes; a split under the floors, one that misses
its surplus or a percent, and a year not over are refused; a split is
approved once and never changes after; only an approved split is
distributed, once, and a part is employed only once its split is
distributed. `core/ts/_tests/terms.test.ts`: the terms governing a
year and what they divide by; each basis's portion, adding up to the
work share; parts that add up pass, one missing or a basis the terms do
not name is refused; parts are made only in the write that approves and
never change; a work share rule marks the four shares of the work
share, its rate of interest optional, a rule marking none making terms
of 0 %, and divides the whole of it; terms are copied from it, those that would govern an
approved year are refused, and adopted terms never change.
`core/ts/_tests/drafts.test.ts`: a split drafted under adopted
terms whose shares make its surplus passes, a year with no terms,
shares that miss 100 % and an approved split are refused. The e2e
scenario `patronage` adopts a rule of new terms and runs a second year, 2026, from
its periods to its distribution with no fixture SQL.

## Reads

A worker's parts of a work share, and so their statement, read for the worker and for whoever holds `distribute-surplus` (`sql/004-reads.sql`, [the pattern](../../../../_corpus/doc/architecture.md#sql)); distributions and their shares stay everyone's. `patronage.statement` reads as its reader. A write's transaction reads every part.

## Shell

The `distributions` collection, each year's surplus in a table, the
latest first, a distribution's page, its header's crumb its id, showing its
state, draft, approved or distributed, opening on its year in three
panels: the surplus and where it goes, to the legal reserve, the
development fund, the work share and interest on capital, each its
amount and its percent of the whole, as one bar of the surplus; each
worker's part of the work share, by basis and in all, each as its
reader may read it ([Reads](#reads)), once it is approved, and before
that how it would divide, as the basis grafts
draw it; and the postings it made once it is distributed, its entry
(`patronage-transaction`) and each associate's credit in shares
(`account-membership-patronage-transaction`); how each basis divides,
portion against parts, in its By basis tab, and
its New form drafting
a year's split; `bases`, the patronage terms by year, governing,
to govern or replaced, each copied from its rule, a terms page opening
on its figures: the work share's split by basis, the weight of pay, of
time worked and of equal parts each a part of one bar of the whole; the
percent of an associate's part employed in shares and its lock, five
years from the first day of the sixth month after the year, said as the
date it gives the terms' first year; and the interest cap, the rate
`account-patronage` reads for the terms' first year, against
art. 14's ceiling for the assembly of that year, the cap marked where it
is over it and the ceiling said not recorded for a year
`patronage.ceiling` does not hold. Below the figures, as their
citation, is the sentence the members adopted, read from core's policy
register, and the motion that adopted it (`motion-patronage`); and
`statements`, each
worker's part of each year's work share, a statement's page opening on
its part basis by basis against each basis's portion and weight. Each
page is laid out as `panels` ([record page
layout](../../../../_corpus/doc/architecture.md#record-page-layout)),
its Notes, its body, after its panels; a statement keeps no body. Approving is
`motion-patronage`'s form over this feat's write; distributing and
employing follow the approval, and adopting terms a rule's adoption, with
no form. Printed, a page drops the shell and reads as a
document.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its tones are its own maps in `models/distribution.ts` (a distribution's
stage) and `models/terms.ts` (terms governing the year, a clause
adopted or still drafted), never a literal in a block's markup.

## Lanterne

- The statutes' patronage terms, the founding assembly's rule
  `m-2021-001/44`, copied into `m-2021-001-44`, divide the work
  share by pay, employ half of each associate's part in shares, and pay
  at most 3,5 % on the capital. Their page shows 100 % by pay, 50 % in
  shares, blocked until 1 June 2031 for 2025's parts, and 3,5 % against
  2026's ceiling of 5,36 %, above the founding assembly's sentence.
- The 2025 surplus of 61 400 € is a draft distribution: m-2026-006
  approved its split in June, 27 630 € (45 %) to the members for their
  work, divided by pay, 9 210 € (15 %) to the legal reserve, which is
  under the capital, 24 111,78 € (39,27 %) to the development fund, and
  448,22 € (0,73 %) as interest on the 13 000 € of capital, 3,45 %, under
  the 455 € the terms allow. Approved citing it, ten parts make
  27 630,00 €; the distribution and the ten credits that follow it, each
  signed by Camille, buy 270 shares (13 500 €), blocked until
  1 June 2031, and leave 14 130 € owed in cash.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `core/sql/analytics.sql`, publishes `patronage.distributions`, `patronage.shares`, `patronage.terms_adopted` and `patronage.parts` to the analytics shell: each distribution and its split, the terms adopted, and each distribution's parts summed by basis. A worker's part is theirs, so no row is one worker's. `patronage.distributions`, `patronage.shares` and `patronage.terms_adopted` are scoped by `circle`, the circle that owns each row, and `patronage.parts` is shared by `distribution` and `basis`. `patronage.parts` is counted: `patronage.parts_contributions` holds each worker's part by basis, which only the port reads, to withhold a basis from a reader where open books does not share it ([what is withheld](../../core/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `core/ts/src/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
