+++
title = "Returns"
updated = 2026-12-24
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
| distribution | `id`, `year`, `currency`, `surplus`, `basis`, `approved?`, `distributed?` | one per financial year's surplus; `basis` is how the work share divides, as its year's terms say: by `salary`, `hours`, `equal` or a `mix`; `currency` the split's, the coop's base unless it says otherwise, its surplus, shares and parts in that currency's minor units, which the entries drafting, approving and distributing it carry |
| share | `kind`, `percent`, `amount` | `work`, `legal` (the legal reserve), `development` (the development fund) or `interest` (on capital); a share of nothing has no row |
| part | `distribution`, `worker`, `basis`, `quantity`, `paid_in?`, `amount` | a worker's part of a distribution's work share on one basis: what they were paid, in minor units of `paid_in`, the currency of their pay, which need not be the distribution's and which a part by pay alone names; the minutes they worked; or one equal part; and the minor units of the distribution's currency it gave them |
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
account feat's, which this feat reads through `account-returns`; the
law caps it at the average of
the rates of return on private companies' bonds (the TMO) the minister
published for the three calendar years before the assembly, plus two
points (loi n° 47-1775 du 10 septembre 1947, art. 14): 5,36 % for an
assembly in 2026, from the six half-yearly rates the minister published
in the Journal officiel for 2023 to 2025 (3,14, 3,37, 3,18, 3,26, 3,525
and 3,705 %), which the account feat's French data holds, each citing
its notice ([account](../account/index.md)). The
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

## Commands

| Action | Label | Why |
|---|---|---|
| `POST /api/returns/terms.adopt` | ordered, `adopt-policy` by motion | the work share rule a passed motion adopted copied into its terms, once |
| `POST /api/returns/distribution.draft` | confluent | finance drafts a year's split for the assembly to approve; drafted again, the latest stands until it is approved |
| `POST /api/returns/distribution.approve` | ordered, `approve-distribution` by motion | the assembly's motion approves the split, once, and fixes each worker's part |
| `POST /api/returns/distribution.distribute` | ordered, `approve-distribution` by motion | the approved split posted to the books, once, following the approval and citing its motion |
| `POST /api/returns/part.employ` | ordered, `approve-distribution` by motion | what an associate's part buys in shares credited to their capital, once, following the distribution and citing its motion |

Each command takes a list of items and answers what applied and what
was refused, each refused item by its place with its reason and fix,
and its label declares whether a call's items stand or fall together
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
terms adopted together bind together, and a call of approvals, of
distributions or of a body's saves is whole or nothing, `atomic: true`;
each year's draft stands alone, one approved since leaving the others
drafted, and so does each associate's employment, one employed already
leaving the others credited, `atomic: false`.

- **distribution.draft** is a register: a draft is the year, and drafting
  it again replaces it, the latest standing, until it is approved, after
  which it never changes. A split's shares make the whole surplus,
  split from it to the cent with `cella.allocate`, under the basis of the
  adopted terms governing its year (`returns.drafts`); the law's
  floors are judged at its approval. Percents are sent in hundredths.
