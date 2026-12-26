+++
title = "Account"
updated = 2027-01-01
+++

The org's accounts and what its members own: the chart of accounts,
members' capital accounts, reserves and funds, the periods the books are
kept in, the statutes' terms for its capital, and the presentation of the
financial statements, their rubrics and the spans they are drawn for. A
year's surplus and how it is shared out is the `returns` feat's.
This is the
coop-specific layer that generic accounting software lacks. An account
holds no balance of its own: its balance is the sum of the journal lines
posted to it, which the `account-transaction` graft reads from the
`transaction` feat.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| account | `code`, `label`, `kind`, `cash`, `parent?`, `holder?`, `frozen` | `code` is unique in the scope and follows the national chart (the French PCG for a SCOP), its `label` in English |
| period | `month`, `closed?` | one per month of the fiscal year; open until closed, never reopened |
| terms | `id`, `policy`, `from`, `currency`, `share`, `minimum`, `instalments`, `delay`, `repayments`, `interest`, `adopted` | the statutes' capital clauses, copied from the rule (`policy`) a motion adopted, from the day it applies: the currency the share is written in, `50 €` the euro, and the value of a share in its minor units, the fewest shares an associate subscribes, the most monthly instalments they pay them in, the months after an exit before the first repayment, the number of yearly repayments, and the highest rate of interest, in percent, the capital earns, or none where the rule sets none |
| rubric | `id`, `sheet`, `n`, `kind`, `label`, `side?`, `prefixes`, `adds`, `subtracts` | a rubric of the balance sheet or the income statement, in the order the PCG's models list them for a small company: a `heading`; a `line`, gathering the accounts whose code its longest matching prefix names, debit positive on the `debit` side (assets, expenses) and credit positive on the `credit` side (liabilities, income); or a `total`, adding and subtracting other rubrics of its sheet |
| report | `id`, `kind`, `since`, `until`, `before`, `closed` | a span the statements are drawn for, derived from the periods: each month (`2026-10`), quarter (`2026-Q4`) and year (`2026`) holding one, against the span of the same length before it, closed once every period of it is |

An account's `kind` is its place in the books: `asset`, `liability`,
`equity`, `income` or `expense`. Capital accounts, reserves and funds are
equity accounts distinguished by their code: `1013` holds members' paid-up
capital, one account under it per member (`101301`, …, two digits or
more, so `1013100` follows `101399`), `1012` what they
subscribed and have not paid, owed by them in `4562`, `1061` the legal
reserve, `1068` the development fund, an indivisible reserve; `4567` is
what the org owes associates who left (the PCG's accounts, Règlement
ANC n° 2014-03, not verified on Légifrance). A capital
account names its member by address, as text (`holder`); it has no key
into `member`, and the `account-membership` graft checks it.

