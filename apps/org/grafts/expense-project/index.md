+++
title = "expense-project"
updated = 2026-12-14
+++

The project an expense was spent for, to bill on to its client; an
expense under no project is the coop's own. Declared by `expense`.

## Schema

`expense_project` (`server/drivers/pg/`): `rebill`, an expense and its project, each by
id; `spent`, what each project's members spent for it, approved and
pending, per currency, never one sum of unlike currencies; its
`totals`, the reports', reads the base's alone until foreign exchange
is built. `spent` sums every expense filed on a project for every reader, declared `audience: shared by project`.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

`expense-project:expense:rebill` (confluent, `claim-expense`, every employee's right): files an expense
under a project, replacing any it was under; the last filing wins.

## Guards

- `expense_project.files`, on the write: the expense is the actor's own,
  neither refused nor reimbursed, and the project exists and is not
  archived.
  A filing of an expense not there is refused by the handler before
  anything is written, in the guard's words: `no expense <id>`.

The guard's conditions are expense-project's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), the
list above in that order. The driver, `server/drivers/pg/rules.ts`, lists
the guard with the columns its rules read, and
`_tests/conformance.test.ts` (`cella test conformance
expense-project`) holds its `WHEN`s equal to its rules compiled, and
refusing and allowing as `decide` does over generated states.

## Folds

A filing folds by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture.md#folds)): the expense
its entry names under its project, replacing any it was under, as its
payload, the expense and the project, keeps them.

## Tests

`_tests/folds.test.ts` (`cella test slice expense-project`): an
expense folds filed under its entry's project, the last filing winning.

## Code

Expense-project is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, the project an expense is filed under and a project's spending, and its rules |
| `server/ports/` | interfaces | `Rebills`, what its handler needs of storage |
| `server/handlers/` | handlers | `rebill`, handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Rebills` port, the expense's circle and its filing; its reads of an expense's project and a project's spending; and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`) and its analytical contract; `./api` |
| `client/components/` | components | `Project` and `Spent` |
| `client/api/views/` | app | its extension of the expenses and projects collections, which the shell mounts; `./app` |

`rebill` reaches the database only through the `Rebills` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds an expense's project to the list, the coop where it is under none,
and to its page, a panel of its overview with the form to file it; and to a project's Budget
tab, what was spent for it.

## Lanterne

Sofia's print proofs are billed on to Maison Ferrand's packaging,
Thomas's train to Clairval's site, Chloé's coffee to Nuvola's retainer.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `expense_project.rebills` to the analytics shell: which project each expense is rebilled to; and `expense_project.totals`, each project's expenses, approved and reimbursed or still pending, in cents. `expense_project.rebills` is scoped by `circle`, the circle that owns each row, and `expense_project.totals` is shared by `project`. `expense_project.totals` is counted: `expense_project.totals_contributions` holds what each person filed on each project, read by expense's powers, which only the port reads, to withhold a project from a reader where open books does not share it ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)). Each of its views but the contributions is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