- **terms.adopt** follows the adoption of a rule whose values are named
  for this feat (`returns_salary`, `returns_hours`, `returns_equal`,
  `returns_capital`, each a share in percent, and `returns_interest`,
  which a rule may leave out since the capital's terms hold the rate),
  which `motion-returns` carries once the adoption settles
  ([policies](../../../../_corpus/doc/architecture/policies.md)); it
  cites the motion that adopted the rule, settles only if that motion
  closed and passed, and never over a year whose distribution is
  approved. Terms divide the whole work share.
- **distribution.approve** cites the assembly's motion approving the
  split (`motion-returns`); it settles only if that motion closed
  and passed, the year is over and its books closed (`account-returns`).
  In the same write, the grafts that know each basis make the workers'
  parts (`payslip-returns`, `returns-timesheet`), and their guards
  check them.
- **distribution.distribute** is ordered because the split is posted
  once, after its approval. It follows the approval as an effect in its
  transaction, citing it, its actor whoever signed the approval, and citing the same motion
  (`motion-returns`), so it settles only if that motion closed, passed
  and approved this split. The handler that posts it is `returns-transaction`'s,
  which wraps this feat's `distributing` spec with the entry and reacts
  to the approval with it.
- **part.employ** is ordered because a part buys shares once. It follows
  the distribution as an effect citing it for each associate whose part
  buys some, citing the motion as the distribution does. Its
  handler is `account-membership-returns-transaction`'s, which posts
  the credit, records it and adds the shares to what the associate holds.
  A refused one leaves the distribution and every credit before it
  settled, and says why; what it would have bought stays owed in `424`.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `returns:distribution:approve`, `returns:distribution:distribute`, `returns:part:employ` and `returns:terms:adopt`.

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

The returns feat owns the guards about its own collection:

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
  `motion-returns`'s;
- that every period of the year is closed: `account-returns`'s, since
  the periods are the account feat's;
- each worker's part on a basis: `payslip-returns`'s by pay and in equal
  parts, `returns-timesheet`'s by time worked, each the graft that knows
  the basis;
- that 15 % goes to the legal reserve until it reaches the highest amount
  the capital ever reached (art. 33, 1°), and the split's entry:
  `returns-transaction`'s, since the reserve and the capital are
  balances of the journal;
- the rate of interest the capital earns in a year: `account-returns`'s,
  read from the capital's terms, or from this feat's terms for a year
  no capital terms set one; and that the interest on capital is at most
  that rate of the capital (loi n° 47-1775, art. 14):
  `account-membership-returns-transaction`'s, the graft that sees the
  rate and the journal's capital both;
- what of a part buys shares and what is paid: `account-membership-returns`'s,
  and the shares credited to the associates' capital accounts and the
  return to the federation: `account-membership-returns-transaction`'s.

## What it does not know

Returns knows no accounts, transactions, members, motions, payslips
or time. Its approval, its parts, its posting and its credits arrive
through grafts. Paying the cash left owed in `424`, presence at the
year's end and seniority (art. 33, 3°), and a fiscal year other than the
calendar year are not built. The surplus a draft divides is typed by
finance, from the books the accountant keeps: the journal here does not
yet hold every entry it is drawn from.
The TMO is the account feat's French data, not this feat's, and so is
art. 14's ceiling drawn from it (`account.ceiling`). A distribution's
page shows the ceiling at the assembly that approves it, the year
after, beside the rate of interest the terms pay on its year, which
`account-returns`, seeing both, adds to it. That the terms' rate is
within the ceiling at each assembly that applies them is the members'
to adopt, and no write is refused over it.

## Schema

`returns` (`server/drivers/pg/`):

- `returns.terms`: the statutes' terms for the work share, each
  copied from its rule, `stays_adopted` keeping them as they were;
  `terms_for(year)` names the terms governing a year and
  `basis_of(terms)` what they divide by. Their `interest`, added by
  `005-interest.sql`, is the rate of interest on capital that terms
  adopted before the capital's terms held it carry: the rate is the
  capital's clause, the account feat's terms', and
  `account-returns` reads it from here only for a year no capital
  terms set one; since `012-interest.sql` a rule need not mark it, and
  terms whose rule marks none carry 0.
- `007-rule.sql`: `returns.work(marked)`, `returns.reads(marked)` and
  `returns.terms_flaw(marked)`, a rule's values by name, typed, whether
  it marks a value of this feat's, and what is wrong with the terms they
  would make, or null: the four shares of the work share marked, and
  `returns_interest` where it is, each a share of at most all, the
  weights adding up to 100; `returns.terms_from(ref)` copies a rule's
  values into terms, or refuses them (SQLSTATE `09000`).
- `returns.distribution` and `returns.share`: a year's surplus, the
  basis of its work share, the days it was approved and distributed, and
  its shares; `stays_approved` and `share_fixed` keep an approved split as
  it was, and let it be distributed once. `share_of(distribution, kind)`
  reads a share's cents, and `portion(distribution, basis)` the cents of
  the work share a basis divides, split by the terms' weights with
  `cella.allocate`.
- `returns.part`: each worker's part by basis, which `part_fixed` lets
  in only in the write that approves and never changes after. The feat's
  own approve writes them: it asks each division an extender registered
  by `returns.register_division(basis, division)`, its published
  register, a function of the distribution answering each worker's
  quantity, the currency a quantity by pay is in, and amount on that
  basis, called by its schema and name with
  the distribution cast to the type it was registered with, so a
  division overloaded under its name runs the overload registered, and
  inserts what it answers; it
  knows no basis's graft by name, and no graft writes a part or puts a
  trigger on `returns.distribution`;
  `divided(distribution)` sets each basis's parts against its portion, and
  `returns.statement` sums each worker's parts for a year.

Triggers raise SQLSTATE `09000`. The app role may select, insert parts and
terms, set a distribution's `approved` and `distributed`;
the guards role, `cella_guards`, may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

`returns:distribution:draft` judges its power over the distribution's
own circle, read by `returns.owning_distribution(jsonb)`, the one the
body's save registers, never over a circle its payload names
(`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Personal data

A part's quantity and amount are what a worker was paid or worked and
what it earned them: personal data of class `payroll`, registered by the
worker (`003-personal.sql`), kept five years (Code du travail, art.
L3243-4) and redacted after.

## Body

Terms and a distribution each keep a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `returns:body:save-terms` and `-distribution` (`server/drivers/pg/010`, `011`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`returns.legible_<kind>`), and `based` refuses one that did not merge the body it replaces.

`stays_adopted` and `stays_approved` leave the body free, and an update that changes another column beside it is refused as that column alone is. `stays_adopted` passes an update that changes no column but the body, keys included. `stays_approved` fires by the columns an update sets, every one but the body (`BEFORE UPDATE OF`), not by the values it changes: a save of the body alone passes once the split is fixed and when repeated, and distributing again on the day it was distributed, which sets `distributed` to the date it holds, is refused as on any other day.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, is refused with another column beside it, refuses a distribution distributed again on its own day, and holds that every column of `returns.distribution` but the body fires `stays_approved`.

## Guards

- `returns.splits`, on `returns:distribution:approve`: the write
  approved the split on the verdict date, its year over; the shares add up
  and honour art. 33's floors, citing the article when refused.
- `returns.divides`, on `returns:distribution:approve`: the year has
  adopted terms, the distribution names their basis, and each basis's
  parts add up to its portion.
- `returns.distributes`, on `returns:distribution:distribute`: the
  split was approved, and this write distributed it on the verdict date.
- `returns.employs`, on `returns:part:employ`: the split was
  distributed, and the worker the payload names has a part in it. What
  the part buys and its credit are `account-membership-returns-transaction`'s.
- `returns.adopts`, on `returns:terms:adopt`: the write copied the rule
  it names into terms on the verdict date, their weights add up to 100,
  and no year they would govern is approved; `returns.copies`, on the
  same op, that they are what the rule marks, from the year it applies
  in.

Each guard's conditions are returns' rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
the order its guards try them; `returns.drafts`' too, on
`returns:distribution:draft`. What a split's shares and parts hold
against its surplus and art. 33's floors, which terms govern a year,
whether a worker has a part and whether a year the terms would govern
is approved read several records, and terms' weights are percents in
hundredths where a rule reads whole numbers: those are `sqlOnly`. Each
guard from rules says its rules' words, a `sqlOnly` rule's among them,
their reason and their fix with the values it read: the distribution
by its id, or the year a draft names, the day it was approved, its
shares' percents and amounts summed against its surplus, the first kind
of share off its percent, the rule an adoption names, the terms by
their id, their weights summed and the first approved year they would
govern, and never a member, so a refusal reads the same in the preview
and from the notary: `2026 is not over. Approve it once its year is
over.` The
driver, `server/drivers/pg/rules.ts`, lists each guard returns
registers: its five with the columns their rules read; `divides`
`sqlOnly`, every condition of it over the terms and the parts, and
`copies` `sqlOnly`, no `SELECT CASE`, over the rule's policy; and each
body's three `sqlOnly`. `_tests/conformance.test.ts` (`cella
test conformance returns`) holds each guard's `WHEN`s equal to its
rules compiled and its `THEN`s to their words, and refusing and
allowing as `decide` does over generated states, by the same rule and
in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

Each action folds by `server/drivers/pg/009-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
terms adopted by the SQL the handler runs, `returns.terms_from`,
which must make the terms the entry names; a split drafted from the
surplus and the percents its entry keeps, as its handler drafts it,
in the currency the entry names, which a draft again sets on the row
with its surplus; an approval on its entry's day with the parts the
entry keeps, each worker's quantity and amount as their commitments,
since the divisions that made them read pay and time the log keeps no value of; and a
distribution on its entry's day, whose entry returns-transaction
folds.

Its evolve (`shared/models/evolve.ts`) makes the terms, the
distributions, their shares and the workers' parts from its domain
events as its folds do: terms copied once from their rule, under the
id its fold makes of it, adopted on the day the entry names; a year's
split drafted from the surplus and the percents its entry keeps, in
the currency it names, drafted again under the id and in the currency
it was first drafted with while it is not approved, its shares
replaced by those of a percent above nothing, each split from the
surplus to the minor unit as `cella.allocate` splits it; a split
approved on the entry's day with the parts its entry keeps, each
quantity and amount as its commitment; and distributed on the entry's
day. It refuses what the folds and triggers refuse, terms copied
twice, a draft of a year approved, an approval on another day, a
distribution distributed twice or before it is approved, a part made
twice and a figure kept plain, and an event on a distribution not
there, which the folds pass over. An erasure of a worker's `payroll`
data takes their parts' commitments, as the fold takes them. The
values terms copy from their rule, the year they govern from, the
weights of pay, hours and equal parts, the part employed in capital
and the rate of interest, are read from core policy's register, which
no entry of this feat names and no evolve rebuilds, so it leaves them
out, and with them a distribution's basis, which the terms governing
its year make; and each record's body, which a body's save folds
apart, and its circle, the assembly's. It replays a log from the rows
its founding carried, each event upcast from the version its entry was
written at, as the notary stamped it (`$v`), to the latest before
evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to
`returns.terms`, `returns.distribution`, `returns.share` and
`returns.part`, row for row, each commitment as the fold applied it
(`server/drivers/pg/replay.ts`, [replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
The folds stay the authority.

## Handlers

Returns' handlers load, decide, evolve and append, as expense's do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)): each loads
what it decides on as its reader, before the notary's transaction
`write` opens, one they cannot read loading as none, and reads the rest
inside it. Each command maps every item of a call to the write it makes
of one, and core's db runs them as one call (`call`), signed once, each
item in its own savepoint, all or nothing as its label's `atomic` says.
Each command is read as the
domain event its entry will be, by the actor on the verdict date;
returns' evolve (`shared/models/evolve.ts`) makes what it
changes, and returns' rules (`shared/models/rules.ts`) judge
it, so a write they refuse is refused before anything is written, in
the rule's words. The guards and the triggers still judge the write as
the notary settles it, the authority, and the rules marked `sqlOnly`
are theirs alone. A body's save stays the body's: it loads the terms or
the distribution as its saver first, one they cannot read refused as one
not there, in the same words, `no terms <id>` or `no distribution <id>`.

- `adopt` (ordered): loads the day the rule the command names was
  adopted, as its reader; inside the transaction it reads the terms
  copied from the rule, if any, and the verdict date; a rule copied
  already is refused there, `<rule> are copied into
  terms already`, in `returns.terms_from`'s words. Evolve makes the
  terms adopted the day the rule was, so terms not adopted on the
  verdict date are refused by the rules. Its version is the terms it
  loaded, none: the append copies the rule's values into the terms by
  `returns.terms_from`, which evolve leaves out, and is refused where
  another write copied the rule since the load, in the same words, or
  where it makes other terms than evolve's, `<rule> makes <terms>, where
  <id> were read`.
- `draft` (ordered): loads the year's distribution, if any, as its
  reader, and reads the coop's base currency in the transaction; one
  approved or distributed is refused on what it loaded, in
  `returns.stays_approved`'s words, `the <year> surplus was
  distributed on <day>` or `approved on <day>`, and a percent below
  nothing, `<year>'s <kind> share is below nothing`. Evolve drafts it,
  under the id and in the currency it was first drafted with, a draft
  naming another refused, `<year> was drafted in <currency>, and this
  draft is in <currency>`, or in the one a first draft names, the base
  where it names none, its shares split from the surplus to the minor
  unit, and the rules judge it. The append inserts a distribution not
  loaded, or updates the one loaded only where it is still as loaded, its version, and replaces
  its shares by evolve's; the basis of the terms governing the year,
  which evolve leaves out, is set by SQL on every draft, its surplus
  changed or not, so a redraft after new terms govern the year takes
  theirs. Whether those terms exist and the percents make 100 % is
  `returns.drafts`' alone.
- `approve` (ordered): loads the distribution as its reader; none, and
  one they cannot read, is refused at the load in its guards' words,
  `no distribution <id>. Name a year the coop drafted a distribution
  for.`, and one approved or distributed in
  `returns.stays_approved`'s words. Evolve approves it on the verdict
  date, the rules judge it, a year not over among what they refuse, and
  the append sets its `approved` only where it is still as loaded, so
  its parts divide the split the approval judged. In the same write it
  makes its parts by `returns.divide`, as each basis's registered
  division answers them; the payload keeps them, each quantity and
  amount as its commitment, and evolve makes them from the entry on
  replay.
- `distributing`: the spec that loads the distribution as its reader,
  refuses none and one they cannot read at the load, one distributed
  and one not approved on what it loaded, in its guards' words
  (`<id> is not approved by the assembly. Approve it by motion
  first.`), evolves its
  distribution on the verdict date, judges it by the rules and appends
  it only where it is still approved and undistributed as loaded;
  `returns-transaction` wraps it with its entry, its load passed
  through. `distribute` calls it alone, the feat's own command; where
  `returns-transaction` is installed, its `posted` guard refuses a
  distribution that posts no entry.
- `part.employ` has no spec here: it changes nothing of this feat's, and
  its handler is `account-membership-returns-transaction`'s.

A distribution's version is all a write judged of it: its approval,
its distribution, its surplus and its shares, as loaded. Its append
locks the distribution's row before it compares them, as every
distribution's append does, so a draft racing it waits and then finds
the split it wrote; one that finds any of them moved on since the load,
a redraft's surplus or percents among them, is refused, `<id> moved on
since it was read`, and writes nothing.

The handlers reach the database only through one port
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: `Returns`, to load what of a rule terms would
copy, to read the terms copied from it with who writes and the verdict
date, to copy a rule into terms, to load a distribution by its year or
id as evolve holds it, with its shares, to read the coop's base
currency with who writes and the verdict date, to load a bodied record,
and to append what evolve left of it where it is as loaded, to
make an approved distribution's parts, and to lock and save a terms' or
a distribution's body. Its pg driver, `server/drivers/pg/returns.ts`,
holds their SQL; the api binds each handler to it
(`server/api/writes.ts`), each command named by its verb and its
entity, `adoptTerms`, `draftDistribution`, `approveDistribution`,
`distributeDistribution`, `saveBodyDistribution` and `saveBodyTerms`,
taking a list of items and answering `Called`, `{ applied, refused,
entry }`, and `distributing` one item's write, so the shell, `motion-returns`,
`returns-transaction` and every write a test calls take no port.

## Tests

`_tests/distribution.test.ts` (`cella test slice returns`):
Lanterne's 2025 split passes; a split under the floors, one that misses
its surplus or a percent, and a year not over are refused; a split is
approved once and never changes after; only an approved split is
distributed, once, and a part is employed only once its split is
distributed. `_tests/terms.test.ts`: the terms governing a
year and what they divide by; each basis's portion, adding up to the
work share; parts that add up pass, one missing or a basis the terms do
not name is refused; parts are made only in the write that approves and
never change; a work share rule marks the four shares of the work
share, its rate of interest optional, a rule marking none making terms
of 0 %, and divides the whole of it; terms are copied from it, those that would govern an
approved year are refused, and adopted terms never change; the
adoption's handler copies a rule into the terms evolve makes, refuses a
rule copied already at the load, and refuses an append over a rule
another write copied since the load, rolling it back.
`_tests/distributions.test.ts`: the distributions' handlers draft a
year with the shares evolve splits, draft it again, approve it with the
parts its division makes and distribute it; one approved or distributed
is refused at the load, one not approved and a year not over before
anything is written, and an append over a distribution another write
moved since the load, a redraft of its surplus or of its percents
between the load and a draft's or an approval's append among them, is
refused, rolling it back; a redraft of the same surplus takes the basis
of the terms adopted since its year was drafted.
`_tests/drafts.test.ts`: a split drafted under adopted
terms whose shares make its surplus passes, a year with no terms,
shares that miss 100 % and an approved split are refused.
`_tests/evolve.test.ts`: a fixture log folded by the SQL folds
and replayed by evolve gives the same rows, carried rows and an
erasure folded by the SQL folds too; `_tests/against.test.ts`:
the comparison names a missing row, an extra one and a changed column.
`_tests/intended.test.ts`: approving shows the split approved
on the day the page read, distributing shows it distributed that day,
its figures, shares and basis as read; an approval of a split
distributed or approved on another day, a distribution of one not approved or distributed already,
a draft, a terms' adoption and a body's save are predicted by none. The
e2e scenario `distributed`, in Chromium, Firefox and WebKit one after
another, presses Approve on the 2025 distribution while its posts are
held back: its state reads approved at once, before anything reaches
the log, and with a month of 2025 staged open, refused, it returns to
draft with the guard's reason. In the first browser Approve then
settles with no mark, its posting refused as January 2027 is not open;
in each, Distribute held back reads distributed at once and, refused as
the month is not open, returns to approved with the reason; the month
opened, Distribute settles in the first browser with no mark. The e2e
scenario `returns` adopts a rule of new terms and runs a second year, 2026, from
its periods to its distribution with no fixture SQL.

## Reads

A worker's parts of a work share, and so their statement, read for the worker and for whoever holds `distribute-surplus` (`server/drivers/pg/004-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)); distributions and their shares stay everyone's. `returns.statement` reads as its reader. A write's transaction reads every part.

