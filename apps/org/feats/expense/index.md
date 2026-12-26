+++
title = "Expense"
updated = 2027-01-02
+++

What the org's workers spend for it from their own pocket, to be paid back:
claimed, submitted, approved or refused by someone with the power to,
within their mandate's limit and their budget for the month, and
reimbursed from the bank.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| expense | `id`, `member`, `day`, `label`, `category`, `currency`, `net`, `vat?`, `levies?`, `receipt?`, `status`, `submitted?`, `decided?`, `decider?`, `reimbursed?` | `id` is `ex-0001` and up, its number four digits or more, so `ex-10000` follows `ex-9999`, in every list too, which orders ids by their number, never as text; `currency` the expense's, the org's base unless it says otherwise, and its amounts in that currency's minor units, which its capture's entry carries; `category` is the expense account it is charged to, one of its jurisdiction's [categories](#categories); `receipt` a reference the member typed, beside the receipts kept as files |

An expense names its claimant, `member`, and its decider by address, as
text; their names are the `expense-membership` graft's. Its label and
receipt are the claimant's own words and stay out of the log. Its total is
`expense.total`, the amount before VAT, the VAT and each levy stacked on
it.

## Stacked taxes

An expense's tax is held levy by levy, as an invoice's and a bill's are
([VAT](../../core/libs/vat/index.md#levies)): its VAT, `vat`, the GST or
HST in Canada, and each levy its jurisdiction stacks on it, `levies`,
each the levy's key and its tax in the expense's minor units, as its
receipt prints it, rounded on its own (`[{ levy: 'qst', cents: 9975
}]`). A capture names them in a member of its own, `levies`, and
`capture` refuses, before a number is spent, a levy its jurisdiction,
the one its database's record names, does not stack, its VAT's key
among them, a tax not in whole minor units, and a levy named twice,
saying what would fix it (the VAT library's `unlevied`). Its form reads
one amount for each levy the build's jurisdiction stacks, by its key,
`qst` in Quebec, one left empty left out, and its Claim panel shows
each apart. Each levy takes its place in the books apart:
expense-transaction posts a recoverable one to its own credit account,
in Quebec the QST to `1260`, input tax refunds, and charges one no
credit recovers, British Columbia's, Saskatchewan's and Manitoba's
retail sales tax, to the expense's category, its cost
([taxes](../transaction/index.md#taxes)). An expense where no levy is
stacked holds no `levies` member in its capture's payload, so a French,
Spanish or US expense's entry is what it was.

## Categories

The categories an expense may be charged to are its jurisdiction data
([jurisdictions in the
feats](../../../../_corpus/doc/architecture/locales.md#jurisdictions-in-the-feats)),
each an expense account of the jurisdiction's chart, by its code, with
its label: its models declare their shape, `shared/models/jurisdiction.ts`,
and each country fills it, `shared/models/jurisdictions/<code>.ts`.
France's are accounts of class 6 of the plan comptable général, `6251`
Travel, `6256` Missions, `6257` Receptions, `606` Supplies and `626`
Post, telecoms and software; Spain's accounts of group 6 of the Plan
General de Contabilidad, `629` Travel and other services, `627`
Receptions, `602` Supplies and `628` Utilities and telecoms. Canada's
and the United States', where no law sets a chart, are a small
business's customary four-digit codes, in the 6000s with the `6000`
wages and `6100` employer's contributions `transaction`'s data posts to:
`6200` Travel, `6210` Meals and entertainment, `6300` Office supplies,
`6400` Telephone, internet and postage, and `6410` Software and
subscriptions. No province or state changes them. The UK's are accounts
of the overheads, `6`, of the nominal ledger `transaction`'s data keeps
for it, with the same codes, `6210` Subsistence and entertainment in
place of meals. Expense keeps
jurisdiction data, so a build installing it for a country it holds no
file for is refused.

Its TypeScript reads them from its SQL, its row of
`cella.jurisdiction_data`, never from the file: a new claim's form
offers only them (`Offered`'s `categories`), and a draft's form, its
page reading `Offered` with the expense, with its levies, the listing badges each
expense's category by its label and its page names it so beside its
code, and `capture` and `update` refuse a category outside them, a
capture before a number is spent, naming them: `the jurisdiction charges no expense to 6251. Name
one of its categories: 6200 Travel, 6210 Meals and entertainment, …`.
The table holds any code of an expense account (`^6[0-9]+$`), so an
expense keeps its code under a build whose data no longer labels it,
shown by its code alone.

## Lifecycle

draft → submitted → approved → reimbursed, or submitted → refused. Any
other move is refused, whatever writes it, and a submitted expense's
figures never change. A draft is edited in place: an update that leaves
it a draft is no move, and is let stand. Its claimant edits it by
`expense:expense:update`, which sets its day, label, category, figures
and receipt whole, the state the claim is to hold, never a change from
the one before, so sending it twice is the same as once; its circle,
its claimant and its currency stay the claim's.

Its statuses are its lifecycle in its models (`shared/models/status.ts`),
a `lifecycle` ([lifecycles](../../../../_corpus/doc/architecture/record-changes.md#lifecycles))
whose moves are submit, approve, refuse and reimburse, each stamping its
day, and whose draft is `editable`, edited in place. Its evolve moves an
expense by the lifecycle's step, and `expense.moves` refuses outside
the lifecycle's pairs, `lifecycleSql`'s, a draft to a draft among them.
`cella check feats` holds it equal to `expense.expense`'s CHECK and
the UI kit draws as the `status` kind
([statuses](../../core/libs/ui/index.md#statuses)): draft unstarted,
submitted and approved started, reimbursed completed, refused cancelled
and negative; the board's columns follow that order. Its board's
shifts each name the one `from` status `expense.moves` leaves for that
write, so a card drags only into a column its own move allows; every
other column takes no drop.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/expense/capture` | confluent, `claim-expense` | each item alone | a claim is a fact, the claimant's own, by a mandate the org grants |
| `POST /api/expense/update` | confluent, `claim-expense` | each item alone | the claimant's own draft, set whole: the last edit wins, and one made once the draft is submitted is refused |
| `POST /api/expense/submit` | confluent, `claim-expense` | each item alone | the claimant's own, once, by a mandate the org grants |
| `POST /api/expense/approve` | bounded on the approver's budget | all or nothing | spends a budget granted in advance by the approver's mandate |
| `POST /api/expense/refuse` | ordered | the caller's choice | decides the expense against an approval: only one stands |
| `POST /api/expense/reimburse` | ordered | all or nothing | money leaves the bank, once |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry
that logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a capture, an edit or a submission of
several expenses applies each one its rules let stand, an approval or a
reimbursement of several applies all or none, and a refusal is all or
nothing unless its caller asks each item alone; a body's save is all
or nothing, one body at a time. A call of several is one entry, signed
once; a call of one is the entry it always was.

Each action declares its form's fields beside its reader, in
`server/api/forms.ts` and `server/api/body.ts`, and a command's flags,
and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a capture's `day`
(a date), `label` (a text), `category` (a text, the code of one of
its jurisdiction's [categories](#categories), which `capture` refuses
otherwise, so neither the form nor its description lists them),
`net` (money in the base currency), each required, and `vat` (money in
the base currency), one amount in the base currency for each levy the
build's jurisdiction stacks, by its key (`qst` in Quebec), and `receipt`
(a text); an edit's the same
fields, its record the expense, each sent as the draft is to hold it;
a body's save's `snapshot`, required, `base` and `contributor`, a list;
and a submit and a refusal read none, their record the expense. So
`cella expense capture --help` and `cella expense update --help` list
them, and a flag or a field none
declares is refused before anything is signed.

Approving charges the expense to the books, and reimbursing pays it, so
the writes that serve them are the `expense-transaction` graft's, over
this feat's `approving` and `reimbursing` specs.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `expense:expense:approve`, `expense:expense:capture` and `expense:expense:reimburse`.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| capture, update, submit | `claim-expense`, a mandate the org grants, scoped to its holder: the claimant's own, by its guards, as these ops register no person but register the expense as their actor's own (`circle.lets_actor_own`, `010-own.sql`, `tools/whose.mjs`), so core's guard takes it as the actor's | the members of Web, Brand, Marketing and Operations, each by their hire, member or not |
| approve | `approve-expense`, within the mandate's limit for the expense's total, and its budget for the month | each lead, 1 000 € a month; Camille, as manager, up to 2 000 € an expense |
| refuse | `approve-expense` | as approve |
| reimburse | `reimburse-expense`, within the mandate's limit | Julien, as finance, up to 3 000 € |

`002-powers.sql` registers them in `cella.power`; the membership
feat checks the power and the limit, a mandate's for a claim
([legal mandates](../../core/feats/circle/index.md#legal-mandates)), and the `expense-membership`
graft the budget.

## Invariants

- an expense moves only along its lifecycle, and is decided and
  reimbursed once;
- its figures never change once submitted;
- it is decided by someone other than its member, for its whole amount
  in its own currency;
- it is the actor's own when claimed, edited and submitted;
- it is edited only while it is a draft.

What it does not own: whose it is (`expense-membership`), what it charges and
pays in the books (`expense-transaction`), the project it is billed on to
(`expense-project`), its receipts, kept as files (`expense-file`), and the
approver's budget, which needs their seats and mandates
(`expense-membership`).

## Schema

`expense` (`server/drivers/pg/`): `expense.expense`, numbered from
`expense.number`; `expense.moves`, the lifecycle trigger, raising SQLSTATE
`09000`; `expense.total(expense)`. The app role may select, insert and
update; the guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`expense.expense.circle` is the circle the expense was spent for, which
its capture names.

`expense:expense:update`, `expense:expense:submit`,
`expense:expense:approve`, `expense:expense:refuse` and
`expense:expense:reimburse` judge their
power over the expense's own circle, read by `expense.owning(jsonb)`,
the one the body's save registers, never over a circle their payload
names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Personal data

What the member wrote of an expense and the text of its receipt are
personal data of class `expense-receipt`, registered by the member
(`003-personal.sql`): supporting vouchers, which the law keeps ten
years (Code de commerce, art. L123-22). A capture's payload commits to
them, and an edit's to them as it sets them; erasing a member who has left restricts them until `cella vault
sweep` redacts them, the one change a submitted expense takes
(`cella.redacting()` in `expense.moves`). Its figures are the books'.

## Body

An expense keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `expense:body:save` (`server/drivers/pg/006-body.sql`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`expense.legible`), and `based` refuses one that did not merge the body it replaces.

`expense.moves` leaves the body free: it fires on an update that sets any column but the body (`BEFORE UPDATE OF`), not by the values it changes, so a save of the body alone passes once the record is fixed and when repeated, one that sets another column beside it is refused as that column alone is, and a step taken again, which sets the status it holds, is refused as already taken. `_tests/body.test.ts` holds that every column but the body fires it.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, and is refused with another column beside it.

## Guards

- `expense.captures`, on `expense:expense:capture`: the expense is the
  actor's own, spent on a day that has come.
- `expense.updates`, on `expense:expense:update`: the actor's own, a
  draft, spent on a day that has come, in the currency and for the
  total the payload names.
- `expense.submits`, on `expense:expense:submit`: the actor's own,
  submitted by this write.
- `expense.decides`, on `expense:expense:approve` and `:refuse`: decided by
  this write on the verdict date, by someone other than its member, for
  the total the payload names, which the mandate's limit caps.
- `expense.reimburses`, on `expense:expense:reimburse`: reimbursed by this
  write, for its total.

An edit, a submission, a decision or a reimbursement of an expense not
there is
refused by its handler before its payload is built, in its guards'
words: `no expense <id>. Name an expense the org holds.`

Each guard's conditions are expense's rules, declared once as data in
`shared/models/rules.ts` ([the builder,
built](../../../../_corpus/doc/architecture/record-changes.md#the-builder-built)): the
expense exists; its member is the actor, for a claim, an edit and
a submission; it was spent on a day that has come, for a claim and an
edit; an edit leaves it a draft, so a submitted claim is never edited;
the write submitted, decided or reimbursed it on the verdict date, a
decision by its actor; no member decides their own; and the payload
names the expense's currency, the org's base where it names none, and
its whole amount, compared only in like currencies, for an edit as for
a decision and a reimbursement. Its dates are
days, the builder's `Day`, and the driver names `day` and the verdict
date as dates, the columns a rule orders. The guards
stay hand-written SQL, the authority, and each says its rule's words,
its reason and its fix with the values it read, the expense by its id,
a day, a currency and an amount in minor units, so a refusal reads the
same in the preview and from the notary; the pg driver, `server/drivers/pg/rules.ts`, lists each guard expense
registers (`guards`), its five with the columns their rules read, and
its body's three `sqlOnly`, and the conformance test holds each guard's
`WHEN`s equal to its rules compiled and its `THEN`s to their words
([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules),
[conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

Each action folds by `server/drivers/pg/005-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)): a claim under
the id and in the circle its entry names, its figures before VAT, its
VAT and each levy stacked on it as the entry keeps them, which must make the total it names,
and its label and receipt as their commitments; an edit the same over the
draft its entry names, in the currency it names, which its guard
holds to the draft's, its circle and claimant kept; a
submission, a
refusal, an approval and a reimbursement on their entries' days, a
decision by the entry's actor. expense-transaction folds the entries an
approval and a reimbursement post, expense-file a receipt a claim
carries, expense-project the project an expense is filed under.

Its state is evolved from its domain events too, in TypeScript
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)):
`shared/models/expense.ts` reads each of these entries as an event
(`event`), `evolve` applies one to the expense before it, and `replay`
evolves a log from the rows its founding carried, each event upcast
from the version its entry was written at, as the notary stamped it
(`$v`), to the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)):
a claim and an edit are at v2, which may name the levies stacked on its
VAT, and one at v1, which named none, reads at v2 unchanged. It leaves its body out, each expense in the currency its claim names, the org's base, which
its caller hands it, where it names none, or its carried row names: a
founding of an earlier shape, an amount not in minor units or a row with
no currency, is refused, as `cella.fold_carried` refuses it, since until
launch a log is rebuilt with `cella db reset`, never upgraded. An
edit keeps the commitments it replaced (`replaced`), as the log keeps
each entry's, until an erasure takes them with the rest.
The pg driver's `server/drivers/pg/replay.ts` reads a log's settled
entries (`logged`) and names each way `expense.expense` and the
commitments a fold applied differ from an evolved state (`against`),
those an edit replaced among them, which `cella test e2e` checks after it folds each scenario.
The same evolve makes the live write (see [Handlers](#handlers)), and
predicts in the browser what a form's write leaves (see
[Shell](#shell)). The folds stay the replay's engine: `cella fold` runs
them, and no production replay runs evolve yet, until a later change
lets `cella fold` call a slice's evolve. Replay equality holds the two
equal over every scenario's log, so each entry a live write made by
evolve folds back to the expense it wrote.

## Reads

An expense reads by core's row-level policy, by its owning circle
([reading](../../core/feats/circle/index.md#reading)): whoever holds `read`
over its circle, and whoever holds `approve-expense` or
`reimburse-expense` over it (`server/drivers/pg/004-reads.sql`), since what a mandate
acts on its holder reads. At Lanterne Inès, in Web and no member, reads
Web's and the assembly's expenses and not Marketing's; every member,
by open books, and the manager and finance, whose mandates cover the
whole org, read every one.

## Handlers

`capture`, `update`, `submit`, `approve`, `refuse` and `reimburse`,
each
taking a list, and the specs `capturing`, `approving` and
`reimbursing`, one item's write each, which the grafts wrap with their
receipt and postings. A command maps each item to its spec and runs
them as one call (core db's `call`), the atomic its label declares,
`refuse` the caller's too: item by item, each in its own savepoint.
Each item loads before the call's transaction, so no item's load sees
what another wrote, and a second move of one expense in a call is
refused as an append over an expense moved since its load.

Each item writes by load, decide, evolve and append
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), its
load as its reader and the rest inside the notary's transaction
`write` opens:

- **Load** reads the expense the command names as evolve holds it, as
  the actor reads it, before the write's transaction, under every
  row-level policy they read by ([reads](#reads)); an edit, a
  submission, a decision, a reimbursement or a body's save of an
  expense not there,
  or of one the actor cannot read, is refused here in the same words,
  `no expense <id>. Name an expense the org holds.`, so a refusal
  never tells that an expense exists. Inside the transaction a move reads the write's verdict date. A
  claim loads none: inside the transaction it reserves its number from
  `expense.number` and names its circle, the root's where it names
  none, and its currency, the one the claim names, the org's base
  where it names none.
- **Decide** reads the command as the event its entry will be (`event`),
  on the verdict date, a decision by the actor, evolves the expense by
  it, and judges what evolve leaves by expense's rules (`decide`), so a
  write its rules refuse is refused before anything is written, in the
  rule's words, its reason and its fix kept apart for the call's
  result. A move the lifecycle does not make from the status
  loaded is refused by evolve's step, in `expense.moves`'s words: `<id>
  is <status>, and cannot become <status>`, or `<id> is <status>
  already`.
- **Evolve** gives the next expense, a claim's from none, an edit's the
  draft with the fields it sets.
- **Append** writes it: a claim inserted, its label and receipt the
  member's own words, which the payload commits to; an edit updated
  only where the expense is still a draft, its words the member's own
  again, so one over a draft submitted since changes no row and is
  refused, `<id> moved on since it was read`; a move updated only
  where the expense is still in the status it was loaded in, its
  version, so an append over an expense another write moved since
  changes no row and is refused, `<id> moved on since it was read`. It
  returns what the entry carries, as `capture` and `move` returned it.

The guards and `expense.moves` still judge each write as the notary
settles it, the authority.

They reach the database only through the `Expenses` port
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for `load` and on the write's
transaction for the rest: `claim` reserves a claim's number,
circle and currency, `load` reads an expense as the reader reads it,
`by` who writes and the verdict date,
`append` writes the next state, `edit` a draft's fields and words, and
`lock` and `save` its body. Its pg
driver, `server/drivers/pg/expenses.ts`, holds their SQL; the api binds
each handler to it, so `capturing`, `approving` and `reimbursing`, as
the grafts call them, take no port. The collection's actions are
`plural` (`@cella/org-db`): a form's post calls its command with one
item and answers its write's outcome, and a post of `items`, over REST
or by `send`, calls it once with them all, answering 200 where any
applied and 422 where none did, a call the notary or a required
reaction refused whole among them, each refused item by its place with
its reason and fix ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)); a refusal
of several is all or nothing unless the post asks `atomic: false`,
and an atomic call one item's refusal rolled back answers 422 with
every item refused by its place, that one with its own reason and fix
and each other with the call's.

Its query by id, `expense(db, ids)`, takes the ids it reads and
returns their expenses, one the reader cannot read or that is not
there left out; `expenses(db)` returns every one.

## Code

Expense is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the expense, its domain events and their evolve, its body, its actions, its lifecycle and its rules, and its jurisdiction data's shape and each country's categories, `jurisdictions/<code>.ts`; `./models` |
| `server/ports/` | interfaces | `Expenses`, what its handlers need of storage |
| `server/handlers/` | handlers | `capture`, `update`, `submit`, `refuse`, the specs and the body's save, each handed the port, each move, edit and claim a load, decide, evolve and append |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Expenses` port over `expense.*`, its reads of `expense.*` and its body's, its rules compiled to its guards' SQL, and its log read and compared for replay equality |
| `server/api/` | api | its slice, forms, published queries and analytical contract; `./api` |
| `client/components/` | components | `Capture`, `Claim`, `Draft` and `Status` |
| `client/api/` | bindings | the handle of its `expenses` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `expensesTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `expenses` collection, its page and its card, which the shell mounts by spec; `./app` |

Its migrations kept their names and order as they moved from `core/sql/`,
and so their ids, `org:expense/001-expense.sql` and on.

## Tests

`_tests/expense.test.ts` (`cella test slice expense`): an expense
is numbered and totalled, moves only along its lifecycle, is edited in
place while a draft, by its claimant alone, its fields as the edit sets
them, and keeps its figures once submitted, and the guards refuse a write that did not do what
it says; each handler writes the expense evolve leaves, which its entry
folds back to, row for row, refuses a move its lifecycle does not make
and a write its rules refuse before it writes anything, and refuses an
append over an expense another write moved since it was loaded, and a
command on an expense its actor cannot read, its body's save among
them, as one on an expense not there, in the same words, logging
nothing; a claim charged to a category outside its jurisdiction's is
refused before the append, naming them, and the form and the listing
read the build's categories from its data; a call of several is one entry, signed once, applying each item its
rules let stand where it is not atomic and none where it is, its
refusals by place with their reasons and fixes, and a call where
nothing applied is no entry.
`_tests/folds.test.ts`: a claim folds under its id, its
label and receipt as their commitments, refusing figures that do not
make its total, an edit over its draft the same way, and moves along its lifecycle on its entries' days.
`_tests/evolve.test.ts`: a fixture log folded by the SQL folds
and replayed by evolve gives the same expenses and commitments, row for
row, the founding's carried rows among them, before and after an
erasure takes a member's labels and receipts; evolve moves an expense
by its lifecycle's step, refusing a move from a status not its as
`expense.moves` refuses it, and refuses a claim whose figures do not
make its total and an event on an expense not there, and a difference
is named.
`_tests/conformance.test.ts` (`cella test conformance
expense`), core db's suite: every guard expense registers is one its pg
driver lists, its five from rules and its body's three `sqlOnly`; each
guard's `WHEN`s are its rules compiled, token for token and in order;
and over generated states the compiled SQL, run by Postgres, refuses
and allows as `decide` does, by the same rule; and its lifecycle's
CHECK and trigger are written as `lifecycleSql` writes them, and
`expense.expense` as installed judges every pair of statuses as the
lifecycle does, a draft staying a draft let stand, and is named apart
with its trigger dropped, a refusal added, of a draft's edit or of a
move, or its CHECK dropped.

## Shell

The `expenses` collection in Payments, a board by status on which dragging
a card into the next column is that column's write (submit, approve,
refuse, reimburse), each taking a card only from the one status it
leaves, as `expense.moves` allows, and each its card's menu offers by
its verb from that status ([the UI core](../../core/libs/ui/index.md)); a new claim as the
acting member, its category one of those its jurisdiction offers, read
with the form's `about`, which `expense-file` replaces with one carrying
its receipt; and an expense's page, its header's crumb its id, with its next
write, laid out as `panels` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)): it
opens on its Claim, its amounts with what is claimed ruled off and how
far the claim has come; then, while it is a draft and to its claimant
alone, its Draft, a form of the claim's fields as the New form asks
them, What for, Spent on, Category, the amount before VAT, the
deductible VAT and Receipt, each filled with what the draft holds,
its key action, Change draft, in its footer, posting `update` with
every field as the draft is to hold it, a refusal's reason behind a
mark after its fields; then the
panels its extenders add and its Notes, its body; after its first, its Receipts and Postings tabs, which this
feat chooses and `expense-file` and `expense-transaction` fill.

Its page's Submit and its Draft's Change draft show their result at once
([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)): the
page's `intends` reads the entry the write's command would log as
`event` reads it, by the acting member on the org's day the page read, and
applies it to the expense shown with `evolve` (`intended` in
`shared/models/expense.ts`), so its status, its date and its next writes
move as the write leaves, and an edit's title, amounts, category, day
and receipt as its form sends them, its amounts read as its command
reads them; a move its lifecycle does not make from the status shown,
and an edit whose amount its command would refuse, it predicts none
of. A submitted claim draws no Draft. Approve, Refuse and Reimburse are
verdicts, marked `verdict` on their labels and their forms: their guards
read a mandate's limit and a month's budget the browser cannot see, so
the page predicts none of them, and each button is pending, the expense
drawn as read, until the notary answers, never a predicted Approved it
may refuse. Before the page draws them, the server judges each by its
own guards for the expense, made as a dry run the notary judges and
rolled back (`verdicts` in its slice, from its labels): an Approve
beyond the approver's budget for the month, expense-membership's, or
beyond their mandate's limit, is drawn unavailable with the guard's
reason and fix, as one they hold no power for is; the notary still
judges it as it is made. `_tests/conformance.test.ts` holds the two
alike over generated states, each status, the claimant, an approver of
each limit and expense enabled or not: approve, refuse and reimburse
made as the judged dry run, then signed and submitted, applied by both
or refused by both in the same reason and fix. The settled expense replaces the one shown as the page reads
it again; a refusal returns the expense read last, its reason behind a
mark by the form's button. The guards still decide, in SQL; the browser
predicts only what a write would leave.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its status's tone is `shared/models/status.ts`'s lifecycle, read by the kit's
own `kind: 'status'` column and property, never a literal of its own.

## Lanterne

Seven October expenses, every circle's own: Sofia's print proofs, 180 €,
Chloé's workshop coffee and Léa's font licence, submitted; Thomas's
train to Clairval, a draft; Yusuf's train to the federation's regional
day, coordination's, approved by Camille and reimbursed; Julien's label
printer, Operations', approved and owed him; and Chloé's taxi, refused
by Malik. Each approval and the reimbursement posted its entry.

## Queries

Its published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)) read as their reader reads them, under its row-level policies: `expense.booked`, `server/drivers/pg/007-queries.sql`, each expense as the books post it, its category, net and VAT, its total in cents, `expense.total`, and the days it was decided and reimbursed; `expense.levied`, beside it, each expense's tax by levy in cents, its VAT, `vat`, and each levy stacked on it; and `expense.claims`, `server/drivers/pg/008-claims.sql`, each expense as a claim, whose it is, its day, label and currency, its total in minor units, where it stands, who decided it and on what day, and the day it was submitted. A graft joining the expense feat reads it only through them, never its table ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): expense-file, expense-membership, expense-project and expense-transaction do, expense-project's sums of a project's spend through its contract, their guards as `cella_guards`, who reads the whole, so expense publishes no guard query. They are declared among its calls, in `server/api/queries.ts`, a claim's claimant and decider personal, and the web shell serves each as any query.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `expense.expenses` to the analytics shell: each expense, whose it is, its category, figures and lifecycle. Its label and receipt are personal and are not shared. It is scoped by `circle`, the circle that owns the expense, and by `member`, whose claim it is. It is what the grafts that know what an expense was for sum: expense-project sums its amounts by project into `expense_project.spent` and `expense_project.totals`, each person's part of them its `member`, under the floor each graft's contributions declare; expense counts no total of its own, so it declares no floor ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)). Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside it, `expense.readable`, in `server/api/readable.ts`: each expense its reader reads, its id, its circle, whose it is and its status, reading as its reader, by which a command that names an expense loads it as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