The parent the members' capital accounts sit under is named by its
account role, `paid-capital`, never by its code
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)):
`account.code(role)` (`server/drivers/pg/016-roles.sql`) gives its code in the
jurisdiction's chart, `1013` in France, `100`, the capital social, in
Spain, `3100` in the United States and in Canada, whose charts no law
sets, and `3000`, share capital, in the UK, from the feat's jurisdiction
data, the shape in `models/jurisdiction.ts`, France's in
`models/jurisdictions/fr.ts`, Spain's in `models/jurisdictions/es.ts`,
the United States' in `models/jurisdictions/us.ts`, the UK's in
`models/jurisdictions/gb.ts` and Canada's in
`models/jurisdictions/ca.ts`, and refuses a role the data does not map.
A country's file is its `Levels` (`@cella/org-models`), keyed by level:
the country, by its ISO 3166-1 code, whole in the shape; a state or
province, by its ISO 3166-2 code, and a locality, by its name after its
state's or its country's code and a slash, each setting only what it
changes of the level above. The registry merges the levels an org's
record names, the most specific winning. An org's chart holds the
accounts the journal's data names for each tax its jurisdiction levies,
each levy its own: a Quebec org's, its GST's, `2200` and `1250`, and its
QST's, `2210` and `1260`, apart
([taxes](../transaction/index.md#taxes)).
The grafts that keep or read capital accounts name it so; what an entry
posts to is the journal's roles, `transaction`'s.

France's data holds the TMO beside its codes (`tmo`): the taux moyen de
rendement des obligations des sociétés privées, from which art. 14 of
loi n° 47-1775 draws the ceiling on the interest the capital earns.
The minister for the economy publishes it in the Journal officiel, a
rate for each half-year, by a notice the DG Trésor's site repeats; the
Banque de France and INSEE publish no figure of it. The data holds it
by civil year, once both halves are published, each half's rate in
percent as an exact decimal (`'3.525'`) with the notice that published
it: its publisher, its title, its address on Légifrance and the day it
appeared. It holds 2023 to 2025: 3.14 and 3.37 %, 3.18 and 3.26 %,
3.525 and 3.705 %. A year is added once its second half is published,
each January or February, as one figure and its notice for each half,
a small yearly change. Spain's data holds none.

The United States' holds California's ceiling at its `US-CA` level
(`ceiling`): its Cooperative Corporation Law caps a fiscal year's
distributions at 15 % of the contributions to capital (Corporations
Code § 12451), patronage distributions not among them (§ 12235). The
data holds the rate and the law that sets it, by its title and its
address; no federal law sets one, so the country's level holds none.
Canada's holds none at any level: what a share's interest may reach
under Quebec's Cooperatives Act waits on a reading of it, so
`account.ceiling` reads no ceiling there.

The ceiling is drawn from it, `account.ceiling(assembly)`
(`server/drivers/pg/018-ceiling.sql`): for a general assembly held in a
civil year, the average of the six half-yearly rates of the three civil
years before it, plus 2 points, in Postgres' exact decimals, never a
float, the average to sixteen places: 5.3633333333333333 % for an
assembly in 2026, from 2023 to 2025. Where one of the three years is
not held it computes no ceiling and names the first year missing, 2022
for an assembly in 2025 and 2026 for one in 2027. Where the data holds
a ceiling a law sets outright, California's, it is that rate at every
assembly, 15 %; in a jurisdiction whose data holds neither, Spain's,
it gives nothing. It refuses nothing:
whether a rate above the ceiling is refused is not ruled, and the
rate is the members' to adopt within it.

An account marked `cash` holds the org's money: the bank, a till. The
chart says which accounts are cash, and the `account-transaction` graft
reads the flag to keep money from leaving one except through the writes
with their own power and limit.

The financial statements present the chart in the PCG's rubrics, in the
order and with the prefixes of the models of the annual accounts for a
small company (Règlement ANC n° 2014-03, the système de base, art. 821-1
ff., not verified on Légifrance), each labelled in English as IFRS and
common EU usage name it: Assets, Non-current assets, Current assets,
Trade receivables, Cash and cash equivalents, Equity, Share capital,
Legal reserve, Retained earnings, Liabilities, Total equity and
liabilities; Operating income, Operating expenses, Profit or loss.
Each account sits in one rubric of each sheet, the line whose prefix of
its code is longest, and every code of classes 1 to 7 has one: classes 6
and 7 are the income statement's, and on the balance sheet they are the
result of the period, not yet carried to `12` by a closing entry, so every
account is presented once and the balance sheet balances. The fiscal year
is the calendar year.

## Lifecycle

| Thing | States |
|---|---|
| account | open → frozen (a departing member's capital, from the exit on) |
| period | open → closed |
| terms | adopted (copied once from a rule, citing the motion that adopted it) |

A frozen account never thaws and takes no new draws; what it held is owed
the member in `4567` and repaid on the statutes' schedule. A closed period
takes no new entries, and a correction to it is an entry in the first
open one. Adopted terms never change, and later terms govern from the
day their rule applies.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/account/draw` | bounded, `draw-account`, a mandate scoped `holder` | all or nothing | a member's draw on their own account, spending the draw limit granted in advance |
| `POST /api/account/terms.adopt` | ordered, `adopt-policy` by motion | all or nothing | the capital rule a passed motion adopted copied into its terms, once |
| `POST /api/account/period.open` | ordered | all or nothing | the month after the latest opens, so entries dated in it post; the next month's opening follows it |
| `POST /api/account/period.close` | ordered | all or nothing | nothing posts into a closed period |
| `POST /api/account/capital.pay` | confluent | each item alone | money an associate pays in on their subscription, a deposit |
| `POST /api/account/capital.spread` | confluent, `spread-capital`, a mandate scoped `holder` | each item alone | an associate spreads what they owe over monthly instalments from their pay |
| `POST /api/account/capital.repay` | ordered | all or nothing | a departed associate's capital repaid, one repayment, once and in its turn |
| `POST /api/account/account.freeze` | ordered, `exclude-member` by motion | all or nothing | an excluded member's capital accounts frozen, citing the motion that excluded them |
| `POST /api/account/own.freeze` | ordered, `withdraw-membership`, the legal mandate of the org's form, `person`'s, over their own | all or nothing | a member who withdrew freezes their own capital accounts |
| `POST /api/account/capital.subscribe` | ordered, `admit-member` by motion | all or nothing | a member admitted subscribes their shares: their capital account opened and the shares called, citing the motion that admitted them |
| `POST /api/account/capital.withdraw` | ordered, `exclude-member` by motion | all or nothing | an excluded associate's capital moved to what is owed them and its repayments drawn up, citing the motion that excluded them |
| `POST /api/account/own.withdraw` | ordered, `withdraw-membership`, the legal mandate of the org's form, `person`'s, over their own | all or nothing | an associate who withdrew moves their own capital to what is owed them, its repayments drawn up |

- **draw** is bounded because it spends a limit granted in advance, the
  member's draw limit, which the `account-membership` graft holds. A draw
  within it settles at once and, at rung 2, offline; beyond it, it is
  refused. It posts, so its handler and its guard are the
  `account-membership-transaction` graft's.
- **terms.adopt** follows the adoption of a rule whose values are named
  for this feat (`account_share`, `account_minimum`,
  `account_instalments`, `account_delay`, `account_repayments`, and
  `account_interest`, a share in percent, which a rule may leave out),
  which `account-motion` carries once the adoption settles
  ([policies](../../../../_corpus/doc/architecture/policies.md)); it
  cites the motion that adopted the rule, and settles only if that motion
  closed and passed.
- **period.open** is ordered because the months follow one another with
  no gap: the month after the latest opens only once it is there, as a
  period closes only after the one before it. Opening a month already
  open changes nothing.
- **period.close** is ordered because it fixes, by receipt order, which
  entries made the period: an entry received after the close's receipt is
  refused for that period.
- **capital.pay** is confluent because a payment in is a deposit: entries
  commute, and what is left to pay is their sum against the
  subscription. At rung 1 the guard refuses one beyond what is owed. It
  posts, so its handler and guard are `account-membership-transaction`'s.
- **capital.spread** is the associate's own register, the latest
  standing: no more instalments than the statutes allow, counting those
  already withheld from their pay, and none withheld past the plan's
  count, whatever the pay covered; what is left is paid in through the
  bank. The instalments are withheld when a pay run is paid, so its handler and guard are
  `account-membership-payslip-transaction`'s.
- **capital.repay** is ordered because a repayment is paid once and after
  the one before it, and not before the day it falls due. It posts, so
  its handler and guard are `account-membership-transaction`'s.
- **account.freeze**, **capital.subscribe** and **capital.withdraw** are
  what follows a passed motion's admission or exclusion of a member, each
  an effect in the close's transaction, its actor whoever closed it: they cite the motion
  (`account-motion` registers them by `motion.register_cite`), and
  settle only if it closed and passed and carried the admission or the
  exclusion of the member whose capital or accounts they move. The freeze is this feat's own
  write, `account-membership` reacting to the exit with it; the
  subscription and the withdrawal post, so their handlers and guards are
  `account-membership-transaction`'s, reacting to the admission and the
  exclusion.
- **own.freeze** and **own.withdraw** are the same two writes as the
  member's own, once they withdrew: no motion decides a
  withdrawal, so what follows it is signed by the member who withdrew
  and needs the same power, `withdraw-membership`, the guard that the
  accounts are theirs this feat's (`account.owns`), whatever mandate
  grants that power, since whose withdrawal it follows is identity, not
  a power. Each registers whose record it concerns too
  (`circle.lets_own`), and core's guard on the power judges it first: a
  legal mandate or a mandate scoped `holder` covers the actor's own
  capital alone. A power is a seat's or a motion's, never both, so each
  is an action of its own.

Every command this feat's handlers write, a period's opening and close,
an adoption, a freeze and a body's save, takes a list of items and
answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: months open and close in their order, so a
call of several applies all or none, as an adoption, a freeze and a
body's save do, one body at a time; a payment in and a member's spread
are each their own, so a call of several applies each one its guards
let stand. A call of several is one entry, signed once; a call of one
is the entry it always was. A draw and the capital's commands are the
calls of the graft whose handler writes them: their labels here declare
their `atomic`, and their calls take lists once that graft's do.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `account:account:draw`, `account:account:freeze`, `account:capital:pay`, `account:capital:repay`, `account:capital:spread`, `account:capital:subscribe`, `account:capital:withdraw`, `account:own:freeze`, `account:own:withdraw` and `account:terms:adopt`.

## Powers

No role is hard-coded. A write needs a power held through a mandate, and
the holder is whoever holds the role the mandate is granted to, the
circle whose motion carries it, the members of the circle it is granted to,
or every person the law of the org's form gives it to ([legal mandates](../../core/feats/circle/index.md#legal-mandates)).

| Action | Power | Lanterne |
|---|---|---|
| draw | `draw-account`, scoped `holder`: their own, within their draw limit | the members of `ag`, every member, 500 € |
| terms.adopt | `adopt-policy`, a collective mandate: it follows the adoption of the capital rule | the founding assembly's rule, `m-2021-001/43` |
| period.open | `close-period`: the power that keeps the periods | Julien, as finance |
| period.close | `close-period` | Julien, as finance |
| capital.pay | `record-receipt` | Julien, as finance |
| capital.spread | `spread-capital`, scoped `holder`: the associate's own | the members of `ag`: Inès, once admitted |
| capital.repay | `repay-capital` | Julien, as finance |
| account.freeze, capital.subscribe, capital.withdraw | `exclude-member`, `admit-member`, `exclude-member`, collective mandates: carried by the motion that admits or excludes the member | whoever closes the assembly's motion |
| own.freeze, own.withdraw | `withdraw-membership`, the legal mandate of the org's form, `person`'s, scoped `holder`: the holder is the actor, who left | the member who withdrew, after their withdrawal |

`002-powers.sql` registers period.close's, draw's and capital.spread's powers in `cella.power`, `004-capital.sql` own.freeze's and own.withdraw's,
`006-terms.sql` capital.pay's and capital.repay's, and `010-period.sql`
period.open's; the membership feat checks them.

## Invariants

The account feat owns the guards about its own collection:

- every account of classes 1 to 7 has a rubric on the balance sheet, and
  a total adds and subtracts only rubrics of its own sheet;
- terms are what their rule marks, copied once, pay interest on the
  capital of at most all of it, and repay a departing associate within five
  years of the exit (loi n° 47-1775, art. 18, the nominal value; the five
  years as Avise's guide to the SCOP gives them, its article not
  verified);
- the periods follow one another with no gap, each month opening after
  the latest or before the first;
- a period closes only after the one before it, and once;
- a frozen account stays frozen.

What it does not own:

- a year's surplus, its split and each worker's part: the `returns`
  feat's; that a year is closed before its split is approved, and the
  rate of interest the capital earns that year, `account-returns`'s;
  and that the interest share is at most that rate of the capital,
  `account-membership-returns-transaction`'s;
- that nothing posts into a closed period: `account-transaction`'s;
- who holds a capital account, and freezing it on exit:
  `account-membership`'s, through this feat's `freeze`; what a member subscribes, pays in and draws, and
  their capital moved to `4567` and repaid on exit:
  `account-membership-transaction`'s; the instalments withheld from pay:
  `account-membership-payslip-transaction`'s;
- what of a worker's part of the work share buys shares:
  `account-membership-returns`'s, and the shares credited:
  `account-membership-returns-transaction`'s;
- that the members decided the terms, and that the motion a
  subscription, a withdrawal or a freeze cites admitted or excluded its
  member: `account-motion`'s;
- the statements' figures, summed from the journal:
  `account-transaction`'s.

## What it does not know

Account knows no transactions, members, motions, distributions,
payslips or time. Its balances and its capital accounts' holders arrive
through grafts. A deduction for losses from a repayment, revolving
capital and dues are not built, nor are a fiscal year other than the
calendar year, the abridged models, or an account placed by the sign of
its balance, as a bank overdraft is among the debts.

## Schema

`account` (`server/drivers/pg/`):

- `account.account`: code, label, kind, `cash`, parent, holder (an address,
  as text) and `frozen`; `stays_frozen` keeps a frozen account frozen.
- `account.period`: a month (`2026-10`) and the date it `closed`; a
  trigger keeps a closed period closed.
- `account.terms`: the statutes' capital clauses, each copied from its
  rule, `stays_adopted` keeping them as they were; `capital_for(day)`
  names those that govern a day and `repayments(terms, exited)` the day
  each repayment of an exit falls due. The interest on capital is a
  capital clause (`interest`, added by `015-interest.sql`): the highest
  rate the statutes pay, in percent, the cap the interest share comes
  to; `interest_for(day)` reads the rate of the terms governing the day,
  as every capital clause is read, or null where they set none. Terms
  that set none, as those adopted before it do, leave `account-returns`
  to read the rate from the work share's terms.
- `account.capital(marked)`, `account.reads(marked)` and
  `account.terms_flaw(marked)`: a rule's values by name, typed; whether
  it marks a value of this feat's; and what is wrong with the terms they
  would make, or null: all five marked, the share an amount, the others
  whole numbers, repaid within five years, and `account_interest`,
  where it is marked, a share of at most all, which
  `account.interest(marked)` reads. `account.terms_from(ref)`
  copies a rule's values into terms, or refuses them (SQLSTATE `09000`).
- `account.subscribe_flaw(shares, day)`: what is wrong with subscribing
  that many shares on that day, or null: no terms govern it, saying the
  members adopt them by motion first; fewer than the minimum of the
  terms governing it, saying the minimum, the rule that sets it and the
  shares asked; or its month closed, saying the month and the first open
  one. It names no person, so a reason it gives may enter the log. Both
  guards that judge a subscription's terms call it, the subscription's
  own and the proposal's (`account-motion`), so they are written once.
- `account.rubric`: the statements' rubrics, seeded with the PCG's, in English;
  `rubric_of(sheet, code)` the line an account is presented in.
- `account.report`: the spans of the books, each with the span before it. It is the same for every reader, declared `audience: shared by kind, since`.
- `account.kind_of(code)`: the kind of account a code's class makes it, by
  the PCG's list of accounts (art. 932-1); an account opened by a write is
  of this kind.

Triggers raise SQLSTATE `09000`. The app role may select, insert accounts
(a capital account opens on a subscription, by `holding`), set a period's `closed`, an
account's `frozen`, and insert terms; the guards role,
`cella_guards`, may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`account.rubric` is a registry and names none.

## Personal data

A capital account's label names its member: personal data of class
`books`, registered by its holder (`006-personal.sql`), which the law
keeps ten years (Code de commerce, art. L123-22). Erasing a member who
has left restricts it until `cella vault sweep` redacts it.

## Body

A period, capital terms and an account each keep a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `account:body:save-period`, `-terms` and `-account` (`server/drivers/pg/012`–`014`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`account.legible_<kind>`), and `based` refuses one that did not merge the body it replaces.

`stays_closed` and `stays_adopted` leave the body free, and an update that changes another column beside it is refused as that column alone is. `stays_adopted` passes an update that changes no column but the body, keys included. `stays_closed` fires on an update that sets any column but the body (`BEFORE UPDATE OF`), not by the values it changes: a save of the body alone passes once the period is closed and when repeated, and closing it again on the day it closed, which sets `closed` to the date it holds, is refused as on any other day; `_tests/body.test.ts` holds that every column but the body fires it.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, and is refused with another column beside it, and by one who does not read the record.

## Guards

- `account.opens`, on `account:period:open`: the period exists and the
  months follow one another with no gap.
- `account.closes`, on `account:period:close`: the write closed the period
  on the verdict date, after the period ended, and after every period
  before it.
- `account.adopts`, on `account:terms:adopt`: the write copied the rule it
  names into terms on the verdict date, from the day the rule applies,
  as its values say, its rate of interest with them, and their clauses
  repay an exit within five years.
- `account.freezes`, on `account:account:freeze`: the accounts the
  payload names are exactly those the holder holds, each frozen, and
  they are of one circle, the circle the payload names. A freeze changes
  accounts of one circle, so the circle it names, over which the guards
  of power and enabling judge it, covers them all: a holder with
  accounts in several circles is refused, naming the circles alone, never
  the holder. That the holder left is `account-membership`'s guard. It
  runs on `account:own:freeze` too.
- `account.owns`, on `account:own:freeze` and `account:own:withdraw`:
  the holder, or the member, the payload names is the actor, whatever
  mandate grants `withdraw-membership`. That they left by their own
  withdrawal is the grafts' guards'.

`account:period:close` and `account:own:freeze` judge their power over
the record's own circle, the period's or the accounts', read by
`account.owning_month(jsonb)` and `account.owning_accounts(jsonb)`,
never over a circle their payload names (`circle_person.register_owning`,
[permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
The capital's ops are registered by the account-membership grafts.

Whose record an op concerns is registered by `circle.lets_own`, read
from its payload alone, and core's guard on the op's power judges it: a
legal mandate or a mandate scoped `holder` covers the actor's own record alone.
`account:own:freeze` concerns the holder its payload names,
`account.whose_holder(jsonb)`; the capital's ops, whose payloads name
their member only in the account-membership grafts, are registered
there. `account.owns` asks again that the actor is the holder, or the
member, of the member's own freeze and withdrawal, whatever mandate
grants their power.

A close or an open of a month the books do not hold is refused by its
handler before its payload is built, in its guards' words: `no period
<month>. Name a month the books hold.`

Each guard's conditions are account's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules));
`account.freezes` and `account.owns`, both on `account:own:freeze`,
each name their own rules, that the capital is the actor's `owns`'. The
periods still open before a month and a holder's
accounts left unfrozen are counts a rule reads, as are the periods the
books hold against the months they span. That a freeze names exactly
the accounts its holder holds, that they are of one circle and that it
is the circle the payload names read them all, and that terms are what
their rule marks reads the policy register: these are `sqlOnly`. The
guards stay hand-written SQL, the authority, and each `THEN` says its
rule's words, its reason and its fix with the values it read, a
`sqlOnly` rule's among them: the month the payload names, the period by
its month, the day after it ends and the periods still open before it,
the periods the books would hold over the months they span, the
holder's accounts left unfrozen and the circles they are in, never the
holder, the circle the payload names, the rule and the terms by their
ids, and the months the terms repay an exit over, so a refusal reads the
same in the preview and from the notary. The driver,
`server/drivers/pg/rules.ts`, lists each guard account registers, its
five with the columns their rules read and its three bodies' three each
`sqlOnly`, and `_tests/conformance.test.ts` (`cella test conformance
account`) holds each guard's `WHEN`s equal to its rules compiled and its
`THEN`s to their words, refusing and allowing as `decide` does over
generated states, by the same rule and in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

Each action this feat handles folds by `server/drivers/pg/011-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)): a month opened, and closed on
the entry's day; terms adopted by the SQL the handler runs,
`account.terms_from`, which must make the terms the entry names; and
a freeze, the accounts the entry names. The writes it publishes fold by
functions a graft's fold calls as its handler calls the write:
`account.fold_opening` opens what `opening` opened, and
`account.fold_holding` the capital account `holding` opened, its
label, which names its holder, as the commitment the entry keeps. A
subscription, a payment in, a draw, a repayment and a withdrawal fold
by account-membership-transaction's folds, a spread by
account-membership-payslip-transaction's.

Its evolve (`shared/models/evolve.ts`) makes the chart, the
periods and the terms from its domain events as its folds do: a month
opened where none is, and closed on the entry's day; terms copied once
from their rule, under the id its fold makes of it, adopted on the day
the entry names; and the accounts a freeze names, frozen. The accounts
a graft's write opens through the folds it publishes, a carry's by
`account.fold_opening` and a subscription's by `account.fold_holding`,
its replay is handed by its caller, as the graft's fold calls them: an
account the chart lacks, of its code's class, under the longest code
that begins its own, and a capital account under the parent its entry
names, of its kind, its label as the commitment the log keeps. It
refuses what the folds and triggers refuse, a capital account under a
parent the chart lacks, a period closed twice and terms copied twice,
and an event on a period or account not there, which the folds pass
over. An erasure of a holder's `books` data takes their label's
commitment, as the fold takes it. The values terms copy from their rule,
the day it applies from, its currency, share, minimum, instalments,
delay, repayments and interest, are read from core policy's register,
which no entry of this feat names and no evolve rebuilds, so it leaves
them out; and each record's body, which a body's save folds apart, and
its circle, the assembly's. It replays a log from the rows its founding
carried, each event upcast from the version its entry was written at,
as the notary stamped it (`$v`), to the latest before evolve sees it
([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to
`account.account`, `account.period` and `account.terms`, row for row,
each commitment as the fold applied it
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice account`) folds a
fixture log by its folds and replays it by evolve, and finds the same
rows; `_tests/against.test.ts` holds that the comparison names
an account the replay misses, a period and terms it holds alone and a
changed column.

`_tests/intended.test.ts` (`cella test slice account`): closing
a month dates the period a page shows closed on the day, its month as
read; a period closed already is predicted none, as evolve refuses a
second close; an opening, a body's save, an adoption and a freeze are
predicted by none, and a close by anyone is predicted still, the guard
deciding on the server. The e2e scenario `closed` presses Close the
month on a period's page and finds it closed at once, on the org's
day, and the settled period closed on that same day.

## Handlers

Each of account's own handlers loads, decides, evolves and appends, as
expense's do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), inside
the notary's transaction `write` opens. The load reads what the command
names and the write's verdict date, inside the transaction, since the
rules judge the whole: every period, the chart, every account a holder
holds, or whether a rule was copied; a close and a body's save first
load the period or record they name as their actor reads it, before
the transaction, under every row-level policy they read by, and refuse
one not there, or one the actor cannot read, in the same words, so a
refusal never tells that it exists. The command is read as the domain
event its entry will be, by the actor on the verdict date; account's own
evolve (`shared/models/evolve.ts`) makes the state it leaves,
and account's rules (`shared/models/rules.ts`) judge that state,
so a write they refuse is refused before anything is written, in the
rule's words filled with the values read, as its guard says them; the append writes what evolve left, its version what the
load read, so an append over a period or an account another write moved
since changes no row and is refused. The guards still judge the write as
the notary settles it, the authority, and the rules marked `sqlOnly` are
theirs alone. A body's save stays the body's. Each command maps its handler over the
items it is called with, and core's db runs them as one call (`call`,
[db](../../core/libs/db/index.md)), each item in a savepoint of its
own, all or nothing as its label declares.

- `openPeriod` (ordered): loads the books' periods, evolves the month opened
  and judges them by `account.opens`' rules, the months following one
  another with no gap; the append inserts the period, and opening one
  the books hold changes nothing and appends nothing. Its payload names
  the period's circle, read from it once opened; `nextPeriod`, a read,
  names the month after the latest, which the New form offers.
- `closePeriod` (ordered): loads the books' periods, evolves the month closed
  on the verdict date and judges it by `account.closes`' rules; the
  append sets its `closed` only where it is still open, else `<month>
  moved on since it was read`. A month the books do not hold, or one its
  closer cannot read, is refused as they load it, before the
  transaction, `no period <month>. Name a month the books hold.`, as
  `account.closes` says it, and one
  closed already, `<month> closed on <day>`, in the trigger's words,
  before evolve would refuse it. The payload names the period's circle,
  read from it. The update takes the period's row, which the graft's
  trigger reads `FOR SHARE`, so a concurrent post waits for the close or
  sees it.
- `adoptTerms` (ordered): loads the terms copied from the rule, if any, and
  what of the rule they copy, the day it was adopted and the months its
  repayments span, evolves the terms adopted and judges them by
  `account.adopts`' rules; a rule copied already is refused at the load,
  `<rule> are copied into terms already`. The append copies the rule's
  values into the terms by `account.terms_from`, which evolve leaves
  out, and is refused where it makes other terms than evolve's.
- `freeze` (ordered), and `freezing`, the same as a write a graft
  composes: loads the accounts the holder holds, evolves every one not
  frozen yet frozen, citing the motion, and judges them by
  `account.freezes`' rules; the append freezes each only where it is
  still unfrozen, still the holder's and still in the circle it was
  loaded in, else `the holder's accounts moved on since they were
  read`. Its payload names the accounts and their one circle, read from
  them (the first where they span several, which `account.freezes`
  refuses). A holder who holds no account is refused before, `the holder
  holds no account to freeze`; one whose accounts are all frozen, by
  `account.freezes`. `freezeOwn` (ordered) is the same freeze as the
  holder's own, `account:own:freeze`, citing no motion.
- `holding`: the spec that opens, inside a write, a capital account for
  its holder under `1013`, the next code there, two digits or more, with
  the label the write gives it: it loads the chart, evolves the account
  held, its label a commitment the notary makes as it settles, and
  appends it only where the chart still lacks its code, else `the chart
  moved on since it was read`; `account-membership-transaction`'s
  subscription opens one so.
- `opening`: the spec that opens, inside a write, the accounts the chart
  lacks, each of its code's kind and under the longest code that begins
  its own: it loads the chart once, evolves each account opened and
  appends those evolve added, each only where the chart still lacks it,
  else `the chart moved on since it was read`; `account-transaction`
  carries an entry over with it.

The handlers reach the database only through one port, `Books`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the write's transaction: to load the periods, the chart or a
holder's accounts, and the terms a rule makes, each with who writes and
the verdict date; to append a period, the accounts opened, the accounts
frozen and the terms copied; and to lock and save the body of an
account, a period or terms. Opened on the reader's connection, its
`circle` reads a period, an account or terms as they read it, a close's
and a body's save's load. Its pg driver, `server/drivers/pg/books.ts`,
holds their SQL; the api binds each handler to it
(`server/api/writes.ts`), so the shell, the grafts that compose
`freezing`, `opening` and `holding` inside their own writes, and every
write a test calls take no port.

## Tests

`_tests/terms.test.ts` (`cella test slice account`): the
capital's clauses are copied from a rule marking all five, govern from
the day it applies until later terms do, fall due a year apart after the
delay, and repay within five years; a rule marking `account_interest`
copies its rate and one marking none copies none, `interest_for(day)`
reading the governing terms' rate, none where they set none; adopted terms never change. `_tests/report.test.ts`: each
account is placed by the longest prefix of its code on each sheet, every
code of classes 1 to 7 has a place on the balance sheet, a total names
only rubrics of its own sheet and a line its side, and the spans are each
month, quarter and year of the books against the one before.
`_tests/periods.test.ts`: the first month opens alone and each
next one after the latest, twice changing nothing; a month leaving a gap
is refused; an append closing a period another write closed since its
load changes no row. `_tests/numbers.test.ts`: a holder's account is the
next under its parent, two digits or more, so the 100th holder's follows
the 99th's. `_tests/freeze.test.ts`, the freeze judged by
`account.freezes` alone: a holder with accounts in two circles is
refused, naming them, nothing frozen; once all are in one, it settles
naming that circle; a payload naming another is refused; a holder who
holds no account is refused before, and one whose accounts are frozen
already, by the guard; an append over an account another write froze,
handed to another holder or moved to another circle since its load is
refused, nothing frozen, as the freeze's write and as the `freezing` a
graft composes; a call freezing two holders, one who holds no account, is
refused whole, each by its place, and freezes neither; and the member's
own freeze concerns the holder its payload names (`circle.whose`), and
`account.owns` stays one of its guards.
`_tests/tmo.test.ts`: each half of each year of France's TMO carries
its rate and its notice, the years follow one another, and the build
holds them as the file writes them; the ceiling at an assembly in 2026
is 5.3633333333333333 %, at one in 2025 none, naming 2022, at one in
2027 none, naming 2026, and with no TMO held, neither; with California's
data merged over the country's it is 15 % at every assembly, and with
the country's alone, nothing. The e2e scenario
`returns` opens 2027's first month.

## Reads

Its queries by id, `account(db, codes)`, `period(db, months)`,
`term(db, ids)` and `report(db, ids)`, take the ids they read and return
their rows in that order, one the reader cannot read or that is not
there left out; `accounts`, `periods`, `terms` and `reports` return
every one.

A capital account, one with a holder, reads for its holder and for whoever holds `repay-capital`, `record-entry`, `carry-books`, `close-period` or `distribute-surplus`, the powers that read capital (`server/drivers/pg/009-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)); every other account, for anyone. The capital grafts' own tables, what is called, paid, drawn and owed, read by the same powers, as `account`. A write's transaction reads every account.

Each form declares its fields beside its reader, in
`server/api/index.ts`, a body's save in its `server/api/body-*.ts`, and
a command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): opening a period
its `month`, `YYYY-MM`, required; closing one none, its record the
period; and a body's save, an account's, a period's or the terms', core
body's `saved`, its `snapshot`, `base` and each `contributor`. So `cella
account open --help` lists them, and a flag or a field none declares is
refused before anything is signed.

## Shell

The `accounts` collection, the chart by code; `periods`, the latest month
first, its New form opening the month after the latest, and a period's
page closing it, its Close the month showing its result at once: the
period closed on the day the page read it, its State closed and its
Closed on that day, predicted by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)), until the write's
answer reads the period again; refused, the period returns as read.
A close predicts only what evolve decides from its event, the period's
closed day: the entries and balances its panels sum, which no evolve
of this feat holds, are the server's, read again once it stands. The New form's Open {month} makes a period, no record a page
shows, so it shows once it settles; `terms`, the statutes' capital
clauses, the latest first, governing, to apply or replaced, titled
Capital, a terms' page its header's crumb its id. The financial
statements are the `report` feat's, drawn in the rubrics and over the
spans this feat publishes.
Printed, a page drops the shell and reads as a document. Balances, the trial
balance, each account's ledger and each period's entries are
`account-transaction`'s, an account's balance and a period's entries
summed as the panels their overviews open on, and in full in the Ledger
and Entries tabs this feat gives an account's and a period's page; each
of its pages is laid out as `panels` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)), its
Notes, its body, after its panels, a terms' page opening on its clauses
said as the statutes say them; the
motion that adopted a terms' rule, `account-motion`'s.

## Code

Account is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the account, the period, the capital terms and the statements' spans, its actions, its three bodies' saves, its rules, and the chart's roles with each jurisdiction's codes for them, France's TMO and California's ceiling, `jurisdictions/`, and its domain events and their evolve; `./models` |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `openPeriod`, `closePeriod`, `adoptTerms`, `freeze` and `freezeOwn`, each a call of items, `freezing`, `opening` and `holding`, and the three bodies' saves, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Books` port over `account.*`, its reads of the chart, the periods, the terms and the statements' spans, its bodies' reads, its rules compiled to its guards' SQL, and its folded chart, periods and terms compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its bodies' mounts, its published queries and its analytical contract; `./api` |
| `client/components/` | components | `Open`, `Close` and `Clauses`: opening a period, closing one, and the capital terms' clauses |
| `client/api/` | bindings | the handles of its `accounts`, `periods` and `terms` collections, in `collections.ts`, by which other slices extend or list them and its views mount them, and their pages' tabs, `accountsTabs` and `periodsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `accounts`, `periods` and `terms` collections and the page of each, which the shell mounts by spec; `./app` |

