+++
title = "account-membership-transaction"
updated = 2027-01-01
+++

Members' capital in the books: what a member subscribes on joining and
pays in, what they draw on their account, and, once they leave, their
capital owed and repaid, posted. It joins three feats because each needs
the chart (account), the member and the journal (transaction);
it builds on `account-membership` and `account-transaction`. Declared by
`account`.

Each line it posts names an account role, its code in the
jurisdiction's chart from `transaction.code`, and the parent of the
members' capital accounts its own, `paid-capital`, from `account.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); the codes below are France's, Lanterne's.

## Schema

`account_membership_transaction` (`server/drivers/pg/`):

- `subscription`: each member's subscription, their capital account, the
  shares, what they cost in the `currency` of the capital terms governing
  the day, what the exit cancelled unpaid and the entry that posted them; `called`, each subscription against what is paid in
  and left to pay.
- `paid`: each payment in on a subscription, its member, its entry, its
  `currency`, the subscription's, and whether it came from the bank or
  was withheld from pay;
  `paying(account, cents)`, the lines a payment in posts: `512` debited
  and `4562` credited, and `1012` debited and the associate's account
  credited, what it pays moving to their paid-up capital;
  `pay_in(entry, member, amount, via, currency)`, its published write
  of a payment in, in that currency, the org's base where it names none, by which a graft above records one its entry posted, as
  `account-membership-payslip-transaction` records what a run's pay
  withheld.
- `withdrawal`: each departed associate's withdrawal, its entry, once;
  `holds(member)`, whether a withdrawal has anything to do: terms govern
  the verdict date, nothing is drawn up for them yet, and their capital
  accounts hold something or they owe some of their subscription. It runs
  as its owner, since whoever closed the motion may read no colleague's
  capital, and says no more than whether.
- `repayment`: each repayment of a departed associate's capital, its
  number, the day it falls due, its amount in the subscription's
  `currency`, and the entry and day that
  paid it, which `stays_repaid` keeps once paid; `owed`, each one's
  repayments, repaid and left.
- `draw`: each draw, its member, its entry and its `currency`, the
  member's allowance's, the org's base where none is granted; `drawn`, each member's
  draws against their limit.

The app role may select and insert, set what a subscription's exit
cancelled and a repayment's entry and day; the guards role may select.

The amount of a payment in and of a draw is personal data of class
`books`, registered by the member's address (`server/drivers/pg/004-salted.sql`):
each write's payload commits to it, and the vault keeps it, so the
log's digest confirms no guess at a colleague's capital. The journal
still shows the amount on the bank's line, as every member reads the
books, and so does the payload, which keeps the entry's lines for its
fold. Once a former member's clock runs out `cella vault sweep` redacts
it to NULL. A repayment's amount is logged as given: it falls due after
its member has left, perhaps after their erasure, which refuses any
later value of their class, and the exit drew it up from the books.

The graft keeps no link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): a
subscription, a payment in, a draw, a withdrawal and a repayment are
each a capital line, a record of its own commented `'record: …'`, and
no row of them only links a member to an account or an entry. So each
names its owning circle, `circle`, a foreign key into core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

## Commands

`account:account:draw` (bounded on the draw limit, `draw-account`, a mandate scoped `holder`), served on a
person's page: the bank pays the member, `455` debited and `512` credited,
on the verdict date, and the draw is recorded as theirs.

`account:capital:pay` (confluent, `record-receipt`), served on a member's
page while they owe some: money received from the bank on their
subscription, posted as `paying` gives it, and recorded as paid in.

`account:capital:repay` (ordered, `repay-capital`), served on the page
of a departed member: the bank pays their next repayment, `4567` debited and
`512` credited, on the verdict date, and the repayment is paid.