Each form declares its fields beside its reader, in
`server/api/forms.ts`, a body's save in its `server/api/body-*.ts`, and
a command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a draft its
`year`, a number, and its `surplus`, money in the base currency, each
required, and the percents `work`, `legal`, `development` and
`interest`, each a number, `drafted`; an approval its `motion`,
required, `approved`; and a body's save, a distribution's or the terms',
core body's `saved`. So `cella returns draft --help` lists them, and a
flag or a field none declares is refused before anything is signed.

## Shell

The `distributions` collection, each year's surplus in a list, the
latest first, a distribution's page, its header's crumb its id, showing its
state, draft, approved or distributed, the basis its work share divides
by and the days it was approved and distributed, opening on its Split
panel: each share of the surplus, the work share, the legal reserve,
the development fund and interest on capital, its percent and its
amount, in a table ruled off under the surplus. Its By basis tab shows
how the work share would divide, member by member, as the basis grafts
draw it (`payslip-returns` by pay, `returns-timesheet` by time worked);
once approved, each worker's part is their statement's. Its Return tab,
once it is distributed, is the year's return to the federation
(`account-membership-returns-transaction`). Its related
links name the motion approving it (`motion-returns`), the entry that
posted it once it is distributed (`returns-transaction`) and, once it is
approved, the year's statements; its New form drafts a year's split.
`bases`, the returns terms by year, governing, to govern or replaced,
each copied from its rule, a terms page naming the rule as a property and
opening on its Clauses panel, adopted or still drafted and the day it
was adopted: in a sentence, how the work share divides, by pay, by time
worked and in equal parts, each its percent; the percent of a worker's
part employed in shares; and the most interest capital earns under
them. Its related links name the motion that adopted the rule
(`motion-returns`); and
`statements`, each
worker's part of each year's work share, a statement's page opening on
its part basis by basis against each basis's portion and weight. Each
page is laid out as `panels` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)),
its Notes, its body, after its panels; a statement keeps no body. Approving is
`motion-returns`'s form over this feat's write; distributing and
employing follow the approval, and adopting terms a rule's adoption, with
no form, but `returns-transaction`'s Distribute button where the
posting that follows the approval was refused. Approve and Distribute
show their result at once on the distribution's page, predicted by its
evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's
answer reads the distribution again: Approve, the split approved on the
day the page read, its state approved; Distribute, the split
distributed that day, its state distributed. Refused, the distribution
returns as read, the guard's reason given. Its figures, shares and
basis stay as read, and the parts the approval makes are its
statements', which the page does not show. A write evolve refuses from
the split shown, an approval of one distributed or approved on another
day or a distribution of one not approved or distributed already, is
predicted by none, its
refusal the write's answer. A terms page posts no write: its terms are
copied as the motion adopting their rule closes, on the motion's page,
so it predicts none, nor a draft, a body's save or a create. Printed, a
page drops the shell and reads as a document.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its tones are its own maps in `shared/models/distribution.ts` (a
distribution's stage) and `shared/models/terms.ts` (terms governing the
year, a clause adopted or still drafted), never a literal in a block's
markup.