## Lanterne

- The chart is a part of the PCG: `512` the bank at Crédit Coopératif,
  its one cash account, `401` suppliers, `411` clients, `421` and `431`
  what pay owes, `455` members' current accounts, `706` services, `44571`
  VAT collected, a capital account per member under `1013`, `1012` and
  `4562` for capital called and not paid, and `4567` for what departed
  associates are owed: Paul's 1 500 €, frozen in `101311` since he left.
- July, August and September 2026 are closed; October to December are
  open. Julien closes each month in the first week of the next.
- The statutes' capital terms, the founding assembly's rule
  `m-2021-001/43`, copied into `m-2021-001-43`: a share is worth 50 €; an associate subscribes at least 20 and pays them in at most
  10 monthly instalments; one who leaves is repaid a year after the exit,
  in three yearly repayments. It marks no rate of interest, and an
  adopted wording is not rewritten, so the 3,5 % the capital earns is
  read from the work share's terms (`returns`) until the members adopt
  a capital rule that marks one.
- Each member may draw up to 500 € on their account.

## Queries

The chart's, the books' and the capital terms' published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/017-queries.sql`, read as their reader reads them, under their row-level policies: `account.adopted_terms`, each capital terms adopted, the policy it copies and the day it applies from; `account.accounts`, each account, held or not, its kind, parent and holder and whether it is frozen; `account.months`, each month of the books and the day it closed; `account.sheets`, each rubric of each statement's sheet, a registry every reader reads alike; and `account.adopted`, each of the statutes' capital terms adopted, the day they apply from, the value of a share, the terms of subscribing and repaying it and the policy they copy. A graft joining the account feat reads it only through them, never its tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)); account-motion's guards read `account.adopted_terms` as `cella_guards`, who reads the whole. An entry check, account-transaction's period check, reads a month `FOR SHARE` through `account.months`, so the app role holds `UPDATE` on its `closed`, which Postgres asks of a locking read through a view and which lets it write nothing it cannot already. Its guard query, `account.whole_chart`, reads every account, its kind and whether it holds cash, as its owner, for a guard that judges an entry's accounts past what any actor reads, and only `cella_guards` reads it. The queries are declared among its calls, in `server/api/queries.ts`, and the web shell serves each as any query. No graft reads its tables: a graft's analytical contract reads its contract (below).