`account:capital:subscribe` (ordered, `admit-member` by motion): a member admitted
subscribes their shares. Their capital account opens under `1013`, next
in the chart, by the account feat's `holding`, and their shares at the
share's value are called on the verdict date, `4562` (Apporteurs, capital
appelé non versé) debited and `1012` (Capital souscrit, appelé, non
versé) credited, as a SCOP's variable capital is called whole when it is
subscribed; the account under `1013` holds what they pay in.

`account:capital:withdraw` (ordered, `exclude-member` by motion), and
`account:own:withdraw` (ordered, `withdraw-membership`, the legal mandate of
the org's form, `person`'s, over their own): a departed associate's
capital. What their capital accounts hold moves to `4567` (Associés,
capital à rembourser), what they had not paid of their subscription is
cancelled, `1012` debited and `4562` credited, and their repayments are
drawn up as the clauses governing the exit say, the capital divided
evenly to the cent.

The subscription and an excluded associate's withdrawal cite the motion
that admitted or excluded them, registered
by `account-motion` in `motion.cites`, so each settles only if that
motion closed and passed; an associate who withdrew of their own accord
withdraws their own capital, citing none.

Each payload names the circle of the account feat's record the write
concerns, read from it in the write's transaction, which the guards of
power and enabling judge it over. A payment in names the circle of the
capital account it credits, their subscription's. A draw and a
repayment post to the org's own accounts alone, so each names the
circle of the member's capital account: a draw, the one their
subscription opened, else the first they hold by code; a repayment,
those its withdrawal emptied, of one circle all. A withdrawal empties
every capital account the member holds, so it names their one circle,
which `withdraws` holds. Where the record is not there the write is
refused before any payload, in the words of the guard's rule, its
reason and its fix: a payment in with no subscription (`has no subscription to pay`),
a repayment not drawn up (`has no repayment`, naming its number), and a draw by a
member who holds no capital account (`holds no capital account`); a repayment or a
withdrawal by such a member is refused with that reason alone, which no
guard of theirs says.

`account:account:draw` judges its power over the circle of the capital
account the draw is on, read by
`account_membership_transaction.owning_draw(jsonb)`;
`account:capital:pay` over the circle of the account the member's call
is on, read by `account_membership_transaction.owning_call(jsonb)`; and
`account:capital:repay` and `account:own:withdraw` over the circle of
the member's capital accounts, read by
`account_membership_transaction.owning_capital(jsonb)`; none over a
circle its payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Whose record `account:account:draw` and `account:own:withdraw` concern,
the member each payload names, the graft registers for the account
feat, whose payloads name no member of their own:
`account_membership_transaction.whose(jsonb)`, by `circle.lets_own`
(`server/drivers/pg/008-own.sql`). Core's guard on the power judges it:
a mandate scoped `holder`, as Lanterne's `draw-account` or the legal
mandate `withdraw-membership`, covers the actor's own capital alone, so no guard of the
graft's asks that the member is the actor. An associate's own
withdrawal follows their withdrawal of their membership, whose member
is identity, not a power, so account's `account.owns` still asks it of
`account:own:withdraw`, whatever mandate grants its power.

## Reactions

