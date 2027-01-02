+++
title = "account-membership-payslip-transaction"
updated = 2027-01-01
+++

An associate's subscription paid in monthly instalments withheld from
their pay. It joins four feats because the instalment is the member's
debt on their capital account (account, member), withheld from their
payslip (payslip) and posted in the pay run's payment (transaction); no
graft of three sees all of it. It builds on `account-membership-transaction`,
whose subscriptions, payments in and `paying` lines it reads and adds to,
and on `payslip-transaction`, whose payment it adds lines to. Declared by
`account`.

## Schema

`account_membership_payslip_transaction` (`server/drivers/pg/`):

- `plan`: an associate's instalments, how many, the `currency`, their
  subscription's, which the spread's payload carries, the minor units of
  each, the day they chose them and how many their pay had withheld before it;
  their own register, which spreading again replaces.
- `withheld`: what a month's pay withheld from each associate, in their
  plan's `currency` (`currency_of(member)`, the org's base where they
  have none), and the entry, the run's payment, that posted it.
- `due(month)`: what a month's run withholds from each associate on a plan
  with a payslip in it, while the plan has instalments left: an
  instalment, and on the plan's last all they still owe, never more than
  they still owe nor than their net pay. A month withholding anything
  counts as one instalment, whatever its amount, so a net pay below the
  instalment never stretches a plan past its count; once its last is
  withheld the plan withholds nothing more, and what is left is owed as
  any called capital is, paid in through the bank (`account:capital:pay`).
- `withholds(month)`, the lines a run's payment also carries, and
  `keeps(month, entry)`, which this graft's migration registers by
  `payslip-transaction`'s `payslip_transaction.register_payment_lines`,
  so the pay write asks for the lines before it records the payment's
  entry: each instalment due is withheld, posted as lines of the
  payment's own entry, since a write posts one, as a payment in through
  the bank, `512` debited and `4562` credited, which nets what the bank
  pays the associate, and `1012` debited and their capital account
  credited, each line naming the associate, since the instalment is
  their figure. Once the entry is posted the pay write calls `keeps`,
  which records each in `withheld`, this graft's own, and as paid in
  through their pay by `account-membership-transaction`'s published
  `pay_in`, its own code writing its own `paid`, and answers each, what
  it withheld and what it paid in, as the personal figure it is, which
  the payment's payload commits to (`server/drivers/pg/003-salted.sql`); this graft
  writes no journal line and no row of a lower-order graft itself, and
  puts no trigger on `payslip_transaction.posting`.

The app role may select, insert and update a plan, and insert what is
withheld; the guards role may select.

The cents of each instalment are personal data of class `books`,
registered by the member's address (`server/drivers/pg/003-salted.sql`): a spread's
payload commits to them, and the vault keeps them, so the log's digest
confirms no guess at what a colleague owes. Once a former member's
clock runs out `cella vault sweep` redacts them to NULL.

The graft keeps no link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): a plan is
an associate's own register of their instalments and a withheld line a
capital line, each a record of its own commented `'record: …'`, and no
row of either only links a member to a payslip or an entry. So each
names its owning circle, `circle`, a foreign key into core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

## Commands

`account:capital:spread` (confluent, `spread-capital`, a mandate the org grants, scoped to its holder), served on a member's own page
while they owe some: what they owe is spread over as many monthly
instalments as they choose, each rounded up to the cent, from the verdict
date on. The statutes' ceiling counts every instalment the subscription
has had withheld from pay, under this plan or an earlier one, so
spreading again offers only what the ceiling has left.
Its payload names the circle of the capital account the instalments pay
into, the subscription's, read from it in the write's transaction,
which the guards of power and enabling judge it over; it writes only
this graft's plan. A member with no subscription is refused before any
payload, as `spreads` says it, `owes nothing on a subscription`.

