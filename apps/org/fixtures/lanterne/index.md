+++
title = "Lanterne"
updated = 2027-01-01
+++

# Lanterne

A mock coop to build the prototype against: a creative agency in Montreuil,
in the EU, run as a worker cooperative by its ten worker-members since
2021, its members living around the world. Every word a reader sees in it
is English: its titles, descriptions, motions, documents, minutes,
policies, roles and account labels, as is every word the
slices themselves show on it, their labels, notes and refusals, and no
test asserts a French one; its people's names are international. The founding legal form reads “worker co-operative limited company
with variable capital”; its `scop-sarl-fr` identifier, French street addresses,
people's and clients' names, registration numbers, account codes and the
French statutes a figure or a refusal cites by name stay as recorded, not
translated. The fixture's imported sample files use English
headings and labels too, while retaining their source formats and figures.
It builds websites
and online shops, designs brands, print and packaging, and runs marketing for
clients who are mostly coops, associations and small local firms. Every
name, number and identifier here is invented.

Lanterne is rich enough to show every feature: each collection and each
of its views holds enough rows, in enough of their states and with
enough relations, that nothing the app can show is empty or trivial on
it; and every circle holds data scoped to it, a distinct and believable
slice, so the circle lens shows each circle its own. The fixture check
asserts both, per collection and per circle: a collection the app
mounts with too few rows, a state or a relation it never holds, or a
circle with no rows scoped to it, fails it, naming the collection or the
circle and what it lacks, so it stays true as features land
(`tools/fixture/rich.mjs`). Which collections the app mounts it reads
from the slices themselves, so one a feature adds fails it until the
check says what of the fixture it lists. Every circle owns rows of each
collection a circle's work fills, its projects, tasks, time, meetings,
motions, documents and expenses, and the invoices and bills spread over
more than one; the people, devices, contacts, files, books and pay are
the coop's, the assembly's. A collection whose rows are not the
fixture's says why: the inbox is what waits on its reader, the reports
are drawn from the books, the log holds the founding alone, an import's
run is what importing one of the files under `import/` records, and a
worker's statement is what approving the 2025 distribution makes. So
does a lane left empty: no pay run is prepared or approved and not yet
paid, since October's is the payroll scenarios' to generate. The
`lenses` scenario reads the seeded coop as the app does and holds it to
the check: each board's lanes are the check's, every lane it finds held
shows, and each circle's lens shows rows of its own and none another's.

## People and circles

Every member sits in the general assembly, one member one vote, as a
plain member of it, by no role, and the mandates granted to its members
(`{members: ag}`) let every member edit contacts, documents and tasks
and invite; and in one working circle, as its member or its lead.
The lead role is a member of coordination, which meets weekly, so each
circle's lead sits there by their tenure, and Camille sits there as a
member. A capped role, as the manager's or a circle's lead, is held by
one person at a time. No circle sits in another: the assembly is one
circle beside coordination, the four working circles, and four that
look after the coop itself, Clients, Hiring, Care and Tools, which
have no lead. Each of the eleven people sits in three to five
circles, the assembly among them for a member, so a lens and View as
this circle show each circle's own slice.

| Circle | Members | Lead |
|---|---|---|
| Web | Yusuf Demir, Léa Bernard, Thomas Nguyen, Amina Diallo, Inès Haddad | Yusuf |
| Brand | Camille Martin, Hugo Lefèvre, Sofia Rossi | Hugo |
| Marketing | Malik Benali, Chloé Moreau | Malik |
| Operations | Julien Petit | Julien |
| Clients | Camille Martin, Yusuf Demir, Thomas Nguyen, Malik Benali, Chloé Moreau | — |
| Hiring | Camille Martin, Julien Petit, Léa Bernard, Amina Diallo | — |
| Care | Hugo Lefèvre, Léa Bernard, Sofia Rossi, Amina Diallo, Chloé Moreau, Inès Haddad | — |
| Tools | Yusuf Demir, Thomas Nguyen, Inès Haddad | — |

| Person | Circles |
|---|---|
| Camille | Assembly, Coordination, Brand, Clients, Hiring |
| Yusuf | Assembly, Coordination, Web, Clients, Tools |
| Hugo | Assembly, Coordination, Brand, Care |
| Julien | Assembly, Coordination, Operations, Hiring |
| Malik | Assembly, Coordination, Marketing, Clients |
| Léa | Assembly, Web, Hiring, Care |
| Thomas | Assembly, Web, Clients, Tools |
| Amina | Assembly, Web, Hiring, Care |
| Chloé | Assembly, Marketing, Clients, Care |
| Sofia | Assembly, Brand, Care |
| Inès | Web, Care, Tools |

Each of Clients, Hiring, Care and Tools owns projects, tasks, motions,
meetings to come, documents, an hour a day of someone's time in the
last week of October and expenses: among them Clients' renewals for 2027
and its open motion on one named contact per client; Hiring's two junior
hires and its passed motion opening them; Care's workload review and its
open motion on a quiet first hour; Tools' hosting move and its passed
motion on a password manager.