The grafts joining account call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `account.capital_for`, the terms whose capital clauses govern a day, `account.interest_for`, the rate of interest the capital's terms pay on a day, `account.repayments`, the day each of a capital's repayments falls due, `account.rubric_of`, the rubric of a sheet an account is presented in and `account.subscribe_flaw`, why the capital's terms refuse a subscription of shares on a day. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes the chart, its periods, the statements' rubrics and the capital terms to the analytics shell, as `account.chart`, `account.periods`, `account.rubrics` and `account.capital_terms`. A capital account is a member's, so the chart shows only the accounts no one holds; what the held ones sum to is account-transaction's. For the statements it publishes three more: `account.spans`, each span of the books with its days and the span before it; `account.placements`, the line each account no one holds is presented in on each sheet, by the longest prefix of its code as `rubric_of` places it; and `account.totals`, each total of a sheet expanded down to its lines, each line with the sign it is added with. `account.chart`, `account.periods`, `account.capital_terms` and `account.placements` are scoped by `circle`, the circle that owns each row; `account.rubrics`, by `id`, and `account.totals`, by `sheet`, `total` and `line`, are shared, as the legal form's, and `account.spans` is shared by `kind` and `since`, each span summed over the periods it holds. For the grafts that sum the journal by account it publishes `account.held`, the accounts members hold under each parent, each parent's codes as a list, shared by `parent`: a held account shows there by its code alone, with no label and no holder, and account-transaction, account-membership-transaction and account-membership-returns-transaction sum each into its parent's code through it, never through the chart's table ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)). Each of its views is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
