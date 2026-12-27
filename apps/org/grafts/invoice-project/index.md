+++
title = "invoice-project"
updated = 2026-12-24
+++

Which project an invoice bills work of. An invoice that names no project
is not invalid; it still says what it bills in its label. Declared by
`invoice`.

## Schema

`invoice_project` (`server/drivers/pg/`):

- `invoice_project.charge`: an invoice and its project, by id, with no
  foreign key into either feat. A trigger refuses an invoice or a project
  that does not exist (SQLSTATE `09000`).
The app role may select, insert and update; the guards role may select.

`charge` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows link
an invoice to the project it bills and are no records of their own, so
it keeps no circle of its own and declares its ends, `invoice =
invoice.invoice.id, project = project.project.id`. It takes core's
policy `ends`, so a charge reads where the invoice and the project both
read, each under its own feat's row-level policies, in its own circle. A
link's write names the invoice's circle, the one its power is asked
over. Its reads read it through core's `circle.linked` instead, the
charges either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a charge
shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

invoice-project reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): invoice's `invoice.billing` and project's `project.portfolio`, each reading as its reader; its trigger reads them too. Its analytical contract reads invoice's, `invoice.invoices`, as its owner, `invoiced` among it ([analytics](#analytics)).

Its reads of a charge read it through `circle.linked`, so a charge shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its title:

- the project an invoice bills, on the invoice's page, shows a project its reader cannot read as Restricted, a project, linking nowhere, its id and title null;
- the invoices' Project column names such a project Restricted;
- the invoices of a project, on the project's page, show an invoice its reader cannot read as a Restricted row after those they read, its id, label, day, currency, net and voiding null, drawn in its Budget tab as a Restricted row linking nowhere and in its Related as Restricted, an invoice; the tab's Net sums only the invoices its reader reads; its Invoiced figure is `invoiced`, read through the port as its reader, every invoice charged to the project whoever reads it, or, where the port cannot answer, as a server with no analytics shell, the sum of the invoices its reader reads.

Each reads only a charge whose own record its reader reads: an invoice's project only of an invoice they read, a project's invoices only of a project they read. The projects' Invoiced column, a select the shell joins to the list's rows, sums the invoices of each project its reader reads, through `circle.linked`: a project's whole is read through the port, on its page. `_tests/reads.test.ts` (`cella test slice invoice-project`) holds each read of a charge as a reader of the invoice alone, of the project alone and of both, and a project's Invoiced figure as the port's where it answers.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `invoice-project:invoice:link` | confluent | `issue-invoice` | each item alone | the last writer wins; an invoice bills one project's work |

On an invoice's page the write is the action `charge`, apart from
`contact-invoice`'s `link` on the same page. `002-powers.sql` registers
the power in `cella.power`, and the membership feat checks it. A charge
binds its project too, so it also needs `charge-project` over the
project's circle, the power the project feat names to file a record onto
a project: `002-powers.sql` registers that end, the payload's `project`
read by `invoice_project.bound(project)`, the project's owning circle,
its kind `projects`, with `circle_person.register_binding`, and core's
guard on the power judges both, the invoice's circle first. So Julien,
in finance, who holds `charge-project` over the coop, charges an invoice
to the Brand project; a project member holds it over the project they
hold the role for alone, and one who neither is a project member of the
project nor holds the power over its circle is refused, naming the
project's circle and what would fix it
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`invoice-project:invoice:link` judges its power over the invoice's own
circle, read by `invoice_project.owning_invoice(jsonb)`, never over a
circle its payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a link of several invoices charges each
one it can, and an invoice named twice in a call ends charged as its
later item says. A call of several is one entry, signed once; a call of
one is the entry it always was. Its api names the write `linkInvoice`,
its verb and the entity it writes. Its reads of which project an
invoice bills and a project's invoices take the ids they read and
answer one value for each, in their order, the projects one may name
read once for the call.

Charging an invoice declares its fields beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): `project`, the
project it bills, required. So `cella invoice-project link --help`
lists it, and a flag or a field none declares is refused before
anything is signed.

## Folds

