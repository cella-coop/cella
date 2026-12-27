+++
title = "How we get there"
updated = 2026-12-28
+++

# How we get there

## Migration

The design numbers 44 steps. Each ships on its own with `cella check`
passing, and schemas, migrations and names stay as they are. Grouped,
with where each stands:

| Steps | What moves | Where it stands |
|---|---|---|
| 1–2 | Faces with filing; the people split from membership | the split on main: the people are core's person, and membership stays a feat of the app whose rows name them ([people are core](feats.md#people-are-core)) |
| 3–5 | Core gains `core/feats/` and `core/grafts/`; feats flatten to `feats/<feat>/`; `feat.toml` gains category and requirements | on main |
| 6–8 | Activation; install by motion; building is installing, each coop's shell built from its `app.toml` | on main: install by motion, and the shell built from `app.toml` by `cella registry`; not yet: each coop built on its own server ([Composition](axioms.md#iv-composition)) |
| 9, 20 | Core's embed socket; the reference index | both on main ([embeds](shells.md#embeds), [references](feats.md#references)); sheet and deck, with their plugs, not yet |
| 10–15, 19, 27–28 | Plugins and their generated barrels, the registry's effects, custom fields, public contracts, attachments, posting | on main: the registry wiring a plugin's effects and plugs, and the checks that keep `plugins/` memoryless ([how a plugin acts](plugins.md#how-a-plugin-acts)), and public contracts' fingerprints (`cella check public`); attachments, core's blob and its socket ([attachments](plugins.md#attachments)), and custom fields, core's field store and engine and task's socket ([custom fields](plugins.md#custom-fields)); and the first plugin, `timesheet-employment`, with its generated barrels, `@cella/plugin/<owner>-<host>`, which `cella registry` writes ([plugins](plugins.md)), and a plugin along a requirement edge running in its host's transaction ([when a plugin acts](plugins.md#when-a-plugin-acts)); posting stays with the grafts ([posting](plugins.md#posting)) |
| 16–18, 30 | The rule builder, the SQL compiler, conformance, lifecycles | on main: the builder and its SQL compiler, the conformance suite and `cella test conformance`, and every slice's guards from rules ([guards from rules](record-changes.md#guards-from-rules)), and lifecycles: every status a command moves declared as one, bill's, expense's, membership's and meeting's, its SQL held to it by conformance ([lifecycles](record-changes.md#lifecycles)) |
| 21–22 | Plural calls; domain event versions | on main: the notary logs a call of several items as one entry, signed once, every slice's calls take and return arrays, core's feats and grafts, feats and grafts, and the web shell's transports answer them ([plural calls](record-changes.md#plural-calls)); and every domain event carries a version, frozen once written and stamped on its entry ([domain events over time](record-changes.md#domain-events-over-time)) |
| 23–26, 29 | The pipeline, upgrade policy, support mandates, one `cella`, a scaffold | on main: one `cella`, developer commands in a developer build alone ([the cli shell](cli-shell.md)), and support mandates, granted and ended by motion ([who may run it](shells.md#who-may-run-it)); not yet: the pipeline, upgrade policy and a scaffold ([operations](shells.md#operations)) |
| 31–34 | Agents, human-only commands, the mcp shell, the agent feat | on main: an agent as a core person of kind `agent`, with its operator, bounded by it and named in its entries; human-only commands as the coop's rules, adopted by motion, which the notary holds against an agent ([human-only commands](agents.md#human-only-commands)); the agent's mandate, which its operator grants and revokes and the agent renews by its own key ([every agent has an operator](agents.md#every-agent-has-an-operator)); the agent's device, which its operator enrols and revokes by a signed write; the write that brings an agent in, `circle-person:agent:add`, by whoever would answer for its operator ([bringing an agent in](../../../apps/org/core/grafts/circle-person/index.md#bringing-an-agent-in)); and the mcp shell over stdio, `cella mcp`, signing by the agent's own key, which the operating system's keystore keeps, its scenario bringing its agent in by that write and folding row for row ([MCP](shells.md#mcp)); not yet: a template a new coop adopts them from, and the agent feat ([agents](agents.md)) |
| 35 | Meeting becomes event, in office, its grafts renamed | not yet: `meeting` and its grafts keep today's names |
| 36–44 | Currency, jurisdictions, i18n, language and formats, Spain, foreign currencies, several jurisdictions, standards, shaken at install | not yet, in the order of [locales](locales.md); foreign currencies and several jurisdictions later |
| later | Rules a coop adopts by motion written in CEL, sharing the builder's evaluator, compiler and conformance | *proposed* |

## Layers and state

A second track beside the steps. One feat goes end to end first,
expense, gated by replay equality: the new evolve over the existing log
must match the database. Then feat by feat.

| Step | What moves | Gate |
|---|---|---|
| L1. Layers | a feat's code into `client/`, `server/` and `shared/` | `feat-check` on layers |
| L2. Ports and drivers | every SQL call behind a port, in `server/drivers/pg` | the feat's tests pass |
| L3. Rules | today's SQL guards into `rules.ts`, compiled back to the same SQL | conformance |
| L4. Evolve | today's SQL folds into evolve in `shared/models` | replay equality |
| L5. Plural calls | every command and query takes and returns arrays | calls take and return arrays |
| L6. Shells | the shells generate each transport from the api, and hand-written routes go | `ui-check` refuses a route's own load |
| L7. Read path | a graft's reads of the feats it joins move to their published queries, and its guards' to their guard queries ([permission propagation](grafts.md#permission-propagation)) | `sql-check` refuses a graft's read of a joined feat's table |

L1 to L3 are done for expense: its package is laid out ([laid
out](package.md#laid-out)), its SQL behind its ports ([ports and drivers, laid
out](package.md#ports-and-drivers-laid-out)), and its guards written as rules
([the builder, built](record-changes.md#the-builder-built)). L4 is done for its live
write: its handlers load, decide, evolve and append
([handlers](code.md#handlers)), and replay equality holds that evolve equal to
its folds in every e2e scenario folded and its slice test ([replay
equality](#replay-equality)); task's, project's, timesheet's, bill's,
invoice's, payslip's, account's, file's, import's, transaction's,
motion's, contact's, employment's, report's, document's,
membership's and meeting's evolves make their live writes too, their handlers loading,
evolving and appending as expense's do, and so do core's field's, blob's
and person's, the first of core's feats to, and returns' evolve makes its
terms' adoption and its distributions' drafts, approvals and
distributions, its handlers loading, evolving and appending as
account's and payslip's do, and circle's evolve makes every write of
circle's, from a circle's creation to its saved views, its handlers
loading, evolving and appending as expense's do; and
core's policy's evolve is held so too, its register made from the
adoptions and ends a passed motion's write carries, since policy
registers no command of its own; and expense-file's, expense-project's
and expense-transaction's evolves, the first of the grafts', and
bill-transaction's, invoice-transaction's, payslip-transaction's,
returns-transaction's, account-transaction's,
account-membership-transaction's, account-membership-payslip-transaction's
and account-membership-returns-transaction's make their live writes too, their handlers loading, evolving and appending as
expense's do, and so does core's circle-policy's, the first of core's
grafts', its mandates and copies made from the adoptions and ends a
motion's write carries; and so do the work grafts', project-task's,
project-timesheet's, payslip-timesheet's, membership-task's,
contact-invoice's, contact-project's, invoice-project's and
membership-project's; and so does membership-motion's, the first of
the governance grafts', what each change a motion carries out
replaced, and document-membership's and employment-membership's, the
readings and candidacies they make, while document-motion's and
motion-returns' are held equal to the views they publish; and so do
meeting's grafts', document-meeting's, meeting-membership's and
meeting-motion's, the minutes, marks and tablings they make, so that
every slice makes its live write by evolve. L4 is done once `cella fold` calls a slice's evolve, a later
change whose design is *proposed* ([evolve as the replay's
engine](#evolve-as-the-replays-engine)); until then the folds stay the
replay's engine. L5 is done for it, as for every slice: its commands
and queries take and return arrays, each command declaring `atomic`
([plural calls](record-changes.md#plural-calls)), which `cella check feats` holds. L6 is
begun for it: the web shell serves its commands and queries from its
api through the routes every slice's are served by, with no route of
its own, and its transports answer a plural call ([plural
calls](record-changes.md#plural-calls)); and the cli shell runs them as user commands,
`cella <slice> <call>` from the scope's description ([user
commands](shells.md#user-commands)). L1
to L3 are done for bill too: its package is
laid out ([laid out](package.md#laid-out)), its SQL behind its ports ([ports and
drivers, laid out](package.md#ports-and-drivers-laid-out)), and its guards written
as rules its conformance test holds equal to the SQL ([the builder,
built](record-changes.md#the-builder-built)). They are done for task, invoice,
timesheet, membership, payslip, contact, account, document, employment,
import, file, project, motion, report, returns, transaction and meeting
too, each held the same way: every feat's code sits in its layers at its
own folder, its SQL in its pg driver. L7 is held by
`sql-check` and done for every graft, employment-project-timesheet,
membership-payslip, motion's six, account-motion, document-motion,
employment-membership-motion, membership-motion and
motion-returns, the document and meeting grafts, document-meeting,
document-membership, meeting-membership and meeting-motion, project's
and task's, contact-project, expense-invoice-project-timesheet,
membership-project, membership-task and project-task, the timesheet
and payslip grafts, employment-payslip, employment-timesheet,
membership-timesheet and payslip-timesheet, the posting grafts
bill-transaction, expense-transaction, invoice-transaction,
payslip-transaction and returns-transaction, the pairs account-returns,
contact-invoice, expense-file and expense-membership, the membership
pairs account-membership, account-membership-returns and
employment-membership, account-transaction, the capital triples
account-membership-transaction and
account-membership-returns-transaction, whose analytical contracts read
the journal and the chart through transaction's and account's, and the
capital quad account-membership-payslip-transaction, and expense-project
and project-timesheet, whose shared totals are counted views of their
contracts read through the port, which read no table of a feat they
join, only what it publishes; invoice-project, whose `invoiced` is a
view of its contract reading invoice's; and payslip-returns and
returns-timesheet, whose shares before an approval are releases by
right, functions that read returns' published query as their owner and
filter. No graft reads a table of a feat it joins, and `sql-check`
refuses one that does, with no list of exceptions
([permission propagation](grafts.md#permission-propagation)).

### Replay equality

Expense's model, `shared/models/expense.ts`, reads each settled entry
of its actions as a domain event (`event`): a claim captured, submitted,
approved, refused or reimbursed. As its folds read the entry, a claim's
day is the one its payload names and every later event's the entry's
date, a decision's decider is the entry's actor, and a claim's label and
receipt are the commitments the log keeps. `evolve`
applies an event to the expense before it, a claim to none, and refuses,
as the fold does, a claim whose figures do not make its total; it
refuses too an event on an expense that is not there, which the fold
would pass over. `replay` evolves a log's entries in order from the
rows its founding carried. An expense's body is the body's to fold
([personal bodies](../../../apps/org/core/libs/body/index.md#personal-bodies)),
and evolve leaves it out.

Replay equality is the gate. `evolved` (`_e2e/fold.ts`) replays a
scenario's log as a fold reads it (expense's `logged`): a call's entry
item by item, in the call's order, each applied item an event of its
own under the entry's number, date and actor, and a refused one none.
It compares each expense, row for row, with
`expense.expense` in the database `cella fold` made of it: every column
but the body, a personal one as the fold writes it, `redacted` where a
commitment stands and null where none does; and every commitment the
fold applied, by its field, subject and entry, but those an erasure
took. It replays bills, memberships and invoices too, each by its own
evolve from the rows the founding carried, and compares each bill with
`bill.bill`, each membership with `membership.member` and each invoice
with `invoice.invoice`, every column but a bill's and an invoice's body
and a membership's and an invoice's circle, an invoice's name and address billed and reason
as the fold writes them and their commitments as the fold applied
them, and a
member's shares, those `returns:part:employ` credits among them (its
fold calls `membership.fold_credit`), which membership's evolve applies
as `credited`, handed by account-membership-returns-transaction's own
key. It replays meetings too, by meeting's evolve from the meetings and
agenda items the founding carried, and compares each meeting with
`meeting.meeting`, every column but its body, and each item of its
agenda with `meeting.item`, its presenter as the fold writes it and its
commitment as the fold applied it, an erasure taking it from both. It
replays expense's
grafts too, each by its own evolve from the rows the founding carried:
the receipts expense-file attached, by a claim carrying one and by an
attach, comparing each with `expense_file.receipt`; the filings
expense-project made, the last of an expense's winning, comparing each
with `expense_project.rebill`; and the entries expense-transaction
linked to an expense's approval and reimbursement, comparing each with
`expense_transaction.posting`; and the entries bill-transaction linked
to a bill's approval and payment, invoice-transaction to an invoice's
issue, payments and void, payslip-transaction to a run's accrual and
payment and returns-transaction to a distribution, comparing each with
`bill_transaction.posting`, `invoice_transaction.posting`,
`payslip_transaction.posting` and `returns_transaction.distribution`;
and a member's capital account-membership-transaction made, by a
subscription, a payment in from the bank, a draw, a repayment and a
withdrawal, comparing each with
`account_membership_transaction.subscription`, `paid` where it came
from the bank, `draw`, `repayment` and `withdrawal`, a payment in's or a
draw's amount and a subscription's cancelled part by the commitments the
fold applied, a payment withheld from pay left out as
account-membership-payslip-transaction's to evolve; and the carries
account-transaction made, each entry carried over in the journal on its
date and each account it opened in the chart, of its class's kind; and
the plans and withholdings account-membership-payslip-transaction made,
by a spread and a run's payment, comparing each with
`account_membership_payslip_transaction.plan`, `withheld` and
`account_membership_transaction.paid` where it came through pay, an
instalment and what a month withheld and paid in by the commitments the
fold applied; and the credits account-membership-returns-transaction
made, by employing a part of the work share, comparing each with
`account_membership_returns_transaction.credit`, its shares and amount
by the commitments the fold applied;
every column but each one's circle. It
replays the work grafts too, each by its own evolve from the rows the
founding carried: the tasks project-task filed, by a filing and by a
task made in a project, comparing each with `project_task.filing`; the
entries project-timesheet booked to a project as they were logged,
comparing each with `project_timesheet.booking`; and the tasks
membership-task assigned, a task taken from its assignee leaving none,
comparing each with `membership_task.assignment`; every column but each
one's circle; and the minutes payslip-timesheet timed each payslip by,
from the payslips the founding carried and each run's preparation,
comparing their commitments with those the fold applied to
`payslip.payslip.minutes`, an erasure of a member's payroll taking them
from both; and the links of contacts, invoices, projects and members,
each by its own evolve from the rows the founding carried: the
invoices contact-invoice billed to a contact, comparing each with
`contact_invoice.billing`; the projects contact-project linked to the
contact each is for, comparing each with `contact_project.commission`;
the invoices invoice-project charged to a project, comparing each with
`invoice_project.charge`; and the budget shares and project
members membership-project granted and placed, comparing them with
`membership_project.share` and the running tenures of its project lead
and project member roles held for each project; every column but each
share's circle.
 It replays membership-motion too,
from the rows the founding carried: what
the first change of a motion's to each circle's or role's group, item
or feature replaced, comparing each with `membership_motion.replaced`,
every column but its circle, the motion's ([membership-motion's
evolve](../../../apps/org/grafts/membership-motion/index.md#evolve)). It
replays the other governance grafts too, each from the rows the
founding carried: the readings document-membership marked, comparing
each with `document_membership.reading`, and the candidacies
employment-membership opened, comparing each with
`employment_membership.candidacy`, every column but each one's circle;
and the actions to adopt a version and to approve a distribution each
proposal carries, comparing them with `document_motion.adoption` and
`motion_returns.approval` by each motion's and record's count, since
the views name no action's place. It replays meeting's grafts too,
each from the rows the founding carried: the minutes document-meeting
kept, by the minute whose entry carries their creation, comparing each
with `document_meeting.minutes`; the marks meeting-membership made, by
a mark and a record, the last winning, comparing each with
`meeting_membership.attendance`; and the motions meeting-motion tabled,
by an add naming one, comparing each with `meeting_motion.tabled`;
every column but each one's circle. It
replays core's circle-policy too, from the mandates and copies the
founding carried and each adoption and end a motion's write carries,
handed each policy's terms from the action of the motion that carried
it: the mandates a policy granted, comparing each with `circle.mandate`
where a policy granted it, every column but its parent, cap and
currency; and its rights, open books' values, publications,
particulars and settings, comparing each with `circle.right`,
`circle.disclosure`, `circle.publication`, `circle.particulars` and
`circle.setting_value` by its policy and its days, every value the
register types left out ([circle-policy's
evolve](../../../apps/org/core/grafts/circle-policy/index.md#evolve)). It replays tasks
too, from the rows the founding carried, and compares each with
`task.task`, every column but its body and its circle, its title as the
fold writes it and its commitment as the fold applied it. It replays
timesheets too, from the rows the founding carried, and compares each
entry with `timesheet.entry`, every column but its body, its minutes as
the fold writes them and their commitments as the fold applied them,
and each month with `timesheet.period`. It replays
payslip runs too, from the runs and payslips the founding carried, and
compares each with `payslip.run`, every column but its circle, and
its payslips with `payslip.payslip`, every column but a payslip's
circle, body and minutes, its figures as the fold writes them and their commitments as
the fold applied them; and contacts,
comparing each with `contact.contact`, every column but its body and
its circle, its name, email, phone and address as the fold writes them
and every commitment the fold applied to them, a value replaced too;
and documents, from the rows the founding carried and the creations a
meeting's minutes carry, comparing each table of `document.*` with what
evolve holds, every column but a version's canonical form, hash and
plain text, which the database computes from its snapshot, and every
commitment the fold applied to a comment's text; and projects, from
the projects and milestones the founding carried, comparing each with
`project.project`, every column but its body, its budget in minor
units, and its milestones with `project.milestone`; and workers, comparing
each with `employment.worker`, every column but its circle, its name as
the fold writes it and its commitment as the fold applied it; and
motions, from the rows the founding carried and the motions
membership's applications put, comparing `motion.motion`,
`motion.action`, `motion.vote` and `motion.message` with what evolve
holds, every column but a message's mentions and links, which the table
generates, and every commitment the fold applied to a title, a text, a
message or a stance, leaving out the roll, those counted and the
procedures, which core's seats, the counts and the policy register fix; and the
chart, the periods and the terms, the accounts a graft's write opens
through account's folds among them, comparing each with
`account.account`, `account.period` and `account.terms`, every column
but each one's body and circle and the values terms copy from their
rule, a capital account's label as the fold writes it and its
commitment as the fold applied it; and the terms, distributions,
shares and parts of a surplus, comparing each with `returns.terms`,
`returns.distribution`, `returns.share` and `returns.part`, every
column but each one's body and circle, the values terms copy from
their rule and a distribution's basis, which they make, and a part's
quantity and amount as the fold writes them and their commitments as
the fold applied them; and the journal, from the entries, lines and counter the founding carried and the postings a graft's writes carry, comparing `transaction.entry`, `transaction.line` and `transaction.journal` with what evolve holds, every column but an entry's receipt, which its fold reads from the log, body and circle, and every commitment the fold applied to a person's figure; and the files, from the files the founding carried and the stores an attaching graft's writes carry, comparing each with `file.file`, every column but its hash, which the database computes from its bytes, its circle and its body, its bytes by their md5, a personal file's name and bytes as the fold writes them and their commitments as the fold applied them; and the runs of each import, from the runs the founding carried and each import recorded, comparing each with `import.run`, every column but its body and circle, its lines at every depth; and the members' own reports, from the reports the founding carried and each save, comparing each with `report.report`, every column but its body and circle, its definition as JSON whose keys the fold orders; and core's fields and their fills, from the rows the founding carried and each define and fill, comparing `field.field` and `field.value` with what evolve holds, every column, a fill's value as JSON whose keys the fold orders; and core's blobs and attachments, from the rows the founding carried, each attach and each store a host's write hands `blob.fold_storing`, comparing `blob.blob` and `blob.attachment` with what evolve holds, every column but a blob's hash, its bytes by their md5, a personal blob's name and bytes as the fold writes them and their commitments as the fold applied them; and core's people and their devices, from the rows the founding carried, each profile, enrolment and revocation, and the person a feat's write enters and the first device it enrols, which its entry hands person's folds and person's evolve reads by person's own keys, comparing `person.person` and `person.device` with what evolve holds, every column but each one's circle, which circle-person's default sets, a personal value as the fold writes it and its commitments as the fold applied them, an erasure taking them from both; and core's circles, from the circles, roles, seats, layout, features, installs and views the founding carried, the members an admission seats and each show, hide, enable, icon, install, retire and save, comparing `circle.circle`, `circle.role`, `circle.member`, `circle.tenure`, `circle.feature_group`, `circle.feature`, `circle.known`, `circle.shown`, `circle.hidden`, `circle.enabled_feature`, `circle.installed_feat` and `circle.view` with what evolve holds, a view's spec as JSON whose keys the fold orders ([circle's folds](../../../apps/org/core/feats/circle/index.md#folds)); and core's policy register, from the policies, wordings and values the founding carried and each adoption and end a passed motion's write hands the register, which policy's evolve reads by policy's own keys, an adoption's terms from the action of the motion that carried it, comparing `policy.policy`, `policy.wording` and `policy.value` with what evolve holds, every column, a hash as hex and a value as JSON. `cella test e2e`
runs it after it folds each scenario (`_e2e/replayed.ts`), so every
scenario folded fails where its log evolves to other expenses, bills,
circles, roles, seats, layouts, features, installs, views, memberships, tasks, invoices, timesheets, payslip runs, contacts, documents, projects, workers, motions, accounts, distributions, journal entries, files, imports, reports, fields, fills, blobs, attachments, people, devices, policies, receipts, rebills, postings, mandates, copies, a finance graft's links from an entry to what it posted, a member's capital, the carries, a plan of instalments, what a run withheld, a part's credit, filings, bookings, assignments, timed minutes, billings, commissions, charges, budget shares or project members than it folds to, naming each difference; the
fold and finance scenarios call it too, the year asserting it evolves
expenses, and expense's slice test folds a fixture log by the SQL folds
and replays it by evolve, and compares the two the same way.

Expense's evolve makes its live write: its handlers load, decide, evolve
and append ([handlers](code.md#handlers)), and its guards judge what the append
leaves. Its SQL folds stay the replay's engine: `cella fold` runs them,
and no production replay runs evolve yet. Replay equality holds the two
equal over every scenario's log, the log its live writes made, so a
write evolve made folds back to the state it wrote. In the browser the
same evolve predicts what an expense's form will leave ([immediate
intent](code.md#immediate-intent)), which the server's settled entry replaces.
Task's evolve makes its live write the same way, its create, move,
completion and change, and project's its creation, milestones,
completions, budget, archive and icon, and timesheet's its log,
correction, submission and approval, and account's its periods, terms,
freezes and the accounts a graft opens, and file's its upload and a
graft's store, and import's its record of a run, and transaction's its
post, payment, correction and every graft's posting, and motion's its
proposal, stance, message, close, adoption and end, and contact's its
add, update, archive and erasure, and employment's its hire, and
report's its save, and core's field's its define and fill, and core's blob's its store and attach, and core's person's its profile, erasure, enrolment and revocation and the person and first device a feat's write enters and enrols, and circle's every write, a circle's creation,
amendment and icon, its layout's arrangement, a circle's rows of it
and its features, the coop's installs and retirements, a view's save,
a role's making and amending and a seat's adding and removal, a
person's or a role's, the seat a graft makes inside an admission among
them, and expense-file's its receipts attached, expense-project's its
filings and expense-transaction's the postings it links, the first of
the grafts to, and bill-transaction's, invoice-transaction's,
payslip-transaction's and returns-transaction's the postings they link,
account-membership-transaction's a member's subscription, payments in,
draws, repayments and withdrawal, account-transaction's its carries,
account-membership-payslip-transaction's a member's plan, and
account-membership-returns-transaction's the credits it employs, and the work grafts': project-task's its filings,
project-timesheet's its bookings, payslip-timesheet's a run's minutes
and membership-task's its assignments, and the grafts linking contacts,
invoices, projects and members: contact-invoice's, contact-project's and
invoice-project's their links, and membership-project's its project
members and budget shares; and membership-motion's what each change a motion
carries out replaced, and its founding, and document-membership's its
readings and employment-membership's its candidacies, and so do
document's, membership's and meeting's, and meeting's grafts' the
minutes, marks and tablings they make.

Once `cella fold` calls each slice's evolve, as [evolve as the replay's
engine](#evolve-as-the-replays-engine) proposes, a slice's folds retire
with its move, and replay equality is the compare every scenario
already runs: the live database against its fold, both made by the
slice's evolve, through the handler's append and the replay's put.

### Evolve as the replay's engine

*proposed*: how `cella fold` applies each entry by its slices' evolves
in place of their SQL folds, the part of L4 left once every live write
evolves. It is not ruled, and nothing is built on it until the operator
rules it; its build changes are planned then. Where it forks it lays
out the ways and recommends one, and the operator picks.

**What the folds do today.** `cella fold` of Lanterne's year, the `fold`
scenario's log, measured on the box on 17 Dec 2026 under the other
lanes' load, a load average of 14 to 28 on its sixteen cores: 371
entries, the founding and the year's plural calls, making the 55 280
records replay equality counts. Its fold loop, every write folded by
`cella.fold_log` and every checkpoint hashed, took 3.2 seconds, the 115
entries a second `cella fold` reports, each entry a call of many items,
far heavier than the scale tier's, and a checkpoint 20.0 ms; the whole
command took 5.4 seconds, the fold's database made and migrated, the log
copied into it and verified once folded. The fold's sessions peaked at
276.1 MB beside the shared buffers, the peak one write of many items
reaches, and `cella fold` itself at 7.2 MB. The same log replayed by
every slice's evolve in memory, read, evolved and compared with the fold
row for row, took 2.6 seconds (`replayed.ts`), less than the fold loop's
writes alone, so evolve itself costs little beside them. The bound the engine keeps is the scale tier's at
about ten million entries ([tests](sql.md#tests)): at least 1 300 entries a
second, its sessions' peak at the end within 64 MB of their peak a
tenth of the way, the engine's own process held the same, and a
re-fold from the latest checkpoint within thirty seconds.

**What an evolve needs.** Every evolve is a pure function of the state
before and one event, in one of two shapes: of a record, as expense's,
bill's and task's, `evolve(s | null, e)`; or of the slice, as the
journal's, circle's, file's and every graft's, `evolve(before, e)` over
what the event touches. The live write already loads only that part
through its slice's port, as transaction's load reads the entry a
correction names and the journal's counter, evolves it and appends the
difference ([handlers](code.md#handlers)). The replay needs the same three, its
event read from the entry (`event`, then `upcast`) rather than made by
decide.

**Where it runs.** Three ways:

1. **A process beside the database**, recommended. A Node process that
   `cella fold` starts once and keeps for the whole fold reads the
   copied log a write at a time and applies each applied item, in
   `cella.folds_of`'s order, by each owner's SQL fold where the owner
   still has one, and otherwise by its evolve: it reads the event,
   upcasts it, loads what it touches through the slice's replay port, a
   name this design coins, evolves it and puts the difference back
   through the same port. A slice's replay port is two calls in its pg
   driver beside its live ones, exported by its `./api` as `against` is
   today: `load`, the live load's query keyed by the events' records,
   and `put`, the live append's write of evolve's difference, each
   personal value written as its commitment by `cella.commits` rather
   than by the vault. Both are plural, so a call's items load in one
   round trip and write in one ([plural calls](record-changes.md#plural-calls)). The
   process names every slice, so a shell composes it: the registry
   writes its table of ops, owners and replay ports from `app.toml`, as
   it writes the web shell's, and the hooks `evolved` wires by hand
   today, a graft's `holding`, `posted` or `crediting`, are that
   table's; a hook reading another slice's state, as the register reads
   the action of the motion that adopted a policy, reads it from the
   fold's database by that slice's published query, written by the
   entries before. It costs a round trip for each owner's load and put
   of a call, which today's fold, in the database, makes none of; one
   process more whose memory is measured; and a replay port in each of
   the 53 slices that evolve. It runs evolve as the live write and the
   browser run it, the same code in the same runtime.
2. **Evolve compiled to SQL**, as rules are ([guards from
   rules](record-changes.md#guards-from-rules)). Each evolve is written as data in the
   builder and compiled to a fold for each op, the TypeScript one
   interpreted from the same data, and the fold stays in the database at
   today's speed. It costs a builder that builds state, with maps, lists
   and loops, which the builder was made never to have; the 53 evolves,
   91 to 536 lines of TypeScript each and about 12 500 in all, rewritten
   as data; and the SQL folds generated, so conformance holds the compiler
   for them as it holds it for guards. Months, not days.
3. **Evolve inside Postgres**, by PL/V8: each slice's `shared/models`,
   which reads no database, clock or randomness, bundled into one
   module loaded into the fold's database, and a fold for each slice,
   registered by `cella.lets_fold` as any fold, that loads through SPI,
   calls evolve and writes. `cella.fold_log`, its transactions,
   checkpoints and versions stay as they are, at close to today's
   speed. It costs PL/V8, which the nixpkgs cella pins has removed, as
   it depended on an insecure NodeJS 20, so cella would build and keep
   it itself, for the dev cluster and every host that folds; a V8 heap
   in every fold session beside the shared buffers; each slice's load
   and write written a second time, in SPI, beside its pg driver; and
   bundled code run by the notary's superuser inside the database,
   which [trust](../trust.md) would then have to say.

The first is recommended: it keeps one evolve in one runtime, as [one
evolve, four places](record-changes.md#one-evolve-four-places) asks, its load and write
the live write's own, and it costs a port a slice rather than a
language or a runtime. Its risk is its speed, which its first two
increments measure before any slice depends on it.

**As which role, in which transaction.** As today: the process connects
to the fold's database as the superuser, its session under
`cella.unbound` and `synchronous_commit=off`, and folds one write per
transaction. It opens it, sets `cella.clock` to the entry's date and
`cella.folding` on, applies the founding's carried rows by
`cella.fold_carried` and `cella.rehash` where the entry is the first,
each applied item by its owners, then the entry's erasures by
`cella.fold_erasures`, moves `cella.fold_head` and commits; a write that
fails leaves the head at the last write folded whole. Every load and put
runs on that one connection, never a pool's, since the kept hashes'
terms are its session's: as it opens, before its first write, it calls
`cella.kept_session()`, which makes the temporary table
`pg_temp.cella_kept_delta` the triggers `cella.keep_hashes` made append
each row's terms to, and at the end of each request the CLI sends, in
the transaction of the request's last write and before it commits, it
calls `cella.kept_flush()`, which adds those terms to `cella.table_hash`,
as `cella.fold_log` calls the two at the start and end of each call
today. A write committed before its request's last keeps its terms in
the session, unflushed, until the request ends, as a `cella.fold_log`
call's do. What is no
slice's stays the notary's SQL: the carry, the erasures, `cella.commits`
and the kept hashes. A slice's put writes its own schema, and another's
only through that slice's put, as a fold calls another slice's published
fold today. No guard runs: the guards judged each write as it was made,
and the replay rebuilds what was signed.

**What `cella fold` keeps.**

- **Memory, bounded.** The process holds one write's items and the
  records they touch, never the state, which stays in the database; its
  peak is measured beside the sessions'.
- **Checkpoints, `--every` and `--to`.** The CLI keeps its loop: it asks
  the process, by a line on its standard input, to fold through each
  write's end, in place of `CALL cella.fold_log(end)`, and the process
  answers with its peak and its session's only once the request's last
  write, its flush with it, has committed. A put fires the triggers
  `cella.keep_hashes` made, as a fold's write does, and the request's
  flush has added every term they kept to `cella.table_hash` by the time
  the CLI hears the answer, so the checkpoint it writes then is read from
  the kept hashes alone, as now, and is never stale.
- **`--from`.** The CLI resumes only where the fold's head stands at a
  checkpoint, and checks first, by `cella.keep_hashes` and the kept hash
  alone, that the kept hashes hash to that checkpoint's state, as now;
  the checkpoint was written after its request's flush, so they do. The
  process it then starts is a new session: it calls
  `cella.kept_session()` before its first write, as any start does, and
  folds from the entry after `cella.fold_head`, as `cella.fold_log`
  does. A request that fails, or a process that dies, drops with its
  session the terms of the writes it committed since its last flush,
  and the head stands past the last checkpoint, so `--from` refuses to
  resume there, as it refuses a `cella.fold_log` call that failed
  midway today, and the fold starts again from the first entry or the
  checkpoint before it is folded into a fresh database.
- **Fold versions by `since`.** For a slice that replays by evolve, an
  entry's version is its own: `$v` names the version of each event its
  op made, `upcast` brings it to the latest, and an engine whose
  `versions` lack one an entry names refuses it, naming the entry and
  the event, as a tree lacking a fold version does today. A change of
  what an event does is a new version with its upcaster, never a
  changed evolve under an old one, and conformance's `replays` holds it
  over a fixture log at every version ([domain events over
  time](record-changes.md#domain-events-over-time)). `cella.fold`'s `since` stays for
  the SQL folds while any are left.
- **`--compare`.** Unchanged: it reads the two databases, not the
  engine, once the last request's flush has committed, so the kept hash
  it reads is the folded state's.

**What becomes of the folds.** Three ways:

1. **They retire slice by slice**, recommended: a slice moved onto the
   engine deletes its folds and their `cella.lets_fold` in the same
   change. Replay equality becomes the compare every e2e scenario
   already runs, the live database against its fold, both made by the
   slice's evolve through two writes, the handler's append and the
   replay's put; `evolved`'s comparison of a slice goes with its folds,
   and its slice test still replays a fixture log by evolve.
2. **They stay as replay equality's second side.** Every change to what
   an event does is written twice, in TypeScript and in SQL, for as
   long as cella lives, and the SQL is never what a replay runs.
3. **They stay only for slices with no evolve.** This is the first way's
   meanwhile, never its end: the engine runs both, so each slice moves
   on its own day.

The rule cella's `AGENTS.md` holds under Ownership, that every command
has "a label, a permission, a power and a fold", which `powers`
enforces, then reads "and an evolve" once the last fold goes: `powers`
refuses an op writing a slice's schema that no owner of the replay table
reads, as it refuses an action with no fold today. Until the operator
rules this design, the rule stands as it is.

**The increments**, each a lane's day, in order:

1. The engine with no slice on it: the process, its line on standard
   input, `cella fold` driving it, every owner folded by its SQL fold
   through it. The e2e and the scale tier pass unchanged, and the scale
   tier says what the process costs over `cella.fold_log`.
2. The replay port, and expense on it: expense's `load` and `put`, its
   folds and their `cella.lets_fold` gone, the engine refusing an entry
   at a version its build lacks. The `fold` scenario, expense's slice
   test and the scale tier's floor hold; where the floor does not, the
   lane says so and builds no further.
3. The registry writes the replay table from `app.toml`, the hooks with
   it, and `powers` reads it beside `cella.fold`.
4. The feats evolving a record: bill, invoice, payslip, timesheet, task
   and project.
5. Membership, contact, employment, report, import, file and document.
6. Transaction, account, returns and motion.
7. Core's circle, person, blob, field and policy.
8. The finance grafts, from expense-file to
   account-membership-returns-transaction.
9. The work grafts and those linking contacts, invoices, projects and
   members.
10. The governance grafts and core's circle-policy.
11. Meeting and its grafts, document-meeting, meeting-membership and
    meeting-motion.
12. `cella.fold_log`, `cella.fold` and `cella.lets_fold` retire, and
    the rule reads "an evolve".

## Today to target

Inside a slice, today's folders map to the layers; [on disk](on-disk.md)
maps the paths above a slice.

| Today, under `core/ts/src/` | Target |
|---|---|
| `models/` | `shared/models`, with rules, sockets and the command declarations |
| `models/commands.ts` | commands declared in `shared/models`, with public, served and atomic |
| `api/` | `server/api`: commands, queries and importers, plural; plugs and view handles move to `client/api` |
| `app/`, `components/` | `client/api/views`, mounted by spec, and `client/components` |
| `handlers/`, `drivers/`, `hooks/` | `server/handlers`, `server/drivers/pg`, `client/hooks` |
| `server/drivers/pg`, its SQL | its guards compiled from rules and its folds now evolve |
| `feat.toml` | kept: a feat's category and requirements, as `app.toml` lists the feats |

## Checks without a tool

The checks labelled *no tool yet* above, and what could hold each:

| Check | Could be held by |
|---|---|
| Each pipeline run records the authority it used, beyond install by motion, which `circle.installs` already holds ([IV. Composition](axioms.md#iv-composition)) | the notary |
| Saved work degrades | `cella test`, an end-to-end retirement |
| The Ref guideline, core admission, a plugin's promotion in its own commit | review only, by design |