The coop lays its features out once
([features](../../core/feats/circle/index.md#features)), the founding's
`[layout]` in `circle.toml`, the root's listing of menu items, each a
collection of a feature, `feature.collection`, placed as the coop
arranges it apart from the feature that provides it, under one of five
groups: Organization, circles, people, motions and meetings, in that
order;
Work, projects, tasks, timesheets, documents, files and contacts;
Books, accounts, periods, terms, transactions, reports and imports;
Payments, invoices, bills, expenses and payslips; and Membership, the
returns' distributions, bases and statements. Policy, membership and
employment own no collection of their own, so the menu lists nothing of
them. The assembly, the root, shows it all. Each other circle shows the groups
its work uses and hides the menu items it does not, the founding's
`[[show]]` rows: coordination its organization, projects,
timesheets and documents; Operations, where finance sits, the books and
the payments, with timesheets, documents, contacts and employment; Web its
projects, tasks, timesheets, documents, files, contacts and expenses; Brand
its projects, tasks, timesheets, documents, files, expenses and the print
and paper bills Sofia approves; Marketing its projects, tasks, timesheets,
documents, contacts and expenses; Clients its organization
and its contacts, projects, tasks, timesheets and documents; Hiring its
organization, tasks, timesheets, documents and employment;
Care its organization, tasks, timesheets and documents; Tools
its projects, tasks, timesheets, documents, files and expenses. A circle
that logs time shows Timesheet and one that spends shows
Expense, so its sidebar tells what its records are. Apart from what it
shows, each circle enables the features its work writes, the founding's
`[[enable]]` rows: the root every feature installed but core's,
motions and membership, which need none; each
other circle every feature it holds records of, whether its sidebar
shows them or not, so Web its meeting, invoices and expense
beside what it shows, and employment where it hires. A record a record
holds, a meeting's item or a task's comment, is its record's, and a
graft's row, a client's commission of a project or a receipt filed on
an expense, is the circle's of the record it attaches to and needs each
feature the graft joins, so Brand enables contacts and Marketing files.
The fixture check refuses a record in a circle that does not enable its
feature (`tools/fixture/enabled.mjs`), naming the feature, the circle
and the record. A scenario that writes a feature in a circle holding
none of its records, a bill in Web, first enables it there by the
lead's write or a motion, as a coop would. Membership is enabled nowhere, the coop's
register, which every circle uses without enabling it. Every circle's
sidebar draws the layout in its order, so Projects sits in Work, first,
wherever it shows. How
the coop lays them out and what a circle shows is `arrange-features`'s:
the assembly holds it over every circle from the founding, the root
among them, and grants it to every circle but Hiring over itself by
m-2026-018, on 20 June 2026, and to coordination over Hiring, so a
circle's own motion chooses what it shows, and each lead's at once.

Camille is the manager, by a tenure from 20 June 2024 until 20 June 2028, with a mandate to
sign contracts and commit up to 20 000 €. Julien holds the finance role: he
keeps the books, issues invoices, records suppliers' bills and pays them
up to 3 000 € a payment,
prepares and pays the monthly pay run, which Camille approves, reimburses
expenses up to 3 000 € and closes each month. Leads approve their
members' expenses up to 1 000 € a month each, Camille up to 2 000 € an
expense and suppliers' bills up to 5 000 € a bill, and leads quote up to
15 000 €. Sofia, Brand's print buyer since 12 October, approves Brand's
print and paper bills up to 1 200 € a bill.
Each of them posts the entry of what they approve or pay in the books
with it, on the assembly's behalf: the founding motion grants finance,
the manager and the leads `post-approved` over every circle, and the
print buyer over Brand's, which posts that entry and no other and reads
no line of the books.
Leads and the manager run projects and set their budgets, the leads up to
15 000 € and Camille up to 50 000 €, and approve timesheets, a lead
those of their own circle's members; Julien, seated in the assembly as
treasurer, approves everyone's, as Camille does. Each project member files
their expenses onto the project they work on, and Julien charges
invoices and expenses to any project, by `charge-project`, which
m-2026-005 grants on 20 June 2026. Every member creates
and moves tasks; every worker logs their own time and claims their
expenses, as a member of their working circle by their hire.
Camille hires; a worker employed a year applies to join over their own,
by the law's legal mandate, which opens their candidacy and puts their admission to the
assembly, and no one opens a candidacy for another.

## The years since the founding

Lanterne's data runs from the founding on 1 March 2021 to the fixture's day,
24 October 2026. The files beside this one hold the coop as it stands in
the last months; `history.toml` and `tools/fixture/history.mjs` generate the
years before them, by rules seeded with `history.toml`'s `seed`, so the same
years come every time, and `cella seed` loads them in the founding with the
rest. Nothing is typed by hand: a rule reads who worked when, in which
circle and as which member (a former member and an employee who is no member
work for their circle, unbooked, never a project member), and what the coop charges.

- **Projects.** About 130 client projects, one-month jobs among them, which
  each of Web, Brand and Marketing keeps two or three going, as its people
  allow, from the founding to April 2026, each for a client, with its project
  members, milestones, a budget set from the hours they spend at the
  rate card of its day, and a circle's own project a year, which every
  hour not sold goes to. All are finished by 30 June 2026 and those
  finished two months before are archived.
- **Tasks.** Each client project's tasks, done by its project members within its
  dates, filed under its milestones, a third of them with a short thread.
- **Time.** Every working day of every worker, seven hours, from their
  first day to 31 August 2026: the hours of each project they are on, the
  rest on the circle's own work, the coop closed two weeks in August and
  from 24 December to 1 January. Each worker's month is submitted by the
  third working day after it and approved within five days, by their
  lead, or by Julien or Camille for the leads and for Julien. The
  rate card and the cost of an hour rise from 64 € and 19,20 € in 2021.
- **Invoices.** One for each milestone as it was reached, plus change
  requests, in a series a year, F-2021 to F-2025 and F-2026-0001 to 0040
  before the fixture's own 0041, paid in full, some in two payments, thirty
  days or more after, none later than 30 June 2026. Each is its circle's
  and names its client, its contact and its project.
- **Bills and expenses.** Suppliers' bills recorded by Julien, approved by
  Camille and paid; members' small expenses claimed, decided by their lead
  or the manager and reimbursed, a few refused, by members only; both
  numbered from 1000 (`ex-1001`, `bi-1001`, as tasks are `t-1001`), so the
  numbers the fixture's own sequences go on from stay theirs.
- **Pay.** A pay run for every month from March 2021 to June 2026, the
  salaries behind the fixture's own raised in steps from the first day of
  each worker, approved on the 26th and paid on the 28th. A worker who
  left has no pay on record after 2024, so the 2025 distribution divides
  among the ten who are paid in 2025. The years before 2026 are series of
  their own, F-2021 to F-2025, each spent to its last number.
- **Not generated.** The journal and its periods begin where the fixture's
  `transaction.toml` does, on 1 July 2026, with the balances carried over
  from the previous tool, so the generated invoices, bills, expenses and
  pay runs carry no postings. Meetings, motions, documents and imports are
  the fixture's own, from 2026.
- **Periods run to today.** The books hold a period for every month from
  July 2026 to the month the fixture is loaded in, each past the last one
  `account.toml` lists open, so a write posting an entry dated today
  finds its period whatever the day. The statements' spans grow with
  them, so a scenario reckons the months, quarters and years it expects
  from the periods the books hold, never a count fixed on the day it was
  written, and finds a record by what it is, never by an id or a place
  in a list a newly seeded row shifts.
- **Motions keep their deadlines.** A motion the fixture or a scenario
  seeds keeps the deadline it is seeded with, a day of 2026, never one
  reckoned from today, since the end-to-end scenarios' servers make no
  due write ([due writes](../../core/shells/web/index.md#due-writes)):
  one a scenario seeds open stays open past its deadline until the
  scenario closes it, and a scenario that means it closed by the scope
  runs the server's sweep itself, as the governance scenario does. So
  Inès's admission, m-2026-012, stays open past its 31 October deadline
  in the browser scenarios, and she reads no circle of the structure
  until one closes it. A demo's server makes none either, so the
  authority walk's four motions stay open in every copy of the demo's
  template for its visitor to close ([the
  demo](../../../../_corpus/doc/operations.md#the-demo)).

## Where things stand on 24 October 2026

- **People (confluent).** Twelve workers, on permanent contracts of 35
  hours: the ten members, Paul until he left, and Inès Haddad, a junior
  developer hired on 1 September 2025, employed and no member. Everyone
  hired after the founding served a probation of six months to a year as
  a candidate before the assembly admitted them; Inès's ended on 31
  August 2026. She is a member of Web by her hire, as every worker is
  a member of their working circle by theirs while employed, member of
  the coop or not, though only the assembly's asks a membership.
  She signs from the laptop her hire enrolled, logs her own time with
  the web circle, and has not yet marked the internal rules read, which
  every member has.
- **Admission (ordered).** Inès, invited on 30 September, asks to join.
  Seven members have consented to m-2026-012; Hugo objected, then
  consented two days later, and only his latest stance counts. The vote
  closes on 31 October; she took up her invitation on 1 October, on her
  phone.
- **Rate card (confluent, then ordered).** The 2027 rate card has two
  versions. Malik has commented on the second and objected to m-2026-011,
  which would adopt it; the motion is open until 9 November.
- **The working circles' motions (ordered).** Marketing passed
  m-2026-015 on 5 October, publishing its case studies under CC BY;
  Brand's m-2026-016, sending all of its print to one printer, closed
  rejected on 8 October on Sofia's objection; Web's m-2026-017, making
  accessibility the floor of every site, is open until 3 November,
  tabled at its meeting of 20 October.
- **Procedures.** Circles decide by consent. Each procedure is a policy
  of the assembly, adopted by the founding motion, m-2021-001, on 1
  March 2021: consent, majority, two thirds and election, and the
  statutes' two assemblies, the ordinary, a majority of the votes cast
  once a quarter of the associates take part, and the extraordinary,
  which amends the statutes, two thirds of the votes cast once half take
  part (`motion.toml`; Act No. 78-763, as the CG Scop's model statutes
  put it, not checked on Légifrance). Beside them, the runoff
  assembly's, `runoff`, which m-2026-029 adopted by consent on 21
  September 2026, a majority of the votes cast with no quorum, counts a
  motion's options by instant runoff, `{ranked: instant-runoff}`; every
  other counts them by the default, Ranked Pairs, so a motion of options
  put to it is counted round by round, and one put to any other head to
  head ([the count](../../feats/motion/index.md#the-count)).
- **Mandates.** Each mandate is a policy, the assembly's, adopted with
  the statutes by m-2021-001, but the four of the bills' chain, below,
  which three later motions adopted, the assembly's, coordination's and
  Operations'. Its sentence marks the role, the power and the cap, as `The {role: finance} role holds {power: pay-supplier}, to
  pay suppliers, up to {limit: 3 000 €} a write`, or the members of a
  circle, as `The members of the {members: ag} circle hold {power:
  edit-contact}, to add and edit contacts`, which every member of the
  assembly holds, as they do `edit-document`, `edit-task` and
  `invite-member`, and its values are
  copied into `circle.mandate` as it is adopted (`motion.toml`). A
  lead's mandates to run projects, approve time and hold meetings, and
  a secretary's, mark their scope, the circle the role is held in
  (`{scope: own}`), so each lead covers their own circle alone; the
  others mark none and cover the whole coop. The
  collective mandates follow them, `m-2021-001/47` to `/59` but `/50`, each on a
  circle, as `The {circle: ag} circle holds {power: admit-member}, to
  admit members, by motion`: the assembly's to admit, suspend and
  exclude members, adopt and end policies, approve the distribution, adopt documents and
  seat members; coordination's to adopt and end policies, adopt
  documents and seat members. No working circle holds
  one from the founding, so a motion of Web carries no action. The
  mandates taking the form's open defaults follow, each granted to the
  members of a circle, with no seat of its own: to the members of every
  circle, `{members: every}`, keeping their devices and the mandates of
  the agents they answer for, uploading files, filing their records,
  marking a text read and recording an import (`m-2021-001/61`, `/62`,
  `/64` to `/66` and `/89`), as `m-2021-001/61`, `The members of
  {members: every} circle hold {power: keep-devices}, to enrol and revoke
  their own devices`; to the members of `ag`, its root circle, drawing on
  their account, spreading what they owe, marking their attendance and
  saving a report (`/67` to `/70`), as `m-2021-001/67`, `The members of
  the {members: ag} circle hold {power: draw-account}, to draw on their
  own account within its draw limit, over the records of its {scope:
  holder} alone`; and to the members of Web, Brand, Marketing and
  Operations, each by a policy of its own, logging their own time (`/10`,
  `/50`, `/60`, `/63`) and claiming their expenses (`/71`, `/74`, `/75`,
  `/94`), as `m-2021-001/10`, `The members of the {members: web} circle
  hold {power: log-time}, to log, correct and submit their own time`, its
  employees members there by their hire. The SCOP SARL's legal mandates
  it holds with no motion, each over its holder's own alone: every person
  keeps their profile, withdraws their own membership, erases their own
  data once they have left and posts the entry their own withdrawal
  makes, and the members of every circle apply to join once employed a
  year ([legal mandates](../../core/feats/circle/index.md#legal-mandates)).
  So Inès, employed and no member, keeps her profile by law, logs her
  time and claims an expense as a member of Web, beside the mandates her
  seat there gives her, and Paul, gone since 30 November 2025, holds
  those the law gives every person alone. The open defaults' mandates, and
  the collective mandates that hand out mandates, the assembly's and
  coordination's to adopt and end policies and to seat members
  (`m-2021-001/51`, `/52`, `/55`, `/56`, `/57` and `/59`), are protected
  by the extraordinary assembly's procedure: only a motion decided by it,
  or by a stricter one, replaces or ends them. `m-2021-001/76`, `The
  {circle: ag} circle holds {power: create-circle}, to create a circle,
  by motion`, is how a circle is made, and the policy after it, `The {circle: ag} circle holds {power: amend-circle}, to change a circle's name, purpose or procedure, by motion`, how one is changed, and `/78`, `The {circle: ag} circle holds {power: arrange-features}, to arrange any circle's features, by motion`, how its features are, and a circle the assembly creates
  holds its own copy of Lanterne's default bundle from that day, the
  mandates on the members of every circle and the lead and secretary
  roles scoped to their own circle; the founding issues each working
  circle its copy of the bundle in force on its day. The last three of the founding
  motion, `m-2021-001/79` to `/81`, are how Lanterne reads: `The members
  of {members: every} circle hold {power: read}, to read the records of
  their {scope: own} circle`, and of the `{scope: ag}` circle, the whole
  coop's, the first taking the form's default; and open books, `The
  members of the {members: ag} circle hold {power: read}, to read every
  circle's records`, which takes the form's offer too. Every seat reads its own circle's
  records and the assembly's, and every member every circle's, so Inès,
  employed, no member and seated in Web, Care and Tools, reads Web's expenses and
  the statutes she would join under, and not Marketing's expenses;
  Chloé, in Marketing, reads every circle's expenses and the books, and
  her own pay and not Yusuf's, since `read` opens no one's pay. A power
  that reads a feat's rows reads them by its mandate's scope beside it:
  the manager's `approve-expense`, on the whole coop, every circle's
  expenses, and Web's lead's `approve-time`, on their own circle, Web's
  time alone.
- **Rules.** The statutes' capital terms and the work share's terms are
  rules of the assembly adopted by m-2021-001, their values named for the
  feat that reads them and copied into its terms as each is adopted:
  `m-2021-001/43`, `Each associate subscribes at least {account_minimum:
  20 | more is stricter} shares`, and `m-2021-001/44`, the work share
  `{returns_salary: 100 % | more is stricter}` by pay; and the law's
  floors on the surplus, `m-2021-001/72`, at least `{work_share: 25 % |
  more is stricter}` to all the employees, and `/73`, at least
  `{reserve_share: 15 % | more is stricter}` to the reserves, named for no
  feat. Then `m-2021-001/82` is open books' disclosure rule, the
  disclosure study's defaults and Lanterne's own for its payroll and its
  projects' spending:
  a total of members' own figures is shared with every member where at
  least `{disclosure_contributors: 5 | more is stricter}` people put into
  it, none more than `{disclosure_largest: 50 % | less is stricter}` and
  no two more than `{disclosure_two: 80 % | less is stricter}`, and a
  month's payroll where at least
  `{disclosure_payslip__months_contributors: 8 | more is stricter}` do,
  and what a project's members spent for it where at least
  `{disclosure_expense_project__spent_contributors: 3 | more is stricter}`
  do and none put in more than
  `{disclosure_expense_project__spent_largest: 80 % | less is stricter}`,
  with no limit on two, `{disclosure_expense_project__spent_two: 100 % |
  less is stricter}`; a project's burn is held at the five and 50 % of
  every total; each value is copied by core into `circle.disclosure` and
  `circle.disclosure_view`, and the ten members who counted on the
  founding into `circle.electorate`, so the rule binds their figures, and
  Inès's and Paul's, who had no vote on it, keep each floor until they
  opt in
  ([open books](../../core/feats/circle/index.md#open-books)); and after
  `/83`, the assembly's `install-feats`, its next five, `/84` to `/88`,
  are Lanterne's human-only rules, naming its votes, approvals,
  payments, employment and membership by their commands, `{human_only: motion:motion:vote, motion:ballot:cast}`
  and the like, which core copies into `circle.human_only` and the
  notary holds against an agent
  ([human-only commands](../../../../_corpus/doc/architecture/agents.md#human-only-commands)).
  The internal
  rules' third version, adopted by m-2026-007 on 20 June 2026, holds five
  rules: the 35-hour week, at most three remote days, the pay ratio of at
  most 1.6, the solidarity rate for associations and coops under ten
  staff, each value saying which way is stricter, and the clients refused,
  which bind by their words alone.
- **Legal form.** Lanterne is a worker co-operative limited company with
  variable capital in France (registered as a SCOP SARL), and its founding
  motion, `m-2021-001`, which `scope.toml` names as its `founding`, was
  decided by its founders, the four members since 1 March 2021, each
  seated in the assembly that day and consenting, Paul among them, whose
  seat ended when he left. It takes that form's defaults ([legal forms](../../../../_corpus/doc/forms.md)):
  each policy that is one names it (`takes = "scop-sarl-fr:ordinary"`),
  worded and protected as it reads. They are its six procedures, the
  mandates of every circle's members (`/45`, `/46`), the assembly's collective
  mandates (`/47` to `/55` but `/50`, `/76` to `/78`), the mandates taking its open defaults (`/10`, `/50`, `/60` to `/71`, `/74`, `/75`, `/89`, `/94`) and the
  floors on the surplus (`/72`, `/73`): 39 policies. Its legal mandates no
  policy takes: the law's, they are held with no motion. Its role mandates,
  coordination's collective mandates and its capital and work share terms
  are its own. It has left none of the defaults, so its statutes say they
  leave none.
- **Particulars.** Its name, legal name, form, seat, SIREN, registry,
  VAT number and logo are `scope.toml`'s, which `cella seed` words as its
  particulars, a rule of the assembly the founding motion adopts as its
  last action, protected by the extraordinary assembly's procedure
  ([the org's particulars](../../core/feats/circle/index.md#the-orgs-particulars)):
  its invoices print them, and the shell calls it Lanterne and draws its
  logo, a lantern whose amber glass glows on a teal tile, in the
  selector, the sign-in card and the gate. Its capital
  varies, so it marks none; its address and timezone stay settings.
- **Statutes (generated).** The statutes are the assembly's policies in
  order, generated around the fixed text of a worker co-operative limited
  company with variable capital (`document.toml`), and after them the
  defaults of that form the assembly left: `statutes@1`, adopted on 1 March 2021 with
  m-2021-001's procedures, mandates and rules, and `statutes@2`, on 20
  June 2026, with the internal rules' five rules m-2026-007 adopted and
  coordination's `approve-bill` m-2026-008 granted that day.
  No one edits them; the next adoption by the assembly generates the next.
- **Motions of options (ordered).** What the assembly weighed is in its
  motions, each saying what it decides in its own text and its options,
  each option one line ([options](../../feats/motion/index.md#options)).
  `m-2026-001`, on the pay scale, offers one rate for everyone, Hugo's,
  and passed by a majority on 13 February, Julien and Sofia standing
  against it for rates by seniority, which a later motion may put. The
  four-day week, the assembly's text `four-day-week`, Léa and Thomas's:
  `m-2026-002` offered it at once, linking `four-day-week@1`, refused
  by consent on 2 March, Yusuf and Malik objecting that the print
  deadlines would slip; revised into a six-month trial, reviewed in
  October, `m-2026-003` offered the trial, linking `four-day-week@2`,
  the version weighed, and passed on 27 April. The year's surplus,
  `m-2026-030`, offered three options, a tool library, Chloé's, linking
  the assembly's text `tool-library@1`, a training fund, Camille's, and
  a solidarity fund, Yusuf's; put to consent and so counted by Ranked
  Pairs, nine members ranked them on 12 October as the count works them
  ([the count](../../feats/motion/index.md#the-count)), four the tool
  library first, three the solidarity fund and two the training fund,
  each none of these last, and on 19 October it carried the training
  fund, which beats each other head to head; counted by the runoff
  assembly's instant runoff, the same ballots would have carried the
  tool library. Its options carry no action: what the fund pays for is
  the assembly's next motion. The four motions are closed; the first
  three are numbered before the summer's.
- **Working texts (confluent).** Each working circle keeps one of its
  own: Web's accessibility checklist, which embeds its motion on
  accessibility, Brand's print specifications, Marketing's newsletter
  style guide and Operations' month-end close; and Clients' client
  handover, Hiring's onboarding guide, Care's charter and Tools' studio
  stack. The assembly keeps two its motions' options link, each at the
  version weighed: the four-day week, as first written and as the
  six-month trial, and the tool library.
- **Invoices (bounded).** Eighteen invoices in the series F-2026, 0041 to
  0058; the next is 0059, each the circle's whose project it bills, Web's,
  Brand's or Marketing's, but the last three, Operations' own: consulting
  for Coopérative La Ruche on its own move into cella, unrelated to any
  project, the first paid. Clients owe 58 476 €, 57 180 € of it the three
  work circles' client invoices, the rest Operations' consulting unpaid.
  Compagnie Mauve Horizon's
  posters (0044) are three months overdue, Vélo Solidaire has paid half of
  0051, and 0050 was voided and reissued at the solidarity rate.
- **Books.** Carried over from the previous tool on 1 July; July to September
  are closed, October to December are open. The bank holds 40 270,40 € after
  October's rent, tools, Yusuf's reimbursed train and La Ruche's first
  payment. Each member's capital, their shares at 50 €,
  is in an account of their own; each may draw up to 500 € on it. The
  assembly approved the 2025 split of 61 400 € in June (m-2026-006), as
  Act No. 78-763, article 33 allows: 27 630 € to the members for their work,
  divided by salary, 9 210 € to the legal reserve, 24 111,78 € to the
  development fund and 448,22 € as interest on capital, within the 3,5 %
  of the 13 000 € of capital the statutes pay at most (Act No. 47-1775, article
  14, caps it at 5,36 % for the 2026 assembly); the result was
  carried over undistributed. The 2025 distribution (`returns.toml`) is
  a draft until its approval cites m-2026-006, which makes each worker's
  part; distributing it, posting it and crediting its shares, is Julien's
  to do as finance. The statutes' returns terms, a rule, divide the work share by
  pay and employ half of each member's part in shares, blocked five
  years; the rest is paid. Their capital terms, a rule too, value a share at 50 €, ask
  at least 20 of an associate, paid in at most
  10 monthly instalments, and repay one who leaves a year after the exit,
  in three yearly repayments; they mark no rate of interest, so the 3,5 %
  is the returns terms' until a capital rule marks one. Paul Garnier,
  an art director, left on 30
  November 2025: his 30 shares, 1 500 €, are owed him, the first 500 €
  due on 30 November 2026.
- **Pay and expenses.** Ten members are salaried, 26 000 € gross a month
  between them, the highest 1.25 times the lowest, within the internal
  rules' 1.6. July to September's pay runs were carried over, one entry
  each. Inès was paid apart from them by the previous tool; from October
  her 2 200 € is a run's, and October's waits for every worker's October
  to be approved, hers with the members'. Fifteen October expenses are
  claimed: three submitted and waiting, Yusuf's train to the federation's
  regional day approved by Camille and reimbursed, Julien's label printer
  approved and owed him, Chloé's taxi refused by Malik, and nine drafts,
  Thomas's train among them and the rest Clients', Hiring's, Care's,
  Tools' and Operations' own small purchases, not yet submitted. Seven
  suppliers' bills are recorded and wait for approval, Brand's, the
  assembly's and Operations', among them Imprimerie du Parc's paper,
  1 440 €, Brand's and over Sofia's 1 200 €, and Atelier Lumen's October
  rent, 1 080 €, the assembly's and outside Brand's.
- **Bills, a chain of mandates (ordered).** Who approves a supplier's
  bill below the manager is handed down three mandates deep, each
  narrower than the one above ([circle](../../core/feats/circle/index.md#lanterne)):
  the annual assembly's m-2026-008, on 20 June 2026, grants coordination
  `approve-bill` up to 3 000 € a write; coordination's m-2026-009, on
  28 September, grants Operations, which keeps the suppliers,
  `approve-bill` up to 2 000 € and `adopt-policy`, each under its own;
  and Operations' m-2026-010, on 12 October, decided by Julien, its one
  seat, grants the print buyer, a role made for Brand and held by Sofia
  by a tenure from that day, `approve-bill` up to 1 200 € on Brand's
  bills (`{scope: brand}`). A circle decides about no role of its own,
  so Brand's is Operations' to grant. Two motions wait to be closed,
  each past its deadline of 24 October with consents and no objection:
  coordination's m-2026-013, granting finance `approve-bill` up to
  1 500 € under its own, and the assembly's m-2026-014, ending
  coordination's, whose close revokes Operations' and the print buyer's
  with it the same day. Sofia, on the verdict date, holds no mandate to
  record a bill, approves Imprimerie du Parc's 1 440 € over her limit
  and Atelier Lumen's rent outside her scope, and each is refused
  saying so.
- **Work (confluent, bounded and ordered).** Twenty-four projects: eight, one per
  commission, each invoice naming its own: the Halles shop launched on 8 October and is in care until
  November, Ferrand's packaging waits on its press check, Terres Vives's
  microsite is under way, Ondine's shop is archived; and sixteen of the
  circles' own, for no client: the assembly's revision of the statutes
  for 2027, coordination's pipeline and staffing for 2027 and its
  federation day and onboarding playbook, the move of the books into
  cella, Operations', Marketing's newsletter relaunch and its case
  studies under CC BY, Web's shared design system, Clients' renewals,
  satisfaction survey and referral programme, Hiring's two junior hires,
  Care's workload review, and Tools' hosting move, backup audit and
  device inventory. Fifty-eight
  tasks on the board, each its circle's, its project's where it is
  filed in one, mostly with a member of that circle.
  Timesheets run from the founding; the fixture's own begin on 1 September 2026: seven hours a working day for everyone,
  under a third billable at 80 € an hour; an hour costs the coop
  23,64 €. Four members hold shares of project budgets. September is
  approved; October is open, but Sofia submitted hers early. In its last
  week Camille gives part of her time to coordination and the assembly,
  and Julien an hour a day to the assembly's accounts. The report feat watches a project past a 90 %
  burn or under a 20 % margin: Ferrand's packaging and Terres Vives's report
  are.
- **Meetings (confluent, then ordered).** The annual assembly met on 20
  June, all ten members present, approved the 2025 accounts and the
  internal rules, and Julien, its secretary, wrote its minutes, which the
  assembly approves at its next session. Coordination has met every
  Monday since 7 September, Malik its secretary, over the pipeline,
  staffing, the rate card and Inès's admission; it meets next on 26
  October. Camille scheduled the assembly of 31 October, its agenda the
  June minutes, Inès's admission and the rate card. Leads and the
  manager schedule meetings; secretaries and leads hold them and record
  who came; every member marks themselves. The working circles meet on
  their own: Operations on 5 October, Brand on 15 October and Web on 20
  October, each marked by its lead; Marketing's of 22 October was
  cancelled for the Nuvola workshop. Marketing meets next on 29 October,
  Web on 3 November.
- **Files (confluent).** The statutes as adopted in 2024 are the coop's
  own; Camille's subscription form is on her member record, filed by
  herself, Inès's contract on her worker record, filed by Camille as
  manager, and Sofia's and Chloé's receipts on
  their October expenses. Julien, as finance, opens the receipts and
  whoever reads Inès's worker record, Camille among them, the contract.

## The authority walk

The authority model, walked in the running app from one scenario,
`authority-walk` (`apps/org/core/shells/web/_e2e/authority-walk.test.ts`). Seed it
and serve it:

```sh
cella db reset
cella seed lanterne --scenario authority-walk
cella serve
```

then sign in on `http://localhost:5173/sign-in` as the person each step
names. The story starts from the bills' chain above, on 24 October,
and leaves the clock on 31 October with four motions open, each past
its deadline with every vote in, for the operator to close:
coordination's m-2026-013 and the assembly's m-2026-014 from the
fixture, and two the story proposes from Brand's page, the print
buyer's grant and change below.

1. **A mandate's chain.** As Sofia, open Brand's page, then the print
   buyer's Approve bill mandate it lists: its Chain reads from the
   assembly's root, coordination's 3 000 €, down through Operations'
   2 000 € to hers, 1 200 € on Brand's bills, each link saying how it
   narrows the one above; each link opens its own page, the root's
   listing what was issued under it.
2. **A person's powers.** As Sofia, her own page's Authority tab: every
   power she holds and by what, Approve bill by her tenure of the print
   buyer, up to 1 200 € over Brand's, each mandate's line opening its
   page; and what she holds as a member of her circles, and by law.
3. **Each refusal.** Still as Sofia, three writes her mandates do not
   cover, each refused with the mandate missing or exceeded and what
   would fix it: Approve on Imprimerie du Parc's bill, 1 440 €, over
   her 1 200 €, naming her mandate and the motion of Operations that
   would raise its limit, once she presses it, since what an amount
   exceeds is judged once it is given; Approve on Atelier Lumen's rent,
   the assembly's, outside her scope, unavailable before she presses
   it, its tooltip naming what her mandate covers and the role that
   would cover it; and a bill recorded from the Bills
   list's New form, on the assembly's records since the form names no
   circle, which she holds by no mandate, naming finance, which holds
   record-bill, and the tenure that would allow it.
4. **Granting, changing and revoking, by motion.** As Camille, open
   Brand's page: Propose… grants a mandate to one of its roles or to
   the circle, or changes or revokes one of its mandates, saying the
   sentence the policy will read and refusing before anything is
   proposed what no issuer may issue. The story put two from there:
   granting the print buyer `record-bill` over Brand's bills, put to
   the assembly, since no circle holds a mandate to issue it under,
   and raising her `approve-bill` to 1 500 €, put to Operations, which
   issued it, by Julien, its one seat. The print buyer's Approve bill
   mandate's own page offers the same while it stands: Change… opens
   the form filled with its values, Revoke… proposes ending it, each
   put to Operations, which issued it, and saying that it revokes every
   mandate issued under it the same day. Each motion's page says which
   mandate its grant would be issued under or which its end would
   revoke; m-2026-014's lists coordination's and every one under it.
   Close them from their pages, each as a member seated where it is
   put, Camille but for the change, which is Julien's, in this order:
   the grant, the change, m-2026-013, which grants
   finance `approve-bill` up to 1 500 € under coordination's, then
   m-2026-014. Sofia then holds record-bill and approve-bill to
   1 500 €, until m-2026-014's close ends coordination's and revokes
   Operations', the print buyer's as the change made it, and
   finance's with it, the same day; its page lists those four, each
   under the one it ends, and not the print buyer's 1 200 €, which the
   change's own close revoked that day and the change's page lists;
   and Sofia's Approve on the paper bill is unavailable, its tooltip
   naming her mandate, the day it was revoked and the motion of
   Operations that would grant it anew.

The scenario's test plays the story, then the steps the seed skips
(`unseeded`): it walks each step in every browser, light and dark, as
the person it names, taking a screenshot at each, into `SHOTS`
(`/tmp/cella-authority-walk-shots` unset), and closes the four motions
in the order above between its two walks, the first before any close
and the second after them all.

## Files

One file per feat and one per graft, so the mock keeps the same boundaries
as the code: an invoice names whom it bills as text, and the link to the
contact record is the `contact-invoice` graft's. Amounts are in cents, and a
mandate is a policy whose power is an id. `tools/fixture-check.mjs` checks
that every entry balances, the surplus split adds up to the surplus, every
link resolves, every billing names a client, and the books agree with the
invoices; `tools/fixture/work.mjs`,
that shares stay within budgets, a project is for a client, an invoice
bills a project of its client,
no one logs more than ten hours a day, time is a worker's on days of
their employment, and an approved month was submitted and approved by
someone else; `tools/fixture/people.mjs`, that a contract runs forward
and names its end where it has one, and that each candidacy's probation
falls within its worker's employment and ended before their admission.

Time is written as runs: one entry a working day from one day to another
(`timesheet.toml`), which the seed expands into the 907 entries of
September and October; which project a run is for is
`graft.project-timesheet.toml`'s.

Meetings and their agendas are `meeting.toml`; who came, the motions
items table, the minutes and each circle's quorum are its grafts' files;
`tools/fixture/meeting.mjs` checks that a held meeting met by the
scope's day and a scheduled one meets after it, that the secretary
recorded only members seated in the circle, others marking themselves as
guests, and that no item tables a motion before it was proposed.

Every record whose page opens on its body carries one. A project's is
its brief, its goal, scope, deliverables and who (`project.toml`); a
meeting's its notes, what was said and decided once it is held and what
to read or bring before it meets (`meeting.toml`); a motion's its
proposal and the reasoning for it, in paragraphs (`motion.toml`); a
document's its versions' blocks, the statutes' generated; and a task's
its description or checklist, but `t-2`, `t-3` and `t-7`'s, which the
`body` scenario needs never saved. A body is an outline of blocks, as a
document's version is, which the seed carries in with its record as one
Loro snapshot. Circles and people keep no body: core gives them none.

Files are `file.toml`, each one's bytes in `files/` under its name, and
what holds them its grafts' files. `import/` holds a sample of each kind
of file the coop might bring from the tools it leaves, with lines the
guards refuse beside the ones they take ([the samples](import/index.md));
nothing seeds them.

Pay runs, expenses and bills are `payslip.toml`, `expense.toml` and
`bill.toml`;
`tools/fixture/finance.mjs` checks that each capital account holds its
member's shares at the share's value the founding capital rule gives, or, once they
left, nothing, their repayments adding up to it, due as the statutes
say, and owed in 4567; the work share's terms, read from its rule, divide all of it and govern the
2025 split, which honours art. 33, salaries keep within the
ratio and each carried run's entry is exactly its payslips. Device keys are
TEST-ONLY, derived from each device's address and label when the fixtures
are seeded, so the tests sign with the same keys; anyone can derive them.
The scope's address, `lanterne.example`, is what every write signature
names.
