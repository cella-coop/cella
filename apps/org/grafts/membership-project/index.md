+++
title = "membership-project"
updated = 2026-12-18
+++

Shares of a project's budget: a right granted to a member to spend up to
an amount for the project, on suppliers, print or photography. Shares add
up per member, and together never exceed the budget; and which projects
a power covers ([circles](#circles)). Declared by `project`.

## Schema

`membership_project` (`server/drivers/pg/`):

- `membership_project.share`: a project, a member, an amount in the minor
  units of its currency, the project's, which its entry carries, and the
  day it was granted, with no foreign key into either feat. A trigger
  refuses a share to a member who is not active, from a project that is
  archived or has no budget, or beyond what is left of the budget
  (SQLSTATE `09000`). It locks the project's row for the check, by `project.pinned`, so two
  shares granted at once are counted one after the other, and a budget
  set meanwhile waits for them.
- `membership_project.pot`: each project's budget, what was shared from it
  and what remains, in cents. It reads as its reader.
- `membership_project.lead` and `membership_project.member` (`server/drivers/pg/004-crew.sql`):
  a project's crew, its lead and its members, independent of who wrote
  its log: at most one lead, any number of members. A trigger refuses a
  project that is missing or archived, and a person who is not an active
  member (SQLSTATE `09000`). A crew of a project that does not exist is
  refused by its handler before anything is written, in the words of
  its guard, `membership_project.crews`: `no project <id>`; the guard
  refuses one archived in the trigger's words, so one of no lead and no
  members, where no row is written for the trigger to judge, is refused
  too. A crew write
  replaces the whole crew.

The app role may select and insert, and take a share's id from its
sequence, which its handler claims before it appends; the guards role
may select.

A share is a record of its own, commented `'record: …'`: it names its
owning circle, `circle`, a foreign key into core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)), the root's, the
assembly's, unless the write that makes it names another. `lead` and
`member` are link tables ([link
tables](../../../../_corpus/doc/architecture.md#link-tables)): their rows link a
member to a project's crew and are no records of their own, so they keep
no circle of their own and declare their ends, `project =
project.project.id, member = membership.member.address`. They take
core's policy `ends`, so a crew reads where the project and the member
both read, each under its own feat's row-level policies, in its own
circle. A crew's write names the project's circle, the one its power is
asked over.

## Reads

membership-project reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture.md#permission-propagation)): project's `project.portfolio` and membership's `membership.roster`, each reading as its reader, and `membership.active`, whether a person is an active member on a day. `membership_project.pot` reads as its reader too, so a project's pot shows only to whoever reads the project. Its share's trigger reads the project by project's `project.pinned`, which locks its row FOR UPDATE as its reader. Its guards read them as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Actions

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `membership-project:project:share` | bounded on `budget` | `set-budget`, capped by its limit on `amount` | all or nothing | spends a right set in advance; waits only when what is left runs out |
| `membership-project:project:crew` | confluent | `manage-project` | each item alone | the last crew written stands, independent of who edits the project |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/actions.ts` declares
`atomic`, as the table says: a call's shares are one split of the
budget, granted all or none, each item seeing what the items before it
spent, so a call that spends past what is left grants nothing; a crew
of several projects sets each one it can. A call of several is one
entry, signed once; a call of one is the entry it always was. Its api
names the writes `shareProject` and `crewProject`, each its verb and
the entity it writes. Its reads of each project's pot and each member's
shares take the ids they read and answer one value for each, in their
order, the active members a share or a seat may go to read once for the
call. A share is in its project's currency, and one naming another is
refused, `<project> is budgeted in <currency>, and this share is in
<currency>`.

Two shares granted at once each pass a check of what is left, and
together may exceed it: the label is bounded, the budget the right they
spend. At rung 1 the server serialises them under the project's lock; at
rung 2 a device holds its share of the budget offline.

The graft also attaches `membership_project.covers` to
`project:project:budget`: a budget never falls below the shares already
granted from it, which is why setting a budget is ordered.

Each guard's conditions are membership-project's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)):
a crew's project is there, and not archived. Whether a budget covers
its shares reads every share of the project, several records, so
`membership_project.covers` is `sqlOnly`. The driver,
`server/drivers/pg/rules.ts`, lists each guard it registers, and
`_tests/conformance.test.ts` (`cella test conformance
membership-project`) holds each guard's `WHEN`s equal to its rules
compiled, and refusing and allowing as `decide` does over generated
states.

`002-powers.sql` registers the power in `cella.power`, and the
membership feat checks it. A crew and a share bind no record past their
project but a member, which is no end, as a person is, so neither
registers an end and each is judged over the project's circle alone,
never the member's: `002-powers.sql` declares the crew's `lead` and
`members` and the share's `member` members
(`circle_person.register_unbound`, [permission
propagation](../../../../_corpus/doc/architecture.md#permission-propagation)).

## Invariants

- a project's lead and members are active members, of a live project;
- a share goes to an active member (`membership.active` on the verdict
  date), from a live project with a budget;
- shares never exceed the budget (`membership_project.within`), and the
  budget never falls below them (`membership_project.covers`);
- a share is in its project's budget's currency, and a budget set in
  another currency than its shares' is refused, naming both, since
  foreign exchange is not yet supported: shares and budget are summed and
  compared like with like, never across currencies.

What a share is spent on is not recorded: spending against a share waits
for the expense feat.

## Folds

A share folds by `membership_project.fold_share` (`server/drivers/pg/005-folds.sql`,
[folds](../../../../_corpus/doc/architecture.md#folds)): under the id its entry names, of
its amount, to its member from its project, granted on the day its
entry names, which its entry carries; the graft's trigger judges it
against the member and what is left of the budget again, as it did.

A crew folds by `membership_project.fold_crew` (`server/drivers/pg/005-folds.sql`): its
entry's lead and members replace the project's crew, as the write did,
and the trigger judges them again.

Its evolve, `shared/models/evolve.ts`, makes the same shares and crews
from its own domain events, `shared` and `crewed`, from the shares and
crews the founding carried: a share under the id its entry names, in
the currency it names, the coop's base where it names none, and a crew
written whole replacing the one before it, one of no lead and no
members leaving none. Its ops' entries carry their versions, registered
in `005-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture.md#domain-events-over-time)),
and replay equality holds the evolve equal to the folds over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture.md#replay-equality)).

## Handlers

`crew` and `share` load, decide, evolve and append, as expense's grafts
do ([handlers](../../../../_corpus/doc/architecture.md#handlers)), in
`server/handlers/`. `crew` loads the project and its crew, with the
verdict date, a project not there refused there in its guard's words,
"no project p-404"; reads the command as its domain event, `crewed`, by
the actor on the verdict date, and evolves the crew loaded by it; judges
the project by membership-project's rules, so one archived is refused
though an empty crew writes no row; and appends the crew evolve leaves,
its lead and members replaced whole, or none. A crew is confluent, the
last one winning, so the append checks no version. `share` loads the
project, claiming the id the share takes, a project not there refused
in its trigger's words; reads the command as `shared`, in the project's
currency on the verdict date, and evolves it; and appends the share. A
share is bounded on the budget: no rule judges it, and the trigger,
under the project's lock, refuses one beyond what is left of the budget
or to a member who is not active, as the notary settles it, the
authority.

## Tests

`_tests/share.test.ts` (`cella test slice membership-project`): shares
add up within the budget, one beyond it, to a member not active or from
a project with no budget is refused, and `covers` refuses a budget below
its shares or in another currency. `_tests/crew.test.ts`: the crew's
guard refuses a project missing or archived. `_tests/folds.test.ts`: a
share and a crew fold as their entries name them. `_tests/evolve.test.ts`:
a fixture log folded by its folds and replayed by its evolve gives the
same shares and crews, row for row, from what the founding carried.
`_tests/writes.test.ts`: a share is granted under the id it claims and
one beyond the budget refused, a crew is replaced whole and emptied, and
a project not there or archived is refused. `_tests/conformance.test.ts`
holds its guards equal to its rules and replays a fixture log holding
`shared` and `crewed` at every version through its upcaster chain into
its evolve. `_tests/intended.test.ts`: a pick of the lead or the members
shows the crew it sets at once, by its evolve, by name in the order the
page reads them, the read untouched for a refusal to return to; one of
no lead and no members shows none; one naming a member not active, and
any other write, predict none.

## Shell

Adds to each project what was shared out (a hidden column); to a
project's page its People property, its lead and its members, whose
popover sets them, and on its Budget tab its shares, what is left, and
the form that grants one; to a person's Membership tab, the shares they
hold. A pick in the popover shows the crew at once, in the property and
the popover, by its extension's `intends`, its own evolve over its own
data on the project (`intended`), the pick posted through the record as
a form's write is (the kit's `useIntend`); a refusal returns it to the
crew last read and says why ([immediate
intent](../../../../_corpus/doc/architecture.md#immediate-intent)).
Granting a share is a create, its id the server's, so it shows once it
settles.

## Code

Membership-project is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a project's pot, its shares and a member's, its actions, its rules and its evolve; `./models` |
| `server/ports/` | interfaces | `Crews`, what its handlers need of storage |
| `server/handlers/` | handlers | `crew` and `share`, each taking a list and handed its port, and `crewing` and `sharing`, one item's write each |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Crews` port, the project and its crew loaded, a share's id claimed, and the crew and the share appended over `membership_project.lead`, `.member` and `.share`; its reads of each project's pot and each member's shares; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice on projects and people, its writes bound to the pg driver, its analytical contract and `against`; `./api` |
| `client/components/` | components | `Crew`, `Shares` and `Held` |
| `client/api/views/` | app | what it adds to projects and people; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

| Project | Member | Share | For |
|---|---|---|---|
| Les Halles Paysannes, online shop | Yusuf | 1 500 € | hosting and plugins |
| Nuvola Énergie, marketing retainer | Malik | 1 200 € | photo shoots |
| Maison Ferrand, packaging | Hugo | 2 000 € | colour proofs and press checks |
| Fondation Terres Vives, annual report and microsite | Camille | 3 000 € | printing the report |

A share of 13 000 € from Ferrand's budget, 12 000 € of which is left, is
refused.

## Circles

Which projects a power covers is the project's owning circle, and the
core's one guard on every power reads it
([who may act](../../core/grafts/circle-person/index.md#who-may-act)): a
share's payload names its project's circle, as the project feat's own
writes do, so a lead grants shares of their own circle's projects by a
mandate on `own`, and no slice checks a project's circle again.

In Lanterne, Hugo, Brand's lead, budgets Ferrand's packaging, Brand's;
Yusuf, Web's, the Halles shop, and is refused Brand's, since the lead's
mandates are on their own circle; Camille, whose manager mandates are on
the whole coop, any project. Its tests are the membership feat's of
`may`, and the `work` and `governance` scenarios.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `membership_project.shares` to the analytics shell: the shares of each project's pot granted to members. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
