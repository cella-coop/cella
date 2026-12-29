+++
title = "Where code lives"
updated = 2026-12-28
+++

# Where code lives

A slice's code lives in its layers, a folder each, from the shared
models at the bottom to the screens at the top; [on disk](on-disk.md)
shows them in `expense/`. Two arrows reach the client, and they mean
different things. **Imports** are code: each layer imports only the
layers below it, and client code imports only the models, never a
server layer. **Calls** happen at run time: a state class sends one,
the shell carries it to the server's api, and the answer comes back
typed. The checks that hold the layers are in
[Layering](axioms.md#iii-layering), each labelled; the layers the code has
today are [inside a package](package.md).

| Layer | Folder | What it holds |
|---|---|---|
| models | `shared/models/` | what a record is and what can happen to it |
| ports | `server/ports/` | what a handler needs from storage, as types |
| handlers | `server/handlers/` | one per command: load, decide, evolve, append |
| drivers | `server/drivers/` | every adapter to the outside, each behind a port |
| api | `server/api/` | what the server offers, as abstract calls |
| hooks | `client/hooks/` | screen state, shared through context |
| components | `client/components/` | the slice's own blocks, from the UI kit |
| api | `client/api/` | what the shell mounts and other slices reach: views and plugs |

## Models

The model says what a record is and what can happen to it: its state
and lifecycle, its commands and queries with their schemas, its domain
events, its rules, the sockets it accepts, and decide and evolve
([how a record changes](record-changes.md)). Its rules are data,
declared once in `rules.ts` ([rules, enforced
twice](record-changes.md#rules-enforced-twice)). Its codecs, in `codecs/`, are pure
mappings to and from a standard, with no I/O. Its words, its labels
and tones, live here too.

```ts
// expense/shared/models/expense.ts
export type Status = 'draft' | 'submitted' | 'approved' | 'reimbursed'
export type Expense = {
  id: string; member: string; total: number
  status: Status; submitted: string | null; receipt: string | null
}
export const submitInput = v.object({ expense: v.string() })
export const submit = command('submit', submitInput)
export const submitted = event('submitted',
  v.object({ expense: v.string(), day: v.string() }), { public: true })
export type Refusal = { reason: string; fix: string }
```

- **Public**: a domain event or command declared public may be
  depended on by other slices, which subscribe to it, guard on it or
  import it through a barrel. Only these are fingerprinted ([domain
  events over time](record-changes.md#domain-events-over-time)).
- **Served**: one declared served is exposed by the shells, through
  web, rest, graphql and cli, as commands and queries are by default.
- **Sockets**: a socket lives in the models, not the client, since the
  layers that fire it sit below the api and must see it. It names no
  peer.
- **Small**: the model is public, so it stays small.

```ts
// expense/shared/models/sockets/receipts.ts
// The Receipts tab on an expense's page.
export const receipts = socket<{ data: Expense }>()
```

## Ports

A port is what a handler needs from storage, written as a type: load a
record, append its domain events, read a list. Append is atomic and may
refuse: the notary checks the actor's power and that the state has not
moved on, and its refusal comes back as decide's does. Enforcing the
declared rules is part of the contract: a driver is complete only when
it enforces every one, so porting to another database takes one rule
compiler and one conformance suite.

```ts
// expense/server/ports/index.ts
export interface Expenses {
  load(id: string): Promise<Expense & { version: number }>
  append(events: Submitted[], next: Expense, version: number): Promise<void | Refusal>
  read(): Promise<MineRow[]>
  // and inside append, every rule in rules.ts, compiled: the authority
}
export type Ports = { expenses: Expenses; day: string }
```

## Handlers

A handler loads the state, decides, evolves it and appends the domain
events, one handler per command; [the pattern](record-changes.md#the-pattern) is
expense's submit. Its append applies only if the record's version is
the one it loaded, so a write decided against a stale state is
refused, never overwriting another; the load takes no lock
([open](open.md), decided by default).

A handler loads as its reader. What it decides on, it loads through its
ports before the write's transaction, on the connection the server
lends its reader, under every row-level policy they read by
([reading](graft-placement.md#reading)), never on the write's transaction, which reads
the whole. A record its reader cannot read loads as none, and is
refused as a missing one is, in the same words, so a refusal never
tells that a record exists. Core's write path runs it: a write declares
its load beside its state (`load`), and `write` and `call` run each
item's load on the reader's connection, `Deps.db`, after the request is
signed and again on each retry, handing what it loaded to its state; a
load's refusal refuses a write of one before any transaction, and an
item of a call at its place, as its state's would. An effect, which no
reader asks for, loads in the transaction of the decision it follows.
What a load reads binds nothing: the append applies only at the version
loaded, and the guards judge the whole as the notary settles it. Since
each item of a call loads before the call's transaction, no item's load
sees what another wrote, and a second move of one record in a call is
refused as an append over a record moved since its load.

Expense's handlers are built so. A move and a body's save load the
expense the command names as their reader, and a command on an expense
not there, or on one its actor cannot read, is refused there, `no
expense <id>. Name an expense the coop holds.`, before any payload is
built; inside the notary's transaction `write` opens, a move reads the
write's verdict date.
Decide reads the command as the domain event its entry will be, on the
verdict date and by the actor, evolves the state by it, and judges the state evolve leaves by the
slice's rules; a move the lifecycle does not make from the status
loaded is refused by evolve, in the lifecycle trigger's words, and a
rule's refusal says the rule's own. The append writes the state evolve
left, its personal values the command's own, and returns what the
entry carries; an expense's version is the status it was loaded in,
which every move changes, so an append over one that has moved since
changes no row and is refused. A claim has no state to load: inside
the transaction, it reserves its number and names its circle and
currency, the root's and the coop's base where the claim names none, and the append inserts the
expense evolve makes from none. The guards still judge the write as the
notary settles it, the authority.

Every feat's and core feat's handlers load so, as expense's do: each
command naming a record loads it through its slice's port as its
reader, and one not there, or one its actor cannot read, is refused
there in the words a missing one's refusal gives, `no bill <id>`, `no
motion <id>`, before any payload is built. What the paragraphs below
call a handler's load is this load, but for what must be read inside
the transaction: the verdict date and who writes, a number reserved, a
row locked so what follows it takes the next number, and the totals a
rule sums over the whole, which the state reads there. A write whose
state locks its record and reads it again, as a body's save does,
loads it as its reader first and is refused there as one not there. A
write whose actor is no reader yet, as the founding, a sign-in and an
enrolment are, names no record its actor reads, and loads inside its
transaction. So do a motion's stance and close: a founder votes on and
closes the motions of a coop that has installed nothing, whose seats
cover no read yet.

Every graft's handlers load so too. Each command naming a record of a
feat the graft joins loads that end through the graft's port as its
reader, on the reader's connection, by the feat's published query, its
`readable` (a document's version by `document.versions`), each record
its reader reads with its id and its circle,
which reads as its reader, never by the feat's table, as every read a
graft makes of a feat it joins does ([queries in SQL](package.md#queries-in-sql)),
and an end not there, or one its actor cannot read,
is refused there in the words a missing one's refusal gives, `no motion
<id>`, `no invoice <id>`, before any payload is built; the graft's
trigger, refusing a missing end inside the transaction, says the same
words. A graft that runs a feat's write
inside its own hands on the feat's load beside its own, so tabling a
motion loads the meeting as the meeting feat does and the motion as the
graft does, refusing a motion its reader cannot read as one not there;
the item keeps the title its member names, never the motion's, so
neither the item nor its entry carries a copy of it
([meeting-motion](../../../apps/org/grafts/meeting-motion/index.md)). What a graft's rules judge, as
expense-project's of a rebill, is the record its reader loaded; what
its state reads again inside the transaction, the link it evolves and
who writes when, is read there, and its guards and triggers judge the
whole as the notary settles it. A record the write itself makes, as a
claim's receipt attaches to the expense the claim makes, is read inside
the transaction.

Task's handlers are built the same way. A move, a completion and a
change load the task the command names and evolve it by the command's
event; a move to done is refused before evolve, a completion's to
make, and task's rules judge only its comments, so what evolve leaves
goes to the append as it is. A task's version is the status it was
loaded in; the append writes the status and completion day evolve
left, and the priority and due day only where evolve changed them, so
a change of one register leaves another a concurrent write set. A
creation reserves its number and names the assembly's circle, and the
append inserts the task evolve makes from none.

Project's handlers are built the same way. A milestone's add and
completion, a budget, an archive and an icon load the project the
command names with its milestones, locking its row so a milestone
added takes the number after the last, and evolve it by the command's
event; a write over an archived project, but an archive, is refused
before evolve in its trigger's words, and a budget is judged by
project's rules over what evolve leaves. A project's version is its
archive day as it was loaded, live or archived, its one status; the
append writes the budget, icon and archive day only where evolve
changed them, inserts the milestone evolve added and sets the
completion day it gave. A creation claims the id the command names,
refused where it is taken, with its circle and the coop's base
currency, and the append inserts the project evolve makes from none.

Timesheet's handlers are built the same way. A log reserves its entry's
id and loads its member's month of its day in its circle, a correction
the entry and its month, and a submission and an approval the month,
a submission with its entries with time in them; each evolves them by
the command's event. What evolve would refuse, a write over an approved
month, a correction of no entry and an approval of a month not there
or not submitted, is refused before evolve in its trigger's or its
guard's words, and timesheet's rules judge what evolve leaves. A
month's version is its approval day as it was loaded, approval being
the one ordered write, so a log, a correction and a submission stay
confluent with one another; the append inserts the entry evolve added,
brings the one it corrected down to the minutes given, makes or keeps
the first day of a month evolve submitted and approves one it
approved. An entry's minutes are personal: evolve holds only their
commitment, and the append takes them beside it.

Bill's handlers are built the same way. Its version is the status it
was loaded in, as an expense's is. A record has no state to load: the
load prices its lines and reserves its number, circle and currency, and
the append inserts the bill and its lines; the same supplier's
reference recorded again loads the bill it merges into, and writes
nothing new.

Invoice's handlers are built the same way. An invoice has no status, so
its version is the days it was loaded sent and voided on, the two
columns a send or a void changes. An issue has no state to load: the
load spends its series' next number, prices its lines and names its
seller, circle and currency, and the append inserts the invoice and its
lines. A payment is a row of its own, which evolve leaves the invoice
without: it loads the invoice and appends the payment.

Payslip's handlers are built the same way. A run's version is its
approval and payment days as it was loaded, the two columns an approval
or a payment changes, and the append sets only the one evolve changed.
A generation has no run to load: the load reads what each salaried
member is due, in the month's one currency, evolve makes the run from
none with a payslip for each, every figure a commitment the notary
makes, and the append inserts the run and its payslips with the figures
the load read.

Account's own handlers are built the same way: each loads the periods,
the chart, a holder's accounts or the terms a rule makes, evolves them
by account's evolve, judges them by its rules and appends them only
where they are as loaded, and what a graft's write opens through
account's published writes, `opening` and `holding`, is evolved the
same way ([account's handlers](../../../apps/org/feats/account/index.md#handlers)).

File's upload is built the same way: it loads no file, the load
reserving its number and naming its circle, the root's, its blob stored
first by blob's own write; evolve makes the file from none, its rules
judge it and the append inserts it, and a graft's store through file's
published write, `storing`, is evolved the same way
([file's handlers](../../../apps/org/feats/file/index.md#handlers)).

Import's record is built the same way: it loads no run, the load
reserving its number and naming its circle, the root's; evolve makes the
run and its lines from none, its rules judge it and the append inserts
it ([import's handlers](../../../apps/org/feats/import/index.md#handlers)).

Transaction's postings are built the same way, in `record`, which its
post, pay and adjust share and a graft's posting calls through
transaction's published write: the load reads the journal's counter and
the verdict date, a correction's the entry it corrects; evolve posts the
entry under the journal's next id, a person's figure as its commitment,
and refuses one that does not balance; its rules judge a payment and a
correction; and the append writes the entry and its lines. An entry's
version is the journal's counter as loaded, so an append over a journal
another posting moved since is refused as a serialization failure, which
`write` retries whole on the moved journal
([transaction's handlers](../../../apps/org/feats/transaction/index.md#handlers)).

Motion's are built the same way: a proposal loads the year's next number
under the lock on the numbering and the procedure it names, evolve makes
the motion and its actions from none, its rules judge it, and the append
inserts it and fixes its roll; a stance, a message and a close load the
motion they name, a message the one it answers, and the write's receipt,
evolve gives the stance or the message, or closes the motion at that
receipt, its rules judge it, and the append writes it only where the
motion is still open as loaded, its version, a close then counting its
roll. An adoption and an end read the action they carry out from the
motion loaded and run through the register's published write, the
procedure an adopted procedure policy makes evolved and copied after it.
A title, a text, a message and a secret stance stay commitments; the
roll, those counted and each procedure's terms stay read from core's
seats, the counts and the policy register
([motion's handlers](../../../apps/org/feats/motion/index.md#handlers)).

Contact's handlers are built the same way. An add, an update, an
archive and an erase load the contact the command names and evolve it
by the command's event, each personal value the commitment the notary
makes; what evolve leaves breaking what contact's triggers hold is
refused before the append in their words, and an erasure is judged by
contact's rules. A contact has no status, so its version is its every
column but its body as it was loaded; the append sets each field
evolve changed, and each personal value the write gives as it gives it.
An add claims the id the command names, refused where it is taken, and
the append inserts the contact evolve makes from none
([contact's handlers](../../../apps/org/feats/contact/index.md#handlers)).

Employment's hire is built the same way. It loads the worker the
command names, and a hire's version is that there is none; it evolves
the hire from none by employment's evolve, the worker's name the
commitment the notary makes, refuses before the append what evolve
leaves breaking what `employment.worker` holds, in words that say how
to fix it, and judges the rest by employment's rules. The append
inserts the worker only where no worker holds the address still, so a
hire racing another of the same worker is refused
([employment's handlers](../../../apps/org/feats/employment/index.md#handlers)).

Report's save is built the same way. It loads the report the command
names, with whether the feat draws one under that id, and its version
is its every column but its body as it was loaded, or that there is
none; it evolves the save by report's evolve and judges what evolve
leaves, refusing before the append a report breaking what
`report.report` holds, in words that say how to fix it, then by
report's rules. The append inserts a report evolve made from none only
where no report holds the id still, and saves one again only where it
is still at its version, so a save racing another is refused
([report's handlers](../../../apps/org/feats/report/index.md#handlers)).

Document's handlers are built the same way: each loads the document the
command names, or the version a comment names, with its binding version
and the verdict date and receipt, reserving the numbers of the rows it
makes; document's rules judge it over what it loaded and the rows it
makes, evolve gives the next state and the append writes what evolve
added. Its edits, versions and comments only add rows, so they stay
confluent and check no version; an adoption's and a generation's version
is the document's binding version as it was loaded, and an append over a
document another adoption moved since is refused
([document's handlers](../../../apps/org/feats/document/index.md#handlers)).

Membership's handlers are built the same way: an invitation, an
application, an admission and each move of the lifecycle load the
membership the command names with the verdict date, evolve it by
membership's evolve and append it; a move the lifecycle does not make
from the status loaded is refused before evolve, in its trigger's
words. A membership's version is the status it was loaded in and each
value the append changes as loaded, so a credit of shares, which
membership's published write `crediting` adds the same way, never
loses another's ([membership's
handlers](../../../apps/org/feats/membership/index.md#handlers)).

Returns' adoption of terms is built the same way, as account's is: it
loads the terms copied from the rule, if any, and the day the rule was
adopted, a rule copied already refused there; evolve makes the terms
adopted, its rules judge them, and the append copies the rule's values,
which evolve leaves out, refused where another write copied the rule
since the load or where it makes other terms than evolve's ([returns'
handlers](../../../apps/org/feats/returns/index.md#handlers)). Its
distributions are drafted, approved and distributed the same way, as
payslip's run is: each loads the year's distribution, one approved or
distributed refused there in its trigger's words; evolve drafts it with
its shares, approves it or distributes it, its rules judge it, and the
append writes it only where its dates, surplus and shares are as loaded,
the basis of the terms governing its year set by SQL, which evolve
leaves out, and an approval's parts made by each basis's registered
division, which its payload keeps.

Core's field is built the same way, the first of core's feats: a define
loads no field, the load reserving its number and reading its kind's
field socket; evolve makes the field from none, what it leaves breaking
what `field.field` holds is refused in its guard's words, its rules
judge the rest, and the append inserts it. A fill loads the record's
circle from its feat's holder, evolves its fill from none and appends
it; the guards alone judge the types a socket accepts and whether a
value fits its field
([field's handlers](../../../apps/org/core/feats/field/index.md#handlers)).
Core's blob is built so too: a store loads its number, its BLAKE3
and the verdict date, evolves the blob from none, refuses what breaks
`blob.blob` in words that say what would fix it, and appends it; an
attach loads the record's circle from its feat's holder and its
kind's socket, evolves the blob and its attachment from none, decides
by blob's rules and appends both, the guard alone judging that the
blob was uploaded by this write as the record's
([blob's handlers](../../../apps/org/core/feats/blob/index.md#handlers)).
Core's person is built so too: a profile, an erasure, an enrolment and
a revocation each load the person or the devices the command names and
the verdict date, refuse in their guard's words what it would refuse,
evolve the command's event, decide by person's rules and append what
evolve left, an erasure appending nothing of its own, since the notary
carries it out; entering and enrolling, run inside another feat's
write, load, evolve from none and append the person or first device the
same way
([person's handlers](../../../apps/org/core/feats/person/index.md#handlers)).
Meeting's are built the same way: a hold, a cancel, the minutes and an
agenda's add, move and remove load the meeting the command names with
its agenda and the verdict date, refuse in its triggers' and guards'
words what they would refuse, evolve the command's event, decide by
meeting's rules and append what evolve changed; a schedule loads only
how many meetings of its circle the day holds, and an add reserves its
item's number before evolve places it at the end of the agenda
([meeting's handlers](../../../apps/org/feats/meeting/index.md#handlers)).
With them, every feat above core loads, decides, evolves and appends,
and of core's feats field, blob and person do, and circle, below (L4).

Of core's feats, circle is built the same way, every one of its
handlers: a circle's creation, amendment and icon load the circle the
command names, an arrangement the coop's layout under the root's lock,
a group shown, an item hidden and a feature enabled their circle's row
under the circle's lock, an install and a retire the coop's installs,
a view's save its circle, a role's making and amending the role, a
seat's adding reserves its id from the seats' one sequence, and its
removal, a person's or a role's, loads the seat running under the names
it gives; each evolves what it loaded by circle's evolve, is judged by
circle's rules and appended, a circle's and a role's version their
terms as loaded, an install's the feat's as loaded and a seat's its
running, so an amendment over a circle or a role another changed since,
an install another moved and the end of a seat another ended are
refused. What circle's rules over several records judge stays its
guards': a listing, a row or a view naming what is not there appends
nothing, for the guard to refuse it in its words. A creation's copy of
the default bundle is issued by SQL after its append, mandates evolve
leaves out. A role's cap is its guard's alone, which judges a tenure as
the append inserts it, so two written at once wait on each other
([circle's
handlers](../../../apps/org/core/feats/circle/index.md#handlers)).

Expense's grafts are built the same way, the first of the grafts. Each
loads what the command names and the verdict date, a command on an
expense not there refused there in its guard's words; reads the command
as its own domain event, by the actor on the verdict date, and evolves
the graft's state by it; judges what evolve leaves by the graft's rules,
in the rule's words; and appends only the graft's own rows, changing a
feat only by calling its published write. Expense-file's attach and its
claim carrying a receipt load the expense and its receipts, store the
receipt by file's `storing`, evolve the link by `receipted` and append
it; expense-project's rebill loads the expense, its filing and the
project, evolves the filing by `rebilled` and appends it; and
expense-transaction's approval and reimbursement, once expense's own
handler has moved the expense, load the event's lines, the expense's
currency and its postings, record the entry by transaction's `record`,
evolve the link by `charged` or `paid` and append it. A receipt and a
filing are confluent, so their appends check no version, a filing the
last one winning; a posting's append is refused where another write
linked the expense's event since the load
([expense-file's](../../../apps/org/grafts/expense-file/index.md#handlers),
[expense-project's](../../../apps/org/grafts/expense-project/index.md#handlers)
and [expense-transaction's
handlers](../../../apps/org/grafts/expense-transaction/index.md#handlers)).
Core's circle-policy follows them, the first of core's grafts: its
granting and revoking, inside the motion feat's adoption and end, load
the policy's terms as the register holds them and what it and the
policy it replaces granted; make what the terms grant through the
circles' writes, which give a mandate its id, the replaced policy
withdrawn first, each copy and the mandate or the right after, the
graft holding no table of its own; and evolve what they loaded by
`granted` or `revoked`, read with the ids those writes return
([circle-policy's
handlers](../../../apps/org/core/grafts/circle-policy/index.md#handlers)).
Bill-transaction's approval and payment, invoice-transaction's issue,
payment and void, payslip-transaction's approval and payment and
returns-transaction's distribution post as expense-transaction's do:
once the feat's own handler has moved its record, each loads the
event's lines and the links its record's events posted, records the
entry by transaction's `record`, evolves the link by its own event and
appends it, refused where another write linked the event since the load
([bill-transaction's](../../../apps/org/grafts/bill-transaction/index.md#handlers),
[invoice-transaction's](../../../apps/org/grafts/invoice-transaction/index.md#handlers),
[payslip-transaction's](../../../apps/org/grafts/payslip-transaction/index.md#handlers)
and [returns-transaction's
handlers](../../../apps/org/grafts/returns-transaction/index.md#handlers)).
Account-membership-transaction's subscription, payment in, draw,
repayment and withdrawal each load the member's capital rows as evolve
holds them and the verdict date, open the capital account by account's
`holding` where it subscribes and record the entry by transaction's
`record`, evolve the rows by its own event and append what evolve made,
each amount loaded as whole minor units read through `whole`, never a
float; a subscription, a payment in, a repayment and a withdrawal are
refused where another write appended them since the load, and a draw
appends the row of the entry it has just recorded, which no other write
holds, so its append checks nothing; their rules
stay the guards', which read the amount the payload only commits to
from the row the write appended
([account-membership-transaction's
handlers](../../../apps/org/grafts/account-membership-transaction/index.md#handlers)).
Account-transaction's carry opens its accounts by account's `opening`
and records its entry by `record`, evolves the carry by `carried` and
judges what evolve made by its rules, against the entry the journal
holds; it appends nothing, holding no table
([account-transaction's
handlers](../../../apps/org/grafts/account-transaction/index.md#handlers)).
Account-membership-payslip-transaction's spread loads the member's plan
and withholdings as evolve holds them, evolves the plan by `spread` and
appends it, the last one winning; what a run's payment withholds its
`keeps` still records by SQL
([account-membership-payslip-transaction's
handlers](../../../apps/org/grafts/account-membership-payslip-transaction/index.md#handlers)).
Account-membership-returns-transaction's employ loads the member's
credit of the distribution, records the entry by `record`, evolves the
credit by `employed` and appends it, refused where another write
credited the part since the load, and adds the shares to what the
member holds by membership's `crediting`
([account-membership-returns-transaction's
handlers](../../../apps/org/grafts/account-membership-returns-transaction/index.md#handlers)).
The work grafts follow them. Project-task's filing and its task
made already in a project load the task, its filing and the verdict
date, evolve the filing by `filed` and append it, the task made first
by task's `creating`; project-timesheet's booking, once timesheet's
`logging` has logged the entry, loads the entry's booking, evolves it
by `booked` and appends it; payslip-timesheet's run, once payslip's
`generating` has prepared it, loads the minutes each payslip's member
worked, the run just prepared holding none yet, evolves them by
`timed` and appends them by payslip's `timing`, holding no table of its
own; and membership-task's assignment loads the task, its assignee and
the verdict date, evolves the assignee by `assigned`, judges it by
membership-task's rules and appends it, a task taken from its assignee
deleting its row. A filing and an assignment are confluent, the last
write winning, so neither append checks a version; a booking is made
once, as its entry is logged, its evolve refusing a second booking of
an entry as the booking's key does; and a run's minutes are appended in
payslip's generation, ordered on the power to prepare payroll, so they
settle in its order. A graft's trigger still judges what its append
writes, as a project archived or an assignee no longer active
([project-task's](../../../apps/org/grafts/project-task/index.md#handlers),
[project-timesheet's](../../../apps/org/grafts/project-timesheet/index.md#handlers),
[payslip-timesheet's](../../../apps/org/grafts/payslip-timesheet/index.md#handlers)
and [membership-task's
handlers](../../../apps/org/grafts/membership-task/index.md#handlers)).
So do the grafts linking contacts, invoices, projects and members.
Contact-invoice's link, contact-project's and invoice-project's each
load the record linked, its link and the verdict date, evolve the link
by `billed`, `commissioned` or `charged` and append it, confluent, the
trigger still refusing a contact that is no client or a record not
there. Membership-project's placing loads the project and its project
members, evolves them by `placed`, judges the project by its rules and
appends them whole, confluent too; its share loads the project,
claiming the id the share takes, evolves it by `shared` in the
project's currency and appends it, bounded on the budget, which the
trigger judges under the project's lock
([contact-invoice's](../../../apps/org/grafts/contact-invoice/index.md#handlers),
[contact-project's](../../../apps/org/grafts/contact-project/index.md#handlers),
[invoice-project's](../../../apps/org/grafts/invoice-project/index.md#handlers)
and [membership-project's
handlers](../../../apps/org/grafts/membership-project/index.md#handlers)).
Membership-motion follows them, the first of the governance grafts: a
change of core's circles a close carries out, once core's handler has
made it, loads the rows the motion's changes kept, evolves its payload
by `replaced` and appends the row evolve made, none where an earlier
change of the motion's kept it; its founding loads the rows it carries
and reads them as evolve reads a founding, refusing one that carries
none; and its application, proposal, put and close change the
membership and motion feats only by calling their published writes
([membership-motion's
handlers](../../../apps/org/grafts/membership-motion/index.md#handlers)).
Document-membership's marking a version read and
employment-membership's opening a candidacy follow them: each loads
what its rules read, decides by them, evolves its row by its own event
and appends it ([document-membership's
handlers](../../../apps/org/grafts/document-membership/index.md#handlers),
[employment-membership's](../../../apps/org/grafts/employment-membership/index.md#handlers));
document-motion and motion-returns have no command of their own, and
their reactions change a feat only by calling its published write.
Meeting's grafts follow them: document-meeting's minute and
meeting-motion's table run the meeting feat's own write, which loads,
evolves and appends the meeting, then evolve and append the graft's
own row, the minutes the first minute keeps and the motion an add
tables, and meeting-membership's mark and record load the member's
mark, decide by its rules, evolve it and append it
([document-meeting's
handlers](../../../apps/org/grafts/document-meeting/index.md#handlers),
[meeting-membership's](../../../apps/org/grafts/meeting-membership/index.md#handlers),
[meeting-motion's](../../../apps/org/grafts/meeting-motion/index.md#handlers)).

## Drivers

The drivers are every adapter to the outside, each behind a port:
storage, networks, agencies.

- **SQL**: all of a slice's SQL lives in its pg driver, its tables,
  views and row-level security, and the mapping between rows and state.
- **Rules**: the driver compiles each rule in `rules.ts` to SQL, a
  `CHECK` constraint or a guard, which the notary runs inside the
  write's transaction.
- **Append**: a notary transaction, in which the domain events are
  signed and logged and the next state written together, or not at
  all.
- **Databases**: each has its own folder, `pg/` on the server and
  `sqlite/` for an offline client later, each implementing the same
  port. The shell checks each view against the shape its api query
  declares.
- **Networks**: a network is reached through a port its feat declares,
  said as cella would do it itself, never as one provider's API: Peppol
  through `invoice`'s `AccessPoint`, which delivers an invoice in UBL as
  an access point of the coop's own does, its one driver today the
  suites' test access point and no build binding one
  ([delivery](../../../apps/org/feats/invoice/index.md#delivery)).
- **Agencies**: an agency's service has a driver behind the port that
  needs it, as California's tax agency's rate service does behind
  `invoice`'s `Rates`, called from a write's load, before its
  transaction, its answer kept in the entry so a fold never calls it
  ([sales tax](../../../apps/org/feats/invoice/index.md#sales-tax)), and
  as HMRC's Making Tax Digital API does behind `transaction`'s `Filing`,
  which files the UK's VAT return (`server/drivers/mtd/`, [the
  return](../../../apps/org/feats/transaction/index.md#vat-return)).

```sql
-- expense/server/drivers/pg/schema.sql
CREATE TABLE expense.expense (
  id text PRIMARY KEY, member text NOT NULL, total bigint NOT NULL,
  status text NOT NULL DEFAULT 'draft', submitted date, receipt text,
  version int NOT NULL DEFAULT 0
);
ALTER TABLE expense.expense ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense.expense FORCE ROW LEVEL SECURITY;
-- Compiled from rules.ts, needsReceipt: nothing past draft without a receipt.
ALTER TABLE expense.expense ADD CONSTRAINT needs_receipt
  CHECK (status = 'draft' OR receipt IS NOT NULL);
CREATE POLICY own ON expense.expense FOR SELECT USING (member = cella.reader());
-- Its writes are the notary's: the write policy every table gets, which lets a
-- row change only inside a notary transaction, is core's and left out here.
```

```ts
// expense/server/drivers/pg/queries.ts
export const expenses = (tx: Tx): Expenses => ({
  // The state and the version it was decided against, the load unlocked.
  load: async (id) => (await tx.query<Expense & { version: number }>(
    `SELECT id, member, total, status, submitted, receipt, version
       FROM expense.expense WHERE id = $1`, [id])).rows[0],
  // Applies only if no write moved the record since its load; else the
  // command is refused as stale, and nothing is appended.
  append: async (events, next, version) => {
    const moved = await tx.query(
      `UPDATE expense.expense SET status = $2, submitted = $3, version = version + 1
         WHERE id = $1 AND version = $4`,
      [next.id, next.status, next.submitted, version])
    if (moved.rowCount === 0) {
      return { reason: 'It changed since you opened it.', fix: 'Reload and try again.' }
    }
    return tx.append(events)
  },
  read: async () => (await tx.query<MineRow>(`SELECT * FROM expense.mine`)).rows,
})
```

## The server's api

The api is what the server offers, as abstract calls: commands, each a
shape and the handler it runs, and queries, each a shape alone, which
the driver implements. Every call is plural ([plural
calls](record-changes.md#plural-calls)). Each shell builds its transport from them:
remote functions in web, endpoints in rest, a schema in graphql,
subcommands in cli, tools in mcp, reference in docs, views in
analytics. So a new transport touches one shell, and the api names no
engine. Its importers map a file's rows to the slice's own commands,
so an import goes through the notary, and core's import engine parses,
maps columns, previews, dedupes and undoes a batch.

```ts
// expense/server/api/commands/submit.ts
// A command is a shape and the handler it runs. The shell passes the ports.
export const submit = command('expense:submit', submitInput, handle)

// expense/server/api/queries/mine.ts
// A query is its shape alone: the driver implements it, here as a view.
export const mine = query('expense:mine', v.array(mineRow))
```

## Hooks

A hook gets its state from context, or makes it and shares it with
everything below. Whichever component asks first owns it and its
children share it, so a page that wants one shared state asks at the
top. The layer exports only its `use*` hooks as values, and its state
classes only as types: a state class may sit in a module of its own,
exported for its hook to make it, and every module outside the layer
names it only by `import type`. Its methods are arrow fields, so a
component hands one on as a callback, `onclick={claim.add}`, and it
keeps its `this`; its constructor and its accessors are the class's
own. `ui-check` refuses a slice's hooks module exporting anything else,
a value import of anything but a `use*` hook from one, and a method
declared otherwise, by file and line.

```ts
// expense/client/hooks/ClaimState.svelte.ts
import { createContext } from 'svelte'
import { submit } from '$remote/expense' // generated by the web shell

class ClaimState {
  refused = $state<Refused[]>([])
  submit = async (expenses: Expense[]) => {
    const { refused } = await submit(expenses.map((e) => ({ expense: e.id })))
    this.refused = refused
  }
}
export type { ClaimState }
const [get, set, has] = createContext<ClaimState>()
export const useClaim = () => (has() ? get() : set(new ClaimState()))
```

## Components

A component is one of the slice's blocks, built from the UI kit, which
holds fields and lists. It draws state and styles nothing.

```svelte
<!-- expense/client/components/Status.svelte -->
<script lang="ts">
  import { Button } from '@cella/core/ui'
  import { useClaim } from '../hooks/ClaimState.svelte.ts'

  let { data }: { data: Expense } = $props()
  const claim = useClaim()
</script>

{#if data.status === 'draft'}
  <Button tone="primary" refused={claim.refused[0]?.fix}
    onclick={() => claim.submit([data])}>Submit</Button>
{/if}
```

## Immediate intent

A member's write is theirs the moment they make it: the screen takes
it at once, and the notary confirms or refuses it after. Every write a
slice makes goes through the kit's write path, `@cella/org-ui`'s
`WriteState`, which holds each element's intent:

| | |
|---|---|
| At once | The element shows the intended value as the write leaves. |
| Past 100 ms | The element is `aria-busy`, quietly pending. |
| Past 400 ms | Its pending state moves, unless the reader prefers reduced motion. |
| Never | A disabled page or form, or a spinner, while a write waits. |
| Refused or failed | The element returns to its last confirmed value and says why, in the guard's words. |
| Written again | The element posts one write at a time: a newer write supersedes any still waiting, which is never sent, so no stale request holds a slot of the server's; an answer to one superseded in flight is ignored. |
| Retried | A command names the state it sets, never a delta from the one before, so sending it twice is the same as once; a send that got no answer is sent once more, over REST under the same idempotency key ([rest](shells.md#rest)). |
| Left | While a write is under way the page asks before the tab is left, and a move inside the shell asks nothing, since the write goes on; a form's write on a record, a create and a drop a closed tab left in flight are kept in the browser and posted again under their idempotency key as their page mounts, a record's and a drop's only where the record or the card still reads as it was made over. |

The kit shows the intended value at once where the element holds a
value the write sets: a drawer's property and a setting. A form whose
write's result its slice decides, a Submit or an Approve, shows it at
once where its page predicts the write ([optimistic updates](shells.md#web)):
the browser makes the event the write's command would log and applies
it to the record shown with the slice's own `evolve`, the one replay
equality holds equal to its folds, never a second copy. The record
shows that result as the write leaves, marked unconfirmed, drawn as
intended and pending, until the server's settled entry replaces it as
the page reads the record again, so a prediction is never read as what the log holds; a write refused or
failed returns the record to the one last read and says why, by a mark
beside the form's button; but where that read is the one the write was
predicted over, which another's write may have moved past, the record
keeps what the write intended and is read again at once, tried again
where a read fails, and is drawn as read once a read lands, so a refusal
never draws a read the log has left behind. A record posts one write at a time. The
guard stays in SQL and decides: the browser predicts what a write
would leave, never whether it may be made. A verdict is never
predicted: a write whose guard judges what the browser cannot see, a
limit, a budget or a tally, as expense's approve, refuse and reimburse
and motion's close, is marked `verdict` on its label in its slice's
`models/commands.ts`, and its form is marked `verdict` too, which the
kit never predicts: its button is pending, at the kit's pace, and its
record drawn as read until the notary answers, then the entry it
settled, never a predicted Approved or Carried the notary may refuse.
Its slice's `intends` returns null for it, and `ui-check` refuses a
form posting a command its slice's models mark `verdict` that is not
marked so, and a form marked `verdict` posting none. Before a record's
page draws a verdict, the server judges that verdict's own guards for
the record: each write the page offers whose op a slice's `verdicts`
names, read from its labels (`verdicts` in `@cella/org-commands`), and
whose power the reader holds, is made as a dry run the notary judges
(`dry` with `judged` in `@cella/org-db`'s `Deps`): its load as the
reader, its state in a transaction `cella.rehearse` opens as the
session's device, read as the reader too, the item opened by
`cella.item` and judged by `cella.judge`, so
every guard registered for the op runs on what the write would leave,
as the notary runs them, then rolled back before any `cella.submit`,
nothing signed or appended. The page draws the write available, or
unavailable with the guard's reason and fix, the words the notary
refuses it with, as it draws a missing power: an approve beyond the
approver's budget for the month, a close before its deadline. Its
judgment comes apart from the powers', the page's `foreseen` beside its
`refused`, and holds of the record as read: while a write on the record
is under way, or the record it left is not yet read again, the kit sets
it aside (`asRead` in `RecordState`), since no reading judged the record
the page then predicts. What it found never stands in for the notary's
answer: pressed, a verdict is pending until the notary answers, judging
it again on the state then. A slice's conformance test holds the check
equal to the notary over generated states, each verdict of the slice
made first as the judged dry run and then signed and submitted on a
record alike: expense's approve, refuse and reimburse over each status,
claimant, approver's limit and enabling, and motion's close over each
deadline, close, consulted circle and seat, applied by both or refused
by both in the same reason and fix. REST's read of an item, in the one
transaction its caller holds, judges no verdict. A
check that reaches `cella.judge` holds the head's lock for its few
milliseconds, as a write does, and one its handler refuses first takes
none; the reactions to a verdict, its effects, are not judged before
it, and a collection's menus judge a verdict's power alone. Expense's, bill's, membership's, invoice's, timesheet's, task's, motion's, payslip's, project's, account's, contact's, document's, returns', meeting's and core person's forms are built
so, each by its own evolve (L4); the log keeps a personal value only as
its commitment, so a person's rename shows the name its form sends
where evolve sets it. A graft's form shows its result by the evolve of
each slice its write changes, applied to the part of the record that
slice's page shows, never a second copy: the kit's extension
(`extend(collection, added)`) carries a graft's own `intends` beside
its owner's, over the graft's own data on the record, and a write is
predicted on one part, the first whose page predicts it. The finance
grafts' forms are built so: invoice-project's charge, expense-project's
filing, account-membership-transaction's repayment and
account-membership-payslip-transaction's spread by the graft's own
evolve; invoice-transaction's void and returns-transaction's
distribution, each the extended feat's own command, which the graft's
handler wraps with its posting, by that feat's page and evolve, the
entry the posting makes, numbered by the server, showing once it
settles. A spread's instalment, which the server works out and the log
keeps only as its commitment, shows once it settles too. The
governance grafts' forms are built so as well: document-membership's
reading and meeting-membership's marks, a member's own and those the
minutes' keeper records, the quorum counted again with them, by the
graft's own evolve; motion-returns' approval, returns' own command, by
returns' page and evolve, the parts it fixes, which the server works
out, showing once it settles. The work grafts' are built so too:
membership-project's project members, a project's lead and the rest,
picked in its People property's popover, by the graft's own evolve, the
property and the popover showing them at once. A block that posts a write by
its own script, not by a form, as the popover's picks are, posts it
through the record as a form does (the kit's `useIntend`), so a write
its page predicts shows at once there too. project-task's filing of a
task is a property, which the kit shows at once. A create predicts nothing: the record
it makes no page shows before it stands, as long as the server numbers
it ([commands](commands.md)), so employment's, file's, import's and report's
forms, core field's Define, meeting's agenda item,
invoice-transaction's payment, expense-file's claim and receipt,
account-membership-transaction's payment in and draw, document-meeting's
minutes begun, a document the server makes, meeting-motion's tabling,
an agenda item, and a motion proposed on a circle's or a mandate's
page or by employment-membership-motion's or membership-motion's
forms, an admission, a membership's fate, an
application or a seat, and project-task's new task, project-timesheet's
time, membership-project's share and employment-project-timesheet's
week, each a create, show once they settle, as a New form does. A stance is a create too, a vote its receipt numbers, whose
tally the database counts (`motion.passes`), so it shows once it
settles. A write whose element holds
the value it sets, a drawer's property, a custom field's value among
them, or a setting, as a circle's features, terms, roles and rules
and the coop's particulars on membership-motion's settings pages are,
shows it at once through the kit and needs no `intends`. A form on a
record's page marks its create `creates`, which the kit sends behind
the record's predicted writes without asking the page, and `ui-check`
refuses any other form a slice draws there whose write no page
predicts: neither the page's own `intends`, nor that of the extension
drawing it, nor, where it posts the page owner's own command, the
owner page's, naming the slice, the form and the evolve to predict it
by, in every slice.

Under 100 ms a write looks instant, and a pending state that flashes
for a moment reads as a fault; past 400 ms a still element looks
stuck. The thresholds are the kit's, in its `models/intent.ts`, so
every slice keeps the same pace. The rule is inspired by
[immediate intent](https://romshark.github.io/ux-immediate-intent/);
in cella's terms, the log has the last word, so the screen may run
ahead of it but never hides what it decides.

## The client's api

The client's api is what the shell mounts and other slices reach:
views and plugs.

- **Views** follow core's specs, card, collection, page and dashboard,
  so the shell mounts and renders every feat's views the same way. Each
  spec is a constructor in `@cella/org-ui` (`models/view.ts`) that
  returns a typed handle: `collection('<name>', view)`, the rows a feat
  owns, its columns, its New form and its look; `page(collection,
  page)`, one of its items; `card(collection, fields)`, the fields a
  row shows as a board's or a gallery's card; and `dashboard(collection,
  views)`, the views over its rows offered as tabs before the viewer's
  own. A page, a card and a dashboard name their collection by its
  handle, never by a string. A slice's `client/api/views` exports its
  handles as `views`, and the registry mounts them by spec
  (`mounted`), into the same `App` the shell renders, refusing a
  page, a card or a dashboard of a collection the slice does not
  declare, a collection declared twice and a second page, card or
  dashboard of one. No spec holds a collection of another's that a
  slice extends: a slice extends one by its handle, `extend(collection,
  added)`, imported from its owner's `./bindings`, never by its name,
  and exports its extensions as a list beside its views, `extensions`,
  which the registry mounts with them, refusing a second extension of
  one collection, as timesheet's extension of core's people; and so are
  its settings pages, `settings`, as core person's Account. Every
  feat's views are declared so; a feat that owns no collection, as
  membership and employment, exports no handle and its extensions
  beside. A graft owns no collection and exports only what it extends,
  `mounted(<name>, [], extensions)`, an `App` holding no collections;
  only `mounted` builds an `App`'s collections and what it extends,
  and `cella check feats` refuses a client app that builds either by
  hand. A feat whose collections others extend or list declares their
  handles in its bindings layer, `client/api/collections.ts`, inside
  the app layer, so its `./bindings` exports them and its views, and
  its parts, as `meeting/circles`, import them; a column names the
  collection its value's record is of by its handle's name, `record:
  projects.name`, never a string.
- **Plugs** are what the feat offers, typed in core's types and its
  own, never naming a peer. A feat may plug straight into core's
  sockets; a plugin or a graft ties it to another feat's. A plug for a
  socket it never names is an offer, `offer(component, label)` in
  `@cella/org-ui` (`models/plugins.ts`), which its `./bindings` exports
  and a plugin or a graft ties to the host's socket, `plug(socket,
  offer)`, as timesheet offers `hoursFor` and `timesheet-employment`
  ties it to employment's `panels`. A core feat's offer is every
  feat's to draw where its records need it, as core is every feat's to
  reach: blob offers its attachments block, `attachments`, and field its
  form defining a field, `define`, each drawn by the feat's own component
  as its `offer`.
- **Private**: another slice imports a view only as a typed handle for
  the shell to render, a component only as a plug, and a socket as
  itself; components and hooks stay private. `cella check feats`
  refuses an import of any other export of a feat's bindings, naming
  the plug or handle to import instead ([III.
  Layering](axioms.md#iii-layering)).

```ts
// expense/client/api/views/index.ts, in outline
const expenses = collection<Expense>('expenses', { title: 'Expenses', columns, create: Capture })
const expensePage = page<Expense>(expenses, { eyebrow: 'Expense', actions: Status, tabs })
const expenseCard = card(expenses, ['member', 'total', 'day'])
export const views: ViewHandle[] = [expenses, expensePage, expenseCard]

// expense/client/api/plugs/index.ts
// A Claims tab on core's person page, listing that person's claims.
export const plugs = [plug(personTabs, ClaimsTab, { label: 'Claims' })]
```

## The shell, in layers

The shell serves the api as calls, builds each call's ports from the
slice's drivers on a notary transaction, and fits plugs into sockets.
It is core's code, and no slice's layer.

```ts
// core/shells/web/index.ts, in outline
for (const [name, call] of Object.entries(api)) serve(`/call/${name}`, call)
const answer = await notary.transaction(tx => call(input, ports(tx, today())))
for (const p of plugs) sockets.get(p.socket)?.push(p.component)
```