`account:capital:spread` judges its power over the circle of the
capital account the member's call is on, read by
`account_membership_payslip_transaction.owning_call(jsonb)`, never over
a circle its payload names (`circle_person.register_owning`,
[permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Whose record it concerns, the member its payload names, the graft
registers for the account feat, whose payload names no member of its
own: `account_membership_payslip_transaction.whose(jsonb)`, by
`circle.lets_own` (`server/drivers/pg/006-own.sql`). Core's guard on the
power judges it: the right, `spread-capital`, or a mandate scoped
`holder`, covers the actor's own subscription alone.

## Guards

- `account_membership_payslip_transaction.spreads`, on `account:capital:spread`:
  they owe something, no more instalments than the statutes' clauses
  allow less those already withheld from their pay, and the plan was
  set by this write. That it is the actor's own is core's guard on the
  power's, by whose record the op registers.
- `account_membership_payslip_transaction.deducted`, on `payslip:run:pay`: the
  payment withheld exactly each instalment due, each recorded as paid in
  through pay, and its entry posts exactly those lines beyond the run's
  own and beyond those payslip-transaction's `added(month)` names another
  owner of: a second graft that adds its own lines to the payment passes
  this guard, and an entry missing an instalment's lines, or posting one
  twice, is refused.

The spread guard's conditions are this graft's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
three above in that order; a plan's instalments and each are compared to
the payload's where it names its instalments. `deducted` reads every
instalment of the month and its payment's lines, several records, and is
`sqlOnly`. The spread guard stays hand-written SQL, the authority, and
each `THEN` says its rule's words, its reason and its fix with the
values it read: the instalments asked, those already withheld, and what
the terms in force allow, quoting the rule they copy
(`circle_policy.says`), or their id and limit where the reader may not
read the register, never the member, so a refusal reads the same in the
preview and from the notary; the spread's handler refuses a member who
owes nothing in the same words. The driver, `server/drivers/pg/rules.ts`,
lists both guards, and `_tests/conformance.test.ts` (`cella test
conformance account-membership-payslip-transaction`) holds the spread
guard's `WHEN`s equal to its rules compiled and its `THEN`s to their
words, refusing and allowing as `decide` does over generated states, by
the same rule and in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A spread folds by `server/drivers/pg/004-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
the member's plan from its entry's day, each instalment as its
commitment, counting the instalments their pay withheld before it. A
run's payment folds, once payslip-transaction's fold has posted it, into
what it withheld: each instalment its payload keeps of this graft's,
withheld from its associate and paid in through their pay as `keeps`
kept it, each figure as its commitment.

Its evolve, `shared/models/evolve.ts`, makes the same rows from its own
domain events, read by its own payload keys: `spread`, a plan's, from
its entry's day, counting the instalments evolve holds withheld from the
member before it; and `withheld`, a run's payment's, each instalment its
`kept` names of this graft's, withheld in the currency of the
associate's plan and paid in through their pay, that payment in being
the row of `account_membership_transaction.paid` whose evolving
`account-membership-transaction` leaves to this graft; from the rows the
founding carried, the payments in through pay among them. A plan's
instalment and what a month withheld and paid in it holds as the
commitment the log keeps, as the fold applies it, and an erasure of the
member's `books` data takes their commitments, as its fold does. It
refuses, as the tables' keys do, an instalment withheld twice in a month
and a payment in through pay recorded twice. The payment's entry is the
transaction feat's to post, from the same entry. `account:capital:spread`'s
entries carry the version of `spread` and `payslip:run:pay`'s that of
`withheld`, registered in `004-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test, every column but each row's
circle, a personal figure by the commitments the fold applied ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

Its command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: `spread` is the
account feat's `account:capital:spread`, atomic `false` as its label in
the account feat's `shared/models/commands.ts` declares, each member's
plan of a call standing alone, and its api names it `spreadCapital`,
the function that op names. A call of several is one entry, signed
once, each item in its own savepoint; a call of one is the write it
always was. Decide and evolve stay singular, the handler mapping them
over the call's items. Its reads of a member's plan and of what a
payslip withheld take the ids they read and answer one value for each,
in their order.

`spread` loads, decides, evolves and appends
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)): it loads
the member's plan and what their pay withheld, as evolve holds them,
with the actor and the verdict date; reads the command as its domain
event, `spread`, and evolves them by it; and appends the plan evolve
made, its instalment as the write knows it, replacing the one before.
Its rules are judged by its guard as the notary settles the write, the
authority, since it reads what the payload only commits to from the row
the write appended. What a run's payment withholds is no command of
this graft's: `keeps`, which the pay write calls, records it by SQL.

