+++
title = "membership-project"
updated = 2026-12-26
+++

Shares of a project's budget: a right granted to a member to spend up to
an amount for the project, on suppliers, print or photography. Shares add
up per member, and together never exceed the budget; a project's project
members, its lead and the rest; and which projects a power covers
([circles](#circles)). Declared by `project`.

A project member is a coop member placed on a project: being a member of
the coop is membership's, and being one of a project's project members is
a tenure naming the project, so the two are never one role. A write that
sets a project's members is a placing.

## Roles

A project's lead and its members hold two role templates the graft
registers in its migration, `004-place.sql`, by core's
`circle.register_role` ([seats](../../core/feats/circle/index.md#seats)):
`project-lead`, Project lead, held by one at most for a project, and
`project-member`, Project member, uncapped. Each is a `*` role, held in
the project's owning circle, and each placement a tenure of it naming the
project it is held for, `projects/<id>`, never a role per project. Its cap
counts the tenures held for one project, so one lead a project. Circle
membership is unchanged: being placed seats no one in the project's
circle, counts on none of its motions and holds none of the mandates
granted to its members; the placed hold the project's role alone, and what a coop
grants that role by motion, a mandate scoped `held` covering that one
project ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
No motion amends either role, and the graft keeps no state of who is
placed: a project's members are read from core's tenures, `circle.seat`,
those of the two roles held for the project that run.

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
- A project's project members, its lead and the rest, are no table of
  the graft's: they are core's tenures of `project-lead` and
  `project-member` held for the project ([roles](#roles)). A placing or
  a share of a project that does not exist, or of one its actor cannot
  read, is refused as its handler loads the project as its reader,
  before the write's transaction, in the words its write refuses one
  not there in ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)):
  a placing's, of its guard, `membership_project.places`
  (`server/drivers/pg/004-place.sql`), `no project <id>. Name a project
  the coop holds.`, and a share's, of its trigger, `no project <id>`.
  The guard refuses one archived, `<id> was archived on <day>. Set the
  members of a live project.`, and one naming a person who is not an
  active member, so a project's members are active members. A placing
  replaces all of a project's members.

The app role may select and insert, and take a share's id from its
sequence, which its handler claims before it appends; the guards role
may select.

A share is a record of its own, commented `'record: …'`: it names its
owning circle, `circle`, a foreign key into core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)), the root's, the
assembly's, unless the write that makes it names another. A tenure
reads as core's structure reads ([who reads the
structure](../../core/feats/circle/index.md#who-reads-the-structure)). A
placing names the project's circle, the one its power is asked over and
the one its tenures are held in.

## Reads

membership-project reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): project's `project.portfolio` and membership's `membership.roster`, each reading as its reader, with a member's name from core's `person.person`, and `membership.active`, whether a person is an active member on a day. It reads the tenures by core's `circle.seat`. `membership_project.pot` reads as its reader too, so a project's pot shows only to whoever reads the project.

Its reads of a project's members read its tenures by `circle.seat`, each of a project its reader reads by `project.portfolio`, so its project members show to a reader of either end, a member its reader cannot read, by `membership.roster` and `person.person`, as Restricted, by its role's words alone, never their address or their name: a project's lead, on the project's page, shows such a member as Restricted, their address and name null, and its project members show each such member as a Restricted row after those they read, each drawn in the page's Related as Restricted, a lead or a member. It reads only the project members of a project its reader reads, so a reader of the members alone sees no project member of a project they do not read. `_tests/reads.test.ts` (`cella test slice membership-project`) holds each as a reader of the project alone, of the members alone and of both. A share is a record of its own, not a link, and shows as its own row's policies say.

Its share's trigger reads the project by project's `project.pinned`, which locks its row FOR UPDATE as its reader. Its guards read them as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `membership-project:project:share` | bounded on `budget` | `set-budget`, capped by its limit on `amount` | all or nothing | spends a right set in advance; waits only when what is left runs out |
| `membership-project:project:place` | confluent | `manage-project` | each item alone | the last placing written stands, independent of who edits the project |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a call's shares are one split of the
budget, granted all or none, each item seeing what the items before it
spent, so a call that spends past what is left grants nothing; a placing
of several projects sets each one it can. A call of several is one
entry, signed once; a call of one is the entry it always was. Its api
names the writes `shareProject` and `placeProject`, each its verb and
the entity it writes. Its reads of each project's pot and each member's
shares take the ids they read and answer one value for each, in their
order, the active members a share or a seat may go to read once for the
call. A share is in its project's currency, and one naming another is
refused, `<project> is budgeted in <currency>, and this share is in
<currency>`.

Each form on a project's page declares its fields beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a share's
`member` and its `amount`, money typed in the base currency, each
required; a placing's `lead`, empty for no one, and `members`, their
addresses comma-separated. So `cella membership-project share --help`
lists them, and a flag or a field none declares is refused before
anything is signed.

Two shares granted at once each pass a check of what is left, and
together may exceed it: the label is bounded, the budget the right they
spend. At rung 1 the server serialises them under the project's lock; at
rung 2 a device holds its share of the budget offline.

The graft also attaches `membership_project.covers` to
`project:project:budget`: a budget never falls below the shares already
granted from it, which is why setting a budget is ordered.

Each guard's conditions are membership-project's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)):
a placing's project is there, and not archived, and each person it
names an active member. Whether a budget covers
its shares reads every share of the project, several records, so
`membership_project.covers` is `sqlOnly`. The guard from rules says
its rules' words, their reason and their fix with the values it read,
the project by the id the payload names and the day it was archived,
and a person who is no active member by no name, since the log keeps
the reason, so a refusal reads the same in the preview and from the notary. The
driver, `server/drivers/pg/rules.ts`, lists each guard it registers,
and `_tests/conformance.test.ts` (`cella test conformance
membership-project`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

A placing's guard reads, past the project, whether each person it names
is an active member on the verdict date, by `membership.active`: one
who is not is refused, the lead first, then the members in their order.

`002-powers.sql` registers the power in `cella.power`, and the
membership feat checks it. A placing and a share bind no record past their
project but a member, which is no end, as a person is, so each is
judged over the project's circle alone, never the member's:
`002-powers.sql` declares the placing's `lead` and `members` and the
share's `member` members. A placing registers its project, its
record's own, as an end, the payload's `project` read by
`membership_project.owning(id)`, its circle through project's
`project.portfolio`, by `manage-project`, so the project's circle is
judged as the project holds it; a share registers none
(`circle_person.register_unbound`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`membership-project:project:place` and `membership-project:project:share`
judge their power over the project's own circle, read by
`membership_project.owning_project(jsonb)`, the one
`membership_project.owning(id)` reads, never over a circle their
payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Invariants

- a project's lead and members are active members, of a live project,
  each holding the project's role by a tenure naming it, at most one
  lead a project;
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
[folds](../../../../_corpus/doc/architecture/commands.md#folds)): under the id its entry names, of
its amount, to its member from its project, granted on the day its
entry names, which its entry carries; the graft's trigger judges it
against the member and what is left of the budget again, as it did.

A placing folds by `membership_project.fold_place`
(`server/drivers/pg/005-folds.sql`), which calls core's
`circle.fold_tenures`: its entry carries the tenures it seated and
ended, `tenures`, as core's published tenure write made them, and core
seats and ends each so again, by the seat ids it names, on the entry's
day.
 The op was named
`membership-project:project:crew` before it was renamed `place`, and
changed by expand and contract ([V.
Evolution](../../../../_corpus/doc/architecture/axioms.md#v-evolution)): no
handler writes the old op, which registers no power, and the entries
the log already holds of it carry no tenures, so they fold to nothing.

Its evolve, `shared/models/evolve.ts`, makes the same shares and project
members from its own domain events, `shared` and `placed`, from the
shares and the running tenures of its two roles the founding carried: a share under the id
its entry names, in the currency it names, the coop's base where it
names none, and a placing written whole replacing the one before it,
one of no lead and no members leaving none. `crewed` is the old op's
event, frozen at v1 in `apps/org/events.json`: evolve reads it as
`placed`, so a log holding it replays as one holding `placed`. Its ops'
entries carry their versions, registered in `005-folds.sql` ([domain
events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the folds over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`place` and `share` load, decide, evolve and append, as expense's grafts
do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/`. `place` loads the project, the running tenures of its two roles held
for it, its project members as they make them, and the first person it
names who is not an active member, with the verdict date, a project not there refused there in its guard's
words, "no project p-404"; reads the command as its domain event,
`placed`, by the actor on the verdict date, and evolves the project
members loaded by it; judges the project and the people it names by membership-project's
rules, so one archived is refused though an empty placing seats no one;
and seats the project members evolve leaves, its lead and members
replaced whole, or none, by core's published tenure write: each running
tenure evolve no longer holds ends on the verdict date
(`unseatingHeld`), each it holds that none runs for is seated from it
(`seatingHeld`) in the project's circle, and one still held runs on.
Its entry carries the tenures it seated and ended, `tenures`. A placing is confluent, the last one winning,
so the append checks no version. `share` loads the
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
its shares or in another currency. `_tests/place.test.ts`: the
placing's guard refuses a project missing or archived, and a person who
is not an active member.
`_tests/folds.test.ts`: a share and a placing fold as their entries name
them, the placing's tenures by their seat ids. `_tests/evolve.test.ts`: a fixture log folded by its folds and
replayed by its evolve gives the same shares and project members, row
for row, from what the founding carried. `_tests/writes.test.ts`: a
share is granted under the id it claims and one beyond the budget
refused; a placing seats a lead and two members as tenures naming the
project, read back so, a second replaces them whole, ending those it
drops and keeping one it names again, and one of none empties them; a
project not there or archived, and a person who is no active member,
are refused.
`_tests/conformance.test.ts` holds its guards equal to its rules and
replays a fixture log holding `shared`, `placed` and the old op's
`crewed` at every version through its upcaster chain into its evolve,
`crewed` emptying what `placed` set. `_tests/intended.test.ts`: a pick
of the lead or the members shows the project members it sets at once,
by its evolve, by name in the order the page reads them, the read
untouched for a refusal to return to; one of no lead and no members
shows none; one naming a member not active, and any other write,
predict none. `_tests/reads.test.ts`: a project's lead and project
members, read as a reader of the project alone, show its members of
another circle as Restricted, their address and name null, after the
project members they read; as a reader of the members alone, none; and
as a reader of both, or read whole, each whole.

## Shell

Adds to each project what was shared out (a hidden column); to a
project's page its People property, its project members, the lead and
the rest, whose popover sets them, a lead or a member its reader cannot
read drawn in its Related as Restricted, linking nowhere, and on its
Budget tab its shares,
what is left, and the form that grants one; to a person's Membership
tab, the shares they hold. A pick in the popover shows the project
members at once, in the property and the popover, by its extension's
`intends`, its own evolve over its own data on the project
(`intended`), the pick posted through the record as a form's write is
(the kit's `useIntend`); a refusal returns it to the project members
last read and says why ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).
Granting a share is a create, its id the server's, so it shows once it
settles.

## Code

Membership-project is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a project's pot, its shares and a member's, its actions, its rules and its evolve; `./models` |
| `server/ports/` | interfaces | `Places`, what its handlers need of storage and of core's tenures |
| `server/handlers/` | handlers | `place` and `share`, each taking a list and handed its port, and `placing` and `sharing`, one item's write each |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Places` port, the project and its project members loaded, a share's id claimed, and the placing seated through core's published tenure write and the share appended over `membership_project.share`;
 its reads of each project's pot and each member's shares; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice on projects and people, its writes bound to the pg driver, its analytical contract and `against`; `./api` |
| `client/components/` | components | `ProjectMembers`, `Shares` and `Held` |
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

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `membership_project.shares` to the analytics shell: the shares of each project's pot granted to members. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