## Code

Returns is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its terms, distributions and their shares, statements, its two bodies, its actions, its rules, its evolve and what its distribution page's writes intend by it; `./models` |
| `server/ports/` | interfaces | `Returns`, what its handlers need of storage |
| `server/handlers/` | handlers | `adopt`, `draft`, `approve`, `distribute` and its `distributing` spec, and each body's save, each a command over a call's items, handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Returns` port over `returns.*`, its reads of distributions, terms and statements, its bodies', its rules compiled to its guards' SQL, and its replay's comparison with its folds |
| `server/api/` | api | its slice, its writes bound to the pg driver, its forms, its bodies' mounts, its published queries, and its analytical contract; `./api` |
| `client/components/` | components | `Basis`, `Divides`, `Draft` and `Shares` |
| `client/api/` | bindings | the handles of its `bases`, `distributions` and `statements` collections, in `collections.ts`, by which other slices extend or list them and its views mount them, and their pages' tabs, `distributionsTabs` and `statementsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `distributions`, `bases` and `statements` collections and the page of each, which the shell mounts by spec; `./app` |

## Lanterne

- The statutes' returns terms, the founding assembly's rule
  `m-2021-001/44`, copied into `m-2021-001-44`, divide the work
  share by pay, employ half of each associate's part in shares, and pay
  at most 3,5 % on the capital. Their page's clauses say 100 % by pay,
  50 % in shares and at most 3,5 % interest.