## Tests

`_tests/instalments.test.ts` (`cella test slice
account-membership-payslip-transaction`): a plan beyond the statutes'
instalments and one this write did not set are refused, and whose it
is, the member its payload names (`circle.whose`), is left to core's
guard on the power; paying a run withholds an instalment in its own entry, the bank
paying less by it and the capital account holding it, and both the
payment's guards pass; a payment that withholds less is refused; an
instalment never exceeds what is owed; spreading again over more than
the ceiling has left once instalments were withheld is refused; an
associate whose net pay is below their instalment has it withheld in
exactly the plan's count of months, the last all their net pay allows,
and nothing the month after, what is left still owed on their capital
account; lines that credit the bank are
refused by the payment's guard; and with a second graft registered that
adds its own lines to the payment, a run that pays both passes this
graft's guard, and one missing an instalment is still refused.

`_tests/evolve.test.ts`: a fixture log folded by its folds and replayed
by its evolve gives the same plans, withholdings and payments in through
pay, row for row, and the same commitments, from the rows the founding
carried; evolve refuses an instalment withheld twice in a month.
`_tests/conformance.test.ts` replays a fixture log holding each of its
events at every version through its upcaster chain into its evolve.
`_tests/intended.test.ts`: spreading shows the plan of that many
instalments since the day at once, by its evolve, its instalment
unknown until it settles, the read untouched for a refusal to return
to; a count that is no whole number above nought, and any other write,
predict none.

## Reads

A plan and what each run withheld read as the member's capital account does, for the member and capital's readers (`server/drivers/pg/002-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)).

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: the payslips through payslip's `payslip.booked`, the capital terms through account's `account.adopted`, and a payment's lines through transaction's `transaction.lines`, each reading as its reader, so `due` withholds only from the payslips its reader reads. Its guards, `deducted` and `spreads`, read them through the same queries as `cella_guards`, who reads every payslip, term and line, so they need no guard query. `_tests/instalments.test.ts` holds that one in no circle reads no instalment due.

## Code

Account-membership-payslip-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a plan, its instalments and what a payslip withheld, its rules, and its evolve; `./models` |
| `server/ports/` | interfaces | `Plans`, what its handler needs of storage |
| `server/handlers/` | handlers | `spread`, taking a list and handed the port, and `spreading`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Plans` port, what a subscription owes per instalment, the member's plan and withholdings as evolve holds them, and the plan it appends; its reads of plans and withholdings; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Instalments` and `Withheld` |
| `client/api/views/` | app | its extension of the people and payslips collections, which the shell mounts; `./app` |

`spread` reaches the database only through the `Plans` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

Spreading a subscription declares its field beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): `instalments`, a
number, required. So `cella account spread --help` lists them, and a
flag or a field none declares is refused before anything is signed.

## Shell

Adds to a person's Membership tab their instalments from pay: how many, each, since
when, and what each month's pay withheld; and, on their own page while
they owe some, the form spreading it. Spreading shows the plan at once,
its count and since when, by its extension's `intends`, its own evolve
over its own data on the person (`intended`); its instalment, which
the server works out and the log keeps only as its commitment, shows
once it settles, and a refusal, as of more instalments than the
statutes allow, returns the plan last read and says why ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).
Adds to a payslip's overview, a
panel after its pay, what its pay withheld for capital, beside the net
pay and what the bank paid.

## Lanterne

Once admitted, Inès spreads her 1 000 € over ten instalments of 100 €;
November's run, the first to pay her, withholds the first. Its payment
settles the net pay the run accrued and nothing else: `421` holds after
it what it held before, the 106,80 € Julien's approved expense `ex-0006`
is still owed until it is reimbursed.