What follows an admission or an exit is an effect in its transaction,
citing it, its actor whoever signed that write: the member who closed the motion
that carried it, citing the same motion, or the member who withdrew, as
their own; and judged by its own guards; a
refused one is forgone and says why, and leaves the exit settled, while
the admission, which requires its subscription, is forgone with it
([trust](../../../../_corpus/doc/trust.md#three-kinds-of-action)). No
trigger on `membership.member` does it.

- To `membership:member:admit`, whichever write admits, the close of
  the motion that admits included: `subscribe`, an effect the admission
  requires (`cella.follows`). Where no adopted terms value a share on the
  verdict date, it writes nothing and its guard refuses it, forgoing the
  admission.
- To `membership:member:exclude`: `withdraw`; to
  `membership:member:withdraw`: `withdrawOwn`, the same withdrawal as
  `account:own:withdraw`. Where no terms govern the
  exit, or the associate holds nothing and owes nothing, nothing is
  drawn up and no write is made; their capital stays frozen where it is.

## Guards

- `account_membership_transaction.draws`, on `account:account:draw`: the
  member is active, their capital account is not frozen, their draws
  with this one stay within their limit, and the entry is exactly the
  draw its row records. That the draw is the actor's own is core's guard
  on the power's, by whose record the op registers.
- `account_membership_transaction.pays`, on `account:capital:pay`: the member
  has a subscription, the payment with every other leaves nothing
  overpaid, and the entry is exactly the payment in its row records.
  Each reads the amount from the row its write made, since the payload
  commits to it.
- `account_membership_transaction.repays`, on `account:capital:repay`: the
  repayment exists and this write paid it, it has fallen due, every one
  before it is paid, and the entry is exactly it, `4567` debited and
  `512` credited.
- `account_membership_transaction.subscribes`, on
  `account:capital:subscribe`: the member is active and holds shares that
  `account.subscribe_flaw` finds sound on the verdict date, at least the
  minimum of the terms governing it, which value a share, its month
  open; this write made their one subscription, of exactly their shares
  at that value, on a capital account under `1013` they hold; and the
  entry is exactly it, `4562` debited and `1012` credited. Its reasons
  say what would let it settle and name no person, since a subscription
  refused at a close is forgone and its reason kept in the log. Where
  `subscribe_flaw` finds the terms unsound, `subscribing` writes nothing
  and this guard refuses it with that reason, never the journal's.
- `account_membership_transaction.withdraws`, on
  `account:capital:withdraw` and `account:own:withdraw`: the member has
  left, and on `account:own:withdraw` left by their own withdrawal
  (`exit` is `withdrew`), so an excluded associate's capital moves only
  through the motion that excluded them; this write made their
  one withdrawal; their capital accounts hold nothing after it; and its
  repayments add up to what the entry credits `4567`, as many as the
  terms governing the day they exited say, whatever day the withdrawal
  settles. Their capital accounts are of one circle, the circle the
  payload names: a withdrawal changes accounts of one circle, so the
  circle it names covers them all, and one whose accounts span several
  is refused, naming the circles. That nothing posts into a closed month is
  `account-transaction`'s guard on every entry.

`pays` and `repays` read the entry their write posted, so
`account:capital:pay` and `account:capital:repay` bind the transaction
too ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
the graft registers each op's `entry` end, the entry its payload names,
by `circle_person.register_binding`, its circle read through
transaction's published query, `transaction.entries`, by
`account_membership_transaction.bound`, and asked `record-entry`, the
power transaction names over its entries. Core's guard on the power
judges `record-receipt` or `repay-capital` over the record's circle,
then `record-entry` over the entry's, and refuses at the first the actor
lacks, naming that circle. `draws` and `withdraws` read the member the
payload names, and the graft declares `account:account:draw`'s and
`account:own:withdraw`'s `member` a member
(`circle_person.register_unbound`), a member being no end. Each reads
the entry its write posted too, and neither registers it: a draw is
a member's own, by a mandate scoped `holder`, and an associate's own
withdrawal by the legal mandate `withdraw-membership`,
and asking `record-entry` over the books of them refuses every member,
so which power posting their entry asks is the operator's to rule, and
both stay listed in `tools/guarded.mjs`.

Each guard's conditions are account-membership-transaction's rules,
declared once as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order: over the member, their capital and the
subscription, repayment, withdrawal or draw the write leaves, the
payload, the actor, the command and the day. Those over several records
are `sqlOnly`: that each entry's lines are exactly what the write
posts, that a repayment before it is paid, that the capital accounts
hold nothing after a withdrawal, are of one circle, the circle it
names, and its repayments add up to what it owes, and, another feat's
record, that the subscription's account is
the member's under `1013`. The guards stay hand-written SQL, the
authority, and each `THEN` says its rule's words, its reason and its
fix with the values it read, a `sqlOnly` rule's among them: the
member's status, their capital account, the entry, the amounts drawn,
paid and owed, the repayment's number, day and entry, the shares and
the share's value, what `subscribe_flaw` finds, the day they exited, the
repayments the terms say, the circles, and the codes of the accounts
each entry posts, the jurisdiction's chart's, never the member, so a
refusal reads the same in the preview and from the notary. The driver,
`server/drivers/pg/rules.ts`, lists each guard the graft registers with
the columns its rules read, and `_tests/conformance.test.ts` (`cella test
conformance account-membership-transaction`) holds each guard's
`WHEN`s equal to its rules compiled and its `THEN`s to their words,
refusing and allowing as `decide` does over generated states, by the
same rule and in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

At rung 1 the guard runs under the log's head lock, so two draws of one
member are judged one after the other. At rung 2 a device holds the limit
offline.

## Folds

Each action whose handler is this graft's folds by
`server/drivers/pg/006-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)): its own rows,
the entry it posts by `transaction.fold_record` and a subscription's
capital account by `account.fold_holding`, as its handler calls
`record` and `holding`; each payload keeps the entry it posts as
`logged` gives it, and a subscription the account's label as its
commitment; each carries the currency of the row it wrote, which its fold
reads, the org's base for an entry that names none. A payment in, a draw and a withdrawal post the member's own
figures, each line naming them, so the entry keeps each line's amount as
its commitment, which the line folds as. A payment in and a draw keep
their amount as its commitment; a repayment is paid on its entry's day,
its amount logged as given; a withdrawal keeps what it cancelled of the
subscription as its commitment and never what it owes, and its
repayments as drawn up, each logged as given, as its repayment is, which
must fall due as the terms governing the day the member exited draw them
up.

Its evolve, `shared/models/evolve.ts`, makes the same rows from its own
domain events, read by its own payload keys: `subscribed`, a
subscription's; `paid`, a payment in's from the bank; `drew`, a draw's;
`repaid`, a repayment's, paid on its entry's day; and `withdrawn`, a
withdrawal's, by either command, drawing up its repayments as its entry
keeps them; from the rows the founding carried. A payment in's and a
draw's amount and what a withdrawal cancelled it holds as the commitment
the log keeps, as the fold applies it, and an erasure of the member's
`books` data takes their commitments, as its fold does. It refuses, as
the folds and the table's keys do, a write that keeps no posting, a
member subscribed or withdrawn twice, an entry recorded twice, and a
repayment no withdrawal drew up or one paid already. The capital
account is the account feat's evolve's to open and the entry the
transaction feat's to post, from the same entry: `holding` reads, by
this graft's keys, the account a subscription opens, and `posting` the
entry each write posts. That a withdrawal's repayments fall due as the
terms governing the exit draw them up its fold alone checks, the terms
being account's and policy's. A payment withheld from pay, which
`account-membership-payslip-transaction` records by `pay_in`, is that
graft's to evolve, and left out. Each of its commands' entries carries
the version of its event, registered in `006-folds.sql` beside
account's `held` and the journal's `posted` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test, every column but each row's
circle, a personal amount by the commitments the fold applied ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: each command is
the account feat's, atomic as its label in the account feat's
`shared/models/commands.ts` declares: a payment in `false`, each
member's payment of a call standing alone; a draw, a repayment, a
subscription and a withdrawal, the associate's own among them, `true`,
a call of several written whole or not. Its api names each write by
the function the account feat's op names, as the account feat names
its own: `draw`, `payCapital`, `repayCapital`, `subscribeCapital`,
`withdrawCapital` and `withdrawOwn`. A call of several is one entry,
signed once, each item recording its own entry through the transaction
feat's published write in its own savepoint; a call of one is the
write it always was. A reaction writes one item at a time, a call of
one. Decide and evolve stay singular, the handlers mapping them over
the call's items. Its reads of a member's account and of their capital
take the ids they read and answer one value for each, in their order.

Each command loads, decides, evolves and appends
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)): it loads
the member's rows its event changes, as evolve holds them, with what
the write reads and the verdict date; opens a subscription's capital
account by the account feat's `holding` and records the entry in the
journal by the transaction feat's `record`, each a published write;
reads the command as its domain event, by the actor on the verdict
date, and evolves the rows loaded by it; and appends the rows evolve
made, a payment in's and a draw's amount as the write knows it. Every
amount it loads, and every amount replay reads back, is a whole number
of minor units, `cella.minor(amount)`, read through `whole` (core db's
`money.ts`), never cast to a float nor read by `Number()`, as
[architecture](../../../../_corpus/doc/architecture/locales.md#money) holds all
money. An append is refused where another write appended its rows since
the load: a subscription or a withdrawal of the member's, a payment's
entry, or a repayment paid. A draw appends the row of the entry it has
just recorded by `record` in the same write, which no other write can
hold, so its append checks nothing. Its rules are judged by its guards as the notary
settles the write, the authority, since each reads what the payload
only commits to from the row the write appended, and the member's
capital in the books, the journal's.

## Tests

`_tests/capital.test.ts` (`cella test slice account-membership-transaction`):
a subscription opens the account and posts the shares, and no trigger
subscribes an admission or withdraws an exit, so neither alone posts;
draws add up against the limit, a draw past it is refused, and whose
draw it is, the member its payload names (`circle.whose`), is left to
core's guard on the power; a withdrawal moves what an associate held to `4567`, draws up
its repayments and cancels what was not paid, once, and is refused for
a member who has not left, and draws up repayments on the terms of the
day they exited even where later terms were adopted since; a
subscription under the statutes' minimum, or into a closed month, is
refused; a payment in moves what it pays to the member's account, and
one beyond what they owe or not exactly the payment is refused; a
repayment is refused before its day, out of its turn, for the wrong
amount or twice, and never changes once paid. A guard reads the action
it judges only while the notary judges it, so an associate's own
withdrawal, refused for one excluded before the exclusion's withdrawal
and after it, and drawn on the exit day's terms when it settles after
later ones were adopted, is the capital scenario's (`cella test e2e
capital`).

`_tests/circle.test.ts` (`cella test slice
account-membership-transaction`): with a member holding capital accounts
in two circles, the first by code not their subscription's, a payment
in names the circle of the account it credits, their subscription's; one
with no subscription is refused before any payload; their withdrawal is
refused by `withdraws`, naming the circles; and with every account in
one circle it names that circle, one naming another refused.

`_tests/evolve.test.ts` (`cella test slice
account-membership-transaction`): a fixture log folded by its folds
and replayed by its evolve gives the same subscriptions, payments in,
draws, repayments and withdrawals, row for row, and the same
commitments, from the rows the founding carried; evolve refuses a write
keeping no posting, a member subscribed twice and a repayment no
withdrawal drew up. `_tests/conformance.test.ts` replays a fixture log
holding each of its events at every version through its upcaster chain
into its evolve. `_tests/intended.test.ts`: paying the next repayment
shows it repaid on the day at once, by its evolve, with what is repaid
and left and the repayment that comes next, the read untouched for a
refusal to return to; a capital repaid in full, a payment in and a draw
predict none. `_tests/bound.test.ts`: a payment in and a repayment each
refuse an actor holding `record-receipt` or `repay-capital` and no
`record-entry` over the entry's circle, naming it, and let them once they
hold it; a write naming no entry binds none, and an entry not there is
refused as such; a draw and an associate's own withdrawal declare the
member they name.

## Reads

Subscriptions, payments in, draws, withdrawals and repayments read as the member's capital account does, for the member and capital's readers (`server/drivers/pg/003-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)); `drawn`, `called` and `owed` read as their reader.

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: the members through membership's `membership.roster`, the capital accounts and the capital terms through account's `account.accounts` and `account.adopted`, and the journal through transaction's `transaction.entries` and `transaction.lines`, each reading as its reader, so what a member holds, drew and paid in shows only to whoever reads their account and its lines. `holds` reads them as its owner and says only whether; its guards, `draws`, `pays`, `repays`, `subscribes` and `withdraws`, read them as `cella_guards`, who reads every member, account, term and line, so they need no guard query. Its analytical contract's capital months read each entry's day through transaction's contract, `transaction.postings`, never the journal's table, as a contract reads as its owner and Postgres reads a reader's query nested in it as `cella_analytics` ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)); `_tests/contract.test.ts` holds its rows and its contributions equal to the moves summed by their entries' months, as it read them before. `_tests/capital.test.ts` holds that, read whole, a member's capital account and what it holds are there, and one in no circle reads none of it.

