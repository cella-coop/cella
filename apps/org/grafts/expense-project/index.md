+++
title = "expense-project"
updated = 2027-01-02
+++

The project an expense was spent for, to bill on to its client; an
expense under no project is the org's own. Declared by `expense`.

## Schema

`expense_project` (`server/drivers/pg/`): `rebill`, an expense and its project, each by
id. What each project's members spent for it is its analytical
contract's, `spent`, per currency, and `totals`, the reports', the
base's alone until foreign exchange is built ([analytics](#analytics)).

`rebill` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows link
an expense to the project it was spent for and are no records of their
own, so it keeps no circle of its own and declares its ends, `expense =
expense.expense.id, project = project.project.id`. It takes core's
policy `ends`, so a filing reads where the expense and the project both
read, each under its own feat's row-level policies, in its own circle. A
filing's write names the expense's circle, the one its power is asked
over. Its reads read it through core's `circle.linked` instead, the
filings either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a filing shows
to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

expense-project reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): expense's `expense.claims` and project's `project.portfolio`, each reading as its reader. Its guard reads them as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query. Its analytical contract reads expense's and project's, `expense.expenses` and `project.projects`, as its owner, and the project page reads a project's spending through the port as its reader ([analytics](#analytics)), so no view of it reads as its owner for the app.

Its reads of a filing read it through `circle.linked`, so a filing shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its title:

- the project an expense is filed under, on the expense's page, shows a project its reader cannot read as Restricted, billed on to, linking nowhere, its id and title null and `restricted` set, distinct from the org's own, which is unfiled;
- the expenses' Project column names such a project Restricted, never the org;
- the expenses a project's members spent for it, on the project's Budget tab, show an expense its reader cannot read as a Restricted row after those they read, its id, label, day, currency, amount and status null, drawn in its Related as Restricted, an expense; its totals are read through the port ([analytics](#analytics)).

Each reads only a filing whose own record its reader reads: an expense's project only of an expense they read, a project's expenses only of a project they read. `_tests/reads.test.ts` (`cella test slice expense-project`) holds each as a reader of the expense alone, of the project alone and of both.

## Commands

`expense-project:expense:rebill` (confluent, `claim-expense`, a mandate the org grants, each item alone): files an expense
under a project, replacing any it was under; the last filing wins.

A filing binds its project too, so it also needs `charge-project` over
the project's circle, the power the project feat names to file a record
onto a project: `001-expense-project.sql` registers that end, the
payload's `project` read by `expense_project.bound(project)`, the
project's owning circle, its kind `projects`, with
`circle_person.register_binding`, and core's guard on the power judges
both, the expense's circle first. The expense is an end too, its
record's own: the payload's `expense` read by
`expense_project.owning(id)`, its circle through expense's
`expense.claims`, by `claim-expense`, so the expense's circle is judged
as the expense holds it. A mandate scoped `held` on the project
member role covers the one project its holder holds the role for, so
Sofia files her own expense under the Brand project she is a project
member of, and filing it under another project of Brand's, which she is
no project member of, or by an actor who neither is a project member of
it nor holds the power over its circle, is refused, naming the project's
circle and what would fix it
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`expense-project:expense:rebill` judges its power over the expense's
own circle, read by `expense_project.owning_expense(jsonb)`, the one
`expense_project.owning(id)` reads, never over a circle its payload
names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic` `false`: a filing of several expenses files each one it can. A
call of several is one entry, signed once; a call of one is the entry
it always was. Its api names the write `rebillExpense`, its verb and
the entity it writes. Its reads of an expense's project and a
project's spending take the ids they read and answer one value for
each, in their order, the live projects one may file under read once
for the call.

Filing an expense declares its fields beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): `project`, the
project it was spent for, required. So `cella expense-project rebill
--help` lists it, and a flag or a field none declares is refused before
anything is signed.

## Guards

- `expense_project.files`, on the write: the expense is the actor's own,
  neither refused nor reimbursed, and the project exists and is not
  archived. A rebill names only its expense, so it registers it as its
  actor's own (`circle.lets_actor_own`, `004-own.sql`, `tools/whose.mjs`),
  and core's guard judges a mandate scoped `holder` as the actor's.
  A filing of an expense not there is refused by the handler before
  anything is written, in the guard's words: `no expense <id>. Name an
  expense the org holds.`

The guard's conditions are expense-project's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order. The driver, `server/drivers/pg/rules.ts`, lists
the guard with the columns its rules read, and
`_tests/conformance.test.ts` (`cella test conformance
expense-project`) holds its `WHEN`s equal to its rules compiled and its
`THEN`s to their words, and refusing and allowing as `decide` does, in
the same words, over generated states. Each says its rule's words, its
reason and its fix with the values it read, the expense by its id and
its status, the project by its id and the day it was archived, so a
refusal reads the same in the preview and from the notary: `catalogue
was archived on 2026-09-30. File it under a live project.` A project
its reader cannot read is refused as one not there, `no project <id>.
Name a project the org holds.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A filing folds by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)): the expense
its entry names under its project, replacing any it was under, as its
payload, the expense and the project, keeps them.