- The 2025 surplus of 61 400 € is a draft distribution: m-2026-006
  approved its split in June, 27 630 € (45 %) to the members for their
  work, divided by pay, 9 210 € (15 %) to the legal reserve, which is
  under the capital, 24 111,78 € (39,27 %) to the development fund, and
  448,22 € (0,73 %) as interest on the 13 000 € of capital, 3,45 %, under
  the 455 € the terms allow. Approved citing it, ten parts make
  27 630,00 €; the distribution and the ten credits that follow it, each
  signed by Camille, buy 270 shares (13 500 €), blocked until
  1 June 2031, and leave 14 130 € owed in cash.

## Queries

The grafts joining returns read it only through the queries its server api declares, `server/api/queries.ts`, never its tables: `returns.adopted_terms`, each returns terms adopted, the policy it copies and the day it applies from, `returns.drafted`, each year's distribution, drafted, approved and distributed, `returns.allotted`, each worker's part of a distribution's work share by its basis, `returns.booked`, each distribution as the books post it, its year, its currency, its surplus and the day it was distributed, `returns.split`, each share of its split, its kind and amount, `returns.adopted`, each of the statutes' terms adopted, the year they apply from, their weights and their highest rate of interest, and `returns.statement`, each worker's statement for a year, their part of the work share in all and by basis, views in `server/drivers/pg/013-queries.sql` reading as their reader under the tables' row-level policies ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), beside its analytical contract's `returns.terms_adopted` and `returns.distributions`, which read as their owner ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). account-membership-returns, account-membership-returns-transaction, account-returns, motion-returns, payslip-returns, returns-timesheet and returns-transaction read them, their guards as `cella_guards`, who reads the whole, and their divisions as their owner, which divide every worker's pay or time; their shares before an approval, payslip-returns' `work_shares` and returns-timesheet's `time_shares`, read `returns.drafted` as their owner too, functions declared `audience: shared` that keep each worker's part for the distribution's readers and the worker. The web shell serves each query as any query.