A link folds by `server/drivers/pg/003-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
the invoice charged to the project its entry names, or moved to it.

Its evolve, `shared/models/evolve.ts`, makes the same charges from its
own domain event, `charged`, from the charges the founding carried, the
last link of an invoice winning. Its op's entries carry the version of
`charged`, registered in `003-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`link` loads, evolves and appends, as expense's grafts do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/link.ts`. It loads the invoice and its charge, with the
verdict date, an invoice not there refused there in its trigger's words,
"no invoice F-2099-0404"; reads the command as its domain event,
`charged`, by the actor on the verdict date, and evolves the charge
loaded by it; and appends the charge evolve leaves, moving the invoice
from any project it was charged to. Invoice-project declares no rules:
its trigger judges the append as the notary settles it, refusing a
project that does not exist. A link is confluent, the last one winning,
so the append checks no version.

## Tests

`_tests/enabling.test.ts` (`cella test slice invoice-project`): a link
is refused until its circle enables invoice and project, naming it
again moves the invoice, and an invoice not there is refused.
`_tests/evolve.test.ts`: a fixture log folded by its fold and replayed
by its evolve gives the same charges, row for row, from the charges the
founding carried. `_tests/conformance.test.ts` holds that it registers
no guard, so it says no words of its own, and replays a fixture log
holding `charged` at every version through its upcaster chain into its
evolve. `_tests/intended.test.ts`: naming a project shows the invoice
charged to it at once, by its evolve, and moving it shows the new one,
the read untouched for a refusal to return to; a project it does not
offer, and any other write, predict none. `_tests/reads.test.ts`: the
project an invoice bills, the Project column and a project's invoices,
read as a reader of the invoice alone, show its project as Restricted,
as a reader of the project alone show its invoice as a Restricted row,
none of what its nets sum, and as a reader of both show each whole.
`_tests/bound.test.ts`, core's guard of the power alone judging it: a
project member of Brand's shop charges an invoice to it, and to Brand's
fair, which they are no project member of, is refused, naming Brand; one
who is neither a project member of the shop nor holds `charge-project`
over Brand is refused, naming Brand, and let once they hold it over the
coop, as finance does.

## Invariants

- a charge's invoice and project exist.

That the project is for the contact the invoice bills joins three feats and
is not checked in SQL; the fixture check holds Lanterne to it.

## Code

Invoice-project is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, which project an invoice bills and a project's invoices, and its evolve |
| `server/ports/` | interfaces | `Charges`, what its handler needs of storage |
| `server/handlers/` | handlers | `link`, taking a list, handed the port, and `linking`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Charges` port, the invoice and its charge loaded and the charge appended; its reads of which project an invoice bills and a project's invoices; and its replay equality, `against` |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Invoices` and `Project` |
| `client/api/views/` | app | its extension of the invoices and projects collections, which the shell mounts; `./app` |

`link` reaches the database only through the `Charges` port, opened on the reader's connection for what a write loads, an end not there or one its actor cannot read refused there in the words a missing one's refusal gives ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and on the write's transaction for the rest ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to the invoices the project each charges, a column a table shows
once a view does, drawn as the project's chip; to an invoice's page its
project, or Restricted where its reader cannot read it, and, a panel of
its overview, the form that names it; to a project's page what it
invoiced, among its figures, and its invoices, on its Budget tab, one
its reader cannot read a Restricted row linking nowhere and Restricted
in its Related. Naming the project shows it at once, in
the panel and as the invoice's Project, by its extension's `intends`,
its own evolve over its own data on the invoice (`intended`); a
refusal returns the invoice to the project last read and says why
([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Lanterne

Each of the fifteen invoices names its project: the Halles shop's
milestones 1 to 3 (36 000 € net), Nuvola's four monthly retainers, Vélo
Solidaire's voided invoice and its reissue at the solidarity rate.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `invoice_project.charges` to the analytics shell: which project each invoice charges; `invoice_project.totals`, what each project invoiced, net of VAT and of its voided invoices, in the base alone until foreign exchange is built; and `invoice_project.invoiced`, what each project invoiced, net of VAT and of its voided invoices, per currency, in its minor units, never one sum of unlike currencies, which a project's page reads through the port. `invoiced` reads invoice's contract, `invoice.invoices`, never its table, and is shared by `project` and `currency`: an invoice's net is no person's figure, so the sum is counted by no one, carries no floor and every reader reads it whole ([one release path](../../../../_corpus/doc/26-12-18-one-release-path.md)). `invoice_project.charges` shows each end's circle, `circle`, the invoice's, and `project_circle`, the project's, and is scoped by `circle`, so a charge shows in its invoice's circle, never always the assembly's; and `invoice_project.totals` is shared by `project`. Each of its views is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