Its evolve, `shared/models/evolve.ts`, makes the same filings from its
own domain event, `rebilled`, from the filings the founding carried, the
last of an expense's winning. Its op's entries carry the version of
`rebilled`, registered in `002-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`rebill` loads, decides, evolves and appends, as expense's handlers do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/rebill.ts`. It loads the expense the command names and
the project it names as its reader, before the write's transaction, an
expense not there, or one its actor cannot read, refused there, `no
expense <id>`, in the same words, and a project its actor cannot read
loaded as none, which the rules refuse as they refuse a project not
there ([handlers](../../../../_corpus/doc/architecture/code.md#handlers));
reads the expense's filing and the verdict date inside the transaction; reads the command as its domain event,
`rebilled`, by the actor on the verdict date, and evolves the filing
read by it; judges the filing evolve leaves by expense-project's
rules, refusing in the rule's own words, as an archived project does
with "the project is archived"; and appends the filing, replacing any
the expense was under. A filing is confluent, the last one winning, so
the append checks no version. The guard judges the write again as the
notary settles it, the authority.

## Tests

`_tests/folds.test.ts` (`cella test slice expense-project`): an
expense folds filed under its entry's project, the last filing winning.
`_tests/evolve.test.ts`: a fixture log folded by its fold and replayed
by its evolve gives the same filings, row for row, from the filings the
founding carried. `_tests/rebill.test.ts`: a member files their own
expense under a live project, a second filing replacing the first, and
a filing of another member's expense, under no project or an archived
one, or of an expense refused is refused in its rule's words, leaving
nothing filed. `_tests/conformance.test.ts` replays a fixture log
holding `rebilled` at every version through its upcaster chain into its
evolve. `_tests/intended.test.ts`: filing an expense under a project
shows it filed there at once, by its evolve, the read untouched for a
refusal to return to, one under a project Restricted to its reader shown
filed where it moves; the org's own, a project it does not offer, and
any other write, predict none. `_tests/reads.test.ts`: an expense's
project and the Project column, read as a reader of the expense alone,
show its project as Restricted, never the org; a project's expenses,
read as a reader of the project alone, show the expense as a Restricted
row, its totals the shared sums; and as a reader of both, each whole.
`_tests/bound.test.ts`, core's guard of the power alone judging it: a
project member of Brand's shop files their own expense under it, and
under Brand's fair, which they are no project member of, is refused,
naming Brand; one who is neither a project member of the shop nor holds
`charge-project` over Brand is refused, naming Brand, and let once they
hold it over the org, as finance does.

## Code

Expense-project is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, the project an expense is filed under and a project's spending, its rules, and its evolve |
| `server/ports/` | interfaces | `Rebills`, what its handler needs of storage |
| `server/handlers/` | handlers | `rebill`, taking a list, handed the port, and `rebilling`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Rebills` port, the expense and the project loaded as their reader, its filing read and the filing appended; its reads of an expense's project and a project's spending; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, a function of the shell's analytics port, its write bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Project` and `Spent` |
| `client/api/views/` | app | its extension of the expenses and projects collections, which the shell mounts; `./app` |

`rebill` reaches the database only through the `Rebills` port, opened on the reader's connection for what a write loads, an end not there or one its actor cannot read refused there in the words a missing one's refusal gives ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and on the write's transaction for the rest ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds an expense's project to the list, the org where it is under none
and Restricted where its reader cannot read the project, and to its
page, a panel of its overview with the form to file it, saying
Restricted for such a project; and to a project's Budget tab, what was
spent for it: its totals, approved and pending per currency, read
through the port as the page's reader reads them, exact where they read
every expense in them, where open books shares them otherwise, and said
to be withheld where it does not, or not read, with why, where the port
cannot answer, as on a server with no analytics shell, the rest of the
page drawn all the same; and its expenses, one its reader
cannot read a Restricted row linking nowhere. Filing it under a project shows it there at
once, in the panel and among its related, by its extension's
`intends`, its own evolve over its own data on the expense
(`intended`); a refusal, as of another member's expense, returns it to
the project last read and says why ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).
Filing it under the org's own, no project, shows once it settles.

## Lanterne

Sofia's print proofs are billed on to Maison Ferrand's packaging,
Thomas's train to Clairval's site, Chloé's coffee to Nuvola's retainer.
Its disclosure rule shares what a project's members spent for it where at
least three of them put into it and none more than 80 % of it, with no
limit on two. Whoever's powers read every expense in it reads it exact,
as its mandates stand; a project member role, which would read it exact
to the project's own members, is not yet built.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `expense_project.rebills` to the analytics shell: which project each expense is rebilled to; `expense_project.totals`, each project's expenses, approved and reimbursed or still pending, in cents, the base's alone; and `expense_project.spent`, what each project's members spent for it, approved and pending, per currency, never one sum of unlike currencies, every project a row, one with no expense on it a row of no currency and no figure, which is no one's and reads, so a project its page finds no row of is withheld. `expense_project.rebills` shows each end's circle, `circle`, the expense's, and `project_circle`, the project's, and is scoped by `circle`, so a filing shows in its expense's circle, never always the assembly's; `expense_project.totals` is shared by `project` and `expense_project.spent` by `project` and `currency`. Both are counted: `expense_project.totals_contributions` and `expense_project.spent_contributions` hold what each person filed on each project, approved and pending each apart, the latter by currency, each under a default floor of 5 contributors, the largest at most 50 % and the two largest at most 80 %, read by expense's powers, which only the port reads, to withhold a project from a reader where open books does not share it ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