Of each worker's part of a distribution, returns publishes `returns.allotted` once it is approved, as its reader reads it, and nothing before: what a worker's part would be before the approval is the dividing graft's, released by right to whoever reads the distribution and to the worker, never a total and never through the port ([one release path](../../../../_corpus/doc/26-12-18-one-release-path.md)).

The grafts joining returns call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `returns.terms_for`, the terms governing a year, `returns.share_of`, a share's amount in cents and `returns.portion`, the cents of a distribution's work share a basis divides. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `returns.distributions`, `returns.shares`, `returns.terms_adopted` and `returns.parts` to the analytics shell: each distribution and its split, the terms adopted, and each distribution's parts summed by basis. A worker's part is theirs, so no row is one worker's. `returns.distributions`, `returns.shares` and `returns.terms_adopted` are scoped by `circle`, the circle that owns each row, and `returns.parts` is shared by `distribution`, `basis`, `paid_in` and `currency`: each amount names the distribution's, `money: currency`, and each quantity by pay the currency it was paid in, `money: paid_in`, so no report adds pay in unlike currencies; minutes and equal parts name none. `returns.parts` is counted: `returns.parts_contributions` holds each worker's part by basis, its quantity and its amount, which only the port reads, to withhold a basis from a reader where open books does not share it ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
