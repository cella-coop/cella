+++
title = "payslip-transaction"
updated = 2026-12-22
+++

A pay run's approval and its payment post balanced entries, in the same
database transaction as the run write and under the same verdict.
Declared by `payslip`.

Each line it posts names an account role, `wages` or `social`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts is in the currency of the run it posts, its
payslips', which the entry and its payload name ([money](../../../../_corpus/doc/architecture/locales.md#money)).

## Postings

For a French SCOP's chart:

| Event | Debit | Credit |
|---|---|---|
| approval (accrual), dated the run's last day | `641` gross pay; `645` the employer's contributions | `421` net pay; `431` both parties' contributions |
| payment, dated the day it is paid | `421`; `431` | `512` the bank, their sum |

A run carried over from before the books moved here posted its pay and
its payment in one entry, `641` and `645` against `512`; its posting's
event is `carried`.

## Schema

`payslip_transaction` (`server/drivers/pg/`): `posting`, the entry, the run's month and
the event; `lines(month, event)`; `payment_lines`, the register of what
the grafts above add to a run's payment, filled by
`register_payment_lines(lines, keeps, owner)`, this graft's published
register, and read by `added(month)`, which names the owner of each line
it answers, and `keep(month, entry)`.

`posting` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)):
its rows link an entry in the journal to the event of the pay run
it posts and are no records of their own, so it keeps no circle of
its own and declares its ends, `entry = transaction.entry.id, month =
payslip.run.month`. It takes core's policy `ends`, so a posting reads
where the entry and the run both read, each under its own feat's
row-level policies, in its own circle. A posting is made by the run's
own write, which names the run's circle, and names none of its own.
Its read of a payslip's postings reads it through core's
`circle.linked` instead, the postings either of whose ends their reader
reads
([reading](../../core/feats/circle/index.md#reading)), so a posting
shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Guards

- `payslip_transaction.accrued`, on `payslip:run:approve`, and `.paid`, on
  `payslip:run:pay`: the run has a posting for the event, the entry the
  payload names, dated as above, whose entry posts every line of the
  event. A write posts one entry, so
  what a graft above posts in the same write, such as an instalment of
  capital withheld from an associate's pay
  (`account-membership-payslip-transaction`), is lines of that entry: they
  balance among themselves and credit neither the bank nor an account the
  event's own lines post to, and the graft that adds them checks they are
  exactly its own: the entry's lines beyond the event's and beyond those
  `added(month)` names another owner of, so one graft's guard refuses
  nothing another registered graft adds.

Each guard's conditions are payslip-transaction's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)):
the run is there, its event posted an entry, the one the payload
names, dated on its day. Two
rules read the run's payslips and the entry's lines, several records,
and are `sqlOnly`, each its own `WHEN` on what
`payslip_transaction.unposted` answers, which tries the same three
first: the entry lacks a line of the event's (`does not post 2026-10's
accrual. Post exactly the event's lines.`), or the lines it carries
beyond the event's credit the bank or an account the event posts to, or
do not balance among themselves (`posts more than 2026-12's payment,
and not in balance away from its own accounts and the bank. Post a
graft's added lines in balance, crediting neither the bank nor the
event's own accounts.`). Each guard says its rules' words, both
`sqlOnly` rules' among them, their reason and their fix with the values
it read, so neither case hides behind the other's words: the month the payload
names, the event, accrual or payment, the entry, the day it is dated
and the day the event is due on, so a refusal reads the same in the
preview and from the notary: `2026-10's run posted no accrual. Post the
event in the books in the same write.` The driver,
`server/drivers/pg/rules.ts`, lists both guards with the columns their
rules read, and `_tests/conformance.test.ts` (`cella test conformance
payslip-transaction`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Each guard reads the entry its event posted, so `payslip:run:approve` and `payslip:run:pay`
bind the transaction too ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
the graft registers each op's `entry` end, the entry its payload names,
by `circle_person.register_binding`, asked `post-approved`, the power to
post on the assembly's behalf the entry a write carries.
`payslip_transaction.bound` reads the entry through transaction's published
query, `transaction.entries`, and answers the circle of the run it
posts, never the entry's own, the assembly's: the assembly grants
`post-approved` by a mandate it adopts, scoped as any mandate is to the
circles it names, so it reaches only the entries of records in those
circles.
Each guard holds the entry the payload names, `entry`, to its run's
own posting for the event, before anything else it judges of the entry:
a write naming no entry, or another run's or another event's, is
refused, `the write names <named>, not <entry>, the entry <month>'s accrual
posted. Name the entry the event posted.`, so the entry an op binds is
its own run's and the circle it is judged over its own run's too.
Core's guard on the power judges `approve-payroll` or `pay-payroll` over the run's
circle, then `post-approved` over the same circle, and refuses at the
first the actor lacks, naming that circle; an event of no amount posts
no entry and binds none. `post-approved` posts no free entry:
`transaction:transaction:post` and `transaction:transaction:adjust` ask
`record-entry`, and this graft's guard holds the entry to exactly the
lines the event derives, on its day. It reads nothing: transaction's
reading policies name `record-entry`, `carry-books` and
`close-period`, never it.

## Folds

A run's approval and its payment fold by `server/drivers/pg/003-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), once the payslip feat's fold has
moved the run: the entry each posted, as its payload keeps it, linked as
the event it is. What a graft above kept of a payment's lines its own
fold of the payment rebuilds, from the personal figures the payload
keeps as `kept`.

Its evolve, `shared/models/evolve.ts`, makes the same links from its own
domain events, `accrued`, an approval's, and `disbursed`, a payment's,
each the entry and the run's month its payload names, from the links
the founding carried, a run carried over from before the books among
them; the entry itself is the transaction feat's evolve's to post from
the same payload, and what a graft above kept is that graft's. It
refuses, as the fold does, an approval or a payment whose entry keeps
no posting, and an entry or a run's event linked twice. The payslip
feat's two ops' entries carry the version of each, registered in
`003-folds.sql` beside the journal's `posted` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Tests

`_tests/folds.test.ts` (`cella test slice payslip-transaction`): a
run's accrual and its payment fold the entries their payloads keep,
each linked as its event, and one that keeps none is refused.
`_tests/evolve.test.ts`: a fixture log folded by its folds and replayed
by its evolve gives the same links, row for row, from the links the
founding carried; evolve refuses an approval keeping no posting and a
run accrued twice. `_tests/conformance.test.ts` replays a fixture log
holding `accrued` and `disbursed` at every version through its upcaster
chain into its evolve. `_tests/reads.test.ts`: a payslip's postings, read as the member it pays, who reads its run
and not the books, show each entry as Restricted, its event alone; as a
reader of the books alone, none; and as a reader of both, each whole. From the entry's side, an entry's postings, read as a reader of the books alone, show the run it posts as one Restricted row, its event alone; as a reader of both, the run; and as the member paid in it, nothing. `_tests/bound.test.ts`: a pay run's approval and its payment each refuse an actor holding `approve-payroll` or `pay-payroll` and no `post-approved` over the run's circle, naming it, and let them once they hold it there; one holding `post-approved` over another circle alone is refused, and one holding it and no reading power reads no journal line a member does not; an event posting no entry binds none, and an entry not there is refused as such; and the guards refuse a write naming another run's entry, in another circle, or the run's own entry of its other event, or none.

## Handlers

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: each
command is the payslip feat's, atomic as its label in the payslip
feat's `shared/models/commands.ts` declares, `true` for both, so a
call of several runs is approved or paid whole or not. Its api names
the writes `approveRun` and `payRun`, the payslip feat's commands it
replaces. A call of several is one entry, signed once,
each item posting its own entry through the transaction feat's
published write in its own savepoint; a call of one is the write it
always was. Decide and evolve stay singular, the handlers mapping them
over the call's items.
 Its read of a run's postings takes the payslips' ids it
reads and answers one list for each, in their order.

`approve` and `pay` wrap the payslip feat's specs: the run moved by the
payslip feat's own handler, then the posting, then `cella.submit` once.
The posting loads, decides, evolves and appends, as expense's handlers
do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/post.ts`: it loads the event's lines,
`payslip_transaction.lines`, and the run's postings, with the verdict
date, an event the run posted already refused there; records the entry
in the run's currency through the transaction feat's published write,
`record`; reads the command as its domain event, `accrued` or
`disbursed`, by the actor on the verdict date, and evolves the postings
loaded by it; judges the link evolve made by payslip-transaction's
rules, refusing in the rule's own words; and appends the link only where
no other write linked the run's event since the load. The guards judge
the write again as the notary settles it, the authority, and alone
check that the entry's lines are the event's. `pay`'s entry carries, beside the event's own lines,
those `added(month)` answers: the lines of each function a graft above
registered, a function of the run's month answering lines, in the order
of their owners and names, each answered naming the graft that added it,
and each line naming whose own figure it is where it is a person's, so
the entry keeps its amount as its commitment. Once the
entry is posted, `pay` calls `keep(month, entry)`, which runs each
registrant's `keeps`, a function of the month and the entry, by which
the graft records in its own schema what it keeps of its lines and
answers each personal figure it kept, by its personal column and its
subject; the payment's payload keeps them as `kept`, each figure as its
commitment, so no entry shows an associate's instalment in plain.
Each is called by the schema and name its function has, its arguments
cast to the types it was registered with, so a function overloaded
under its name runs the overload registered. This graft knows none of
them by name, and no graft above puts a trigger on `posting`.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: a run's payslips and the run through payslip's `payslip.booked` and `payslip.runs`, and an entry and its lines through transaction's `transaction.entries` and `transaction.lines`, each reading as its reader, so `lines` and `unposted` answer for a reader only what they read. Its guards, `accrued` and `paid`, read the run they judge through `payslip.runs` and the entry it posted through the journal's guard query, `transaction.journal_entries`, which only `cella_guards` reads.

Its read of a payslip's postings reads its run's through `circle.linked`, so a posting shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id: a payslip's postings, in its page's Related, show an entry its reader cannot read as Restricted, what it posted of the run alone, its id and day null, linking nowhere, after those they read. It reads only the postings of a run its reader reads, through `payslip.runs`, as a member reads the run they are paid in, and each entry through transaction's `transaction.entries`, as its reader reads it, so a member who reads no line of the books reads each entry of their run as Restricted. Its read of an entry's postings, `posts`, reads them from the entry's side through `circle.linked` too, each of an entry its reader reads, through `transaction.entries`, and the run each posts through `payslip.runs`, as its reader reads it: an entry's page shows, in its Related, the run it posts, by its month, linking to the payslips, and a run its reader cannot read as Restricted, linking nowhere, what it posted of the run alone, its month null. So a reader of the books alone reads the run an entry posts as Restricted, and a member who reads the run alone reads nothing from the entry's side, since they cannot read the entry. `_tests/reads.test.ts` (`cella test slice payslip-transaction`) holds it as a member paid in the run, who reads the run alone, as a reader of the books alone and as a reader of both. Both sides are held so.

## Code

Payslip-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | an entry a run posted, its rules, and its evolve; `./models` |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `approve` and `pay`, each taking a list and handed the port, and `posting`, one item's write wrapped with its posting |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, an event's lines and the run's postings loaded, those the grafts above added, the posting that links its entry appended and what they keep of it; its reads of a run's postings; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/api/views/` | app | its extensions of the payslips collection and of the journal's transactions, which the shell mounts; `./app` |

`approve` and `pay` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

Approving and paying a run declare their field by payslip's own
declaration, `ran`, its `month`, and a command's flags, and its body in
the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)). So `cella
payslip pay --help` lists them, and a flag or a field none declares is
refused before anything is signed.

## Shell

Replaces the payslip feat's approve and pay with these, and lists the
entries a payslip's run posted on its page, as jumps in the drawer's
Related, one its reader cannot read as Restricted, linking nowhere; and adds to a journal entry's page, in its Related, the run it posts, by its month, linking to the payslips, or Restricted, linking nowhere, where its reader cannot read it; each the UI core's own, drawing nothing of its own.

## Lanterne

`je-0009`, `je-0019` and `je-0031` are July to September's runs, carried. The
bank holds 39 190,40 € on 24 October, after them and after `je-0042`,
the 105,60 € reimbursement of `ex-0005` on 15 October.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `payslip_transaction.postings` to the analytics shell: which entry posted which month's payroll, and on what event. It shows neither end's circle: a run reads past its circle, to each member it pays, and the journal past its own, by whose its accounts are, so a contract shows no row of either; the link names no circle of its own, so it is shared by `month` and `event`, one row of each, as `payslip.months` shares the months. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