## Code

Account-membership-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a draw, a payment, a repayment, a subscription and a withdrawal, a repayment's tone, its rules, and its evolve; `./models` |
| `server/ports/` | interfaces | `Holdings`, what its handlers need of storage |
| `server/handlers/` | handlers | `draw`, `pay`, `repay`, `subscribe`, `withdraw` and `withdrawOwn`, each taking a list; `drawing`, `paying`, `repaying`, `subscribing`, `withdrawing` and `withdrawingOwn`, one item's write, as another composes it; and the reactions `subscribed`, `withdrawn` and `withdrawnOwn`, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Holdings` port, each write's load and append; its reads of a member's account, their capital and the repayment that comes next; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Draws` and `Paid` |
| `client/api/views/` | app | its extension of the people collection, which the shell mounts; `./app` |

Its handlers reach the database only through the `Holdings` port,
opened on the write's transaction, and the exit's reactions on the
connection they are handed to ask whether the member holds or owes
capital ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out));
the api binds each to the pg driver, so `paying`, as a run's or an
invoice's payment composes it, takes no port. Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

Each form declares its fields beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a draw and a
payment of capital their `amount`, money in the base currency, required;
a repayment none, the member's next one repaid. So `cella account draw
--help` lists them, and a flag or a field none declares is refused
before anything is signed.

## Shell

Adds to a person's Membership tab their subscription, what they paid in, from the
bank or their pay, and what is left, with the form recording a payment
while some is; once they left, their repayments, each with its day and
whether it is paid, and the button paying the next; their capital in the
books, what they drew and what is left, the entry that subscribed it,
and, on their own page, the draw form, unless their account is frozen.
Paying the next repayment shows it repaid on the day at once, by its
extension's `intends`, its own evolve over its own data on the person
(`intended`): what is repaid and left and the next to pay move with it,
and its entry, which the server numbers, shows once it settles; a
refusal, as before its day, returns the repayments last read and says
why ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)). A
payment in and a draw are creates, each a row keyed by the entry the
server numbers, its amount personal and kept by the log only as its
commitment, so each shows once it settles.

Its pages and blocks draw only the UI core's own components: its
payments and repayments are the kit's `Table` columns; no raw element,
no `class=` and no `Intl` of its own. A repayment's tone is its own,
`repaidTone` in `shared/models/capital.ts`, never a literal in a block's
markup.

## Lanterne

The members' capital was carried over on 1 July. Inès subscribes her 20
shares, 1 000 €, called by the subscription that follows her admission in m-2026-012's
close, its actor Camille, who closed it, and paid from her pay.
Paul left on 30 November 2025: his 1 500 € is owed him in `4567`, repaid
500 € a year on 30 November 2026, 2027 and 2028.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `account_membership_transaction.capital_months` to the analytics shell: what the members subscribed, paid in, drew and were repaid, summed over every member, by month of the entry that posted it. It is shared by `month`. Each month is counted: `account_membership_transaction.capital_months_contributions` holds each member's capital moves in it, subscribed, paid in, drawn and repaid each apart, read by account's powers, which only the port reads, to withhold a month from a reader where open books does not share it ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
