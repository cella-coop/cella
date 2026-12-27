+++
title = "contact-project"
updated = 2026-12-24
+++

Whom a project is for: a client, a contact holding the client role
([contact](../../feats/contact/index.md#the-client-role)). A project
without a link is the coop's own, not invalid. Declared by `project`.

## Schema

`contact_project` (`server/drivers/pg/`): `contact_project.commission`, a project and the
contact it is for, by id, with no foreign key into either feat. A trigger
refuses a project or a contact that does not exist, and a contact that
is no client, naming it and saying to set its client role (SQLSTATE
`09000`). The
app role may select, insert and update; the guards role may select.

`commission` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link a project to the contact it is for and are no records of their
own, so it keeps no circle of its own and declares its ends, `project =
project.project.id, contact = contact.contact.id`. It takes core's
policy `ends`, so a commission reads where the project and the contact
both read, each under its own feat's row-level policies, in its own
circle. A link's write names the project's circle, the one its power is
asked over. Its reads read it through core's `circle.linked` instead,
the commissions either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a
commission shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`contact-project:project:link` judges its power over the project's own
circle, read by `contact_project.owning_project(jsonb)`, never over a
circle its payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

contact-project reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): project's `project.portfolio` and contact's `contact.named`, each reading as its reader; its trigger, judging a write as its member reads, reads them too.

Its reads of a commission read it through `circle.linked`, so a commission shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its name:

- whom a project is for, on the project's page, shows a contact its reader cannot read as Restricted, a client, linking nowhere, its id and name null;
- the projects' Client column names such a contact Restricted, with no id, so the project shows on no contact's Projects tab;
- the projects a contact commissioned, on the contact's page, show a project its reader cannot read as a Restricted row after those they read, its id, title, days and budget null, drawn in its Related as Restricted, a project.

Each reads only a commission whose own record its reader reads: a project's client only of a project they read, a contact's projects only of a contact they read. `_tests/reads.test.ts` (`cella test slice contact-project`) holds each as a reader of the project alone, of the contact alone and of both.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `contact-project:project:link` | confluent | `manage-project` | each item alone | the last writer wins; a project is for one client |

`002-powers.sql` registers the power in `cella.power`, and the
membership feat checks it. A link binds its contact too, so it also
needs `edit-contact` over the contact's circle: `002-powers.sql`
registers that end, the payload's `contact` read by
`contact_project.bound(contact)`, the contact's owning circle, with
`circle_person.register_binding`, and core's guard on the power judges
both circles, the project's first, refusing an actor who lacks
`edit-contact` over the contact's, naming its circle and what would fix
it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a link of several projects links each one
it can, and a project named twice in a call ends linked as its later
item says. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `linkProject`, its
verb and the entity it writes. Its reads of whom a project is for and
what a contact commissioned take the ids they read and answer one value
for each, in their order, the clients one may link read once for the
call.

Linking a project declares its fields beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): `contact`, the
client the project is for, required. So `cella contact-project link
--help` lists it, and a flag or a field none declares is refused before
anything is signed.

## Invariants

- a commission's project and contact exist, and the contact is a client
  when the link is made.

## Folds

A link folds by `contact_project.fold_link` (`server/drivers/pg/003-folds.sql`,
[folds](../../../../_corpus/doc/architecture/commands.md#folds)): the project its entry names, for
the contact it names, linking again moving it; the graft's trigger
judges both sides again, as it did.

Its evolve, `shared/models/evolve.ts`, makes the same commissions from
its own domain event, `commissioned`, from the commissions the founding
carried, the last link of a project winning. Its op's entries carry the
version of `commissioned`, registered in `003-folds.sql` ([domain events
over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`link` loads, evolves and appends, as expense's grafts do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/link.ts`. It loads the project and its commission,
with the verdict date, a project not there refused there in its
trigger's words, "no project p-404"; reads the command as its domain
event, `commissioned`, by the actor on the verdict date, and evolves the
commission loaded by it; and appends the commission evolve leaves,
moving the project from any contact it was for. Contact-project declares
no rules: its trigger judges the append as the notary settles it,
refusing a contact that does not exist or is no client. A link is
confluent, the last one winning, so the append checks no version.

## Tests

`_tests/folds.test.ts` (`cella test slice contact-project`): a project
folds linked to its client and linked again to another, and a contact
that is no client is refused. `_tests/evolve.test.ts`: a fixture log
folded by its fold and replayed by its evolve gives the same
commissions, row for row, from the commissions the founding carried.
`_tests/link.test.ts`: a project is linked and moved, and a project not
there or a contact that is no client is refused, leaving the commission
as it was. `_tests/conformance.test.ts` holds that it registers no
guard, so no refusal of its says words of its own
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)),
and replays a fixture log holding `commissioned` at every version
through its upcaster chain into its evolve. `_tests/reads.test.ts`: whom a project is for, the Client
column and a contact's projects, read as a reader of the project alone,
show its contact as Restricted, as a reader of the contact alone show
its project as a Restricted row, and as a reader of both show each
whole.

## Code

Contact-project is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, whom a project is for and the projects a contact commissioned, and its evolve |
| `server/ports/` | interfaces | `Commissions`, what its handler needs of storage |
| `server/handlers/` | handlers | `link`, taking a list, handed the port, and `linking`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Commissions` port, the project and its commission loaded and the commission appended; its reads of whom a project is for and what a contact commissioned; and its replay equality, `against` |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/api/views/` | app | its extension of the projects and contacts collections, which the shell mounts; `./app` |

`link` reaches the database only through the `Commissions` port, opened on the reader's connection for what a write loads, an end not there or one its actor cannot read refused there in the words a missing one's refusal gives ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and on the write's transaction for the rest ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to each project the contact's name, a record of the contacts, so
it is drawn as their chip in the list's line under the title and as a
card field of the projects' gallery, and to a project's page the client,
or Restricted where its reader cannot read the contact, with the form
that links it, whose picker offers the clients not archived and no
other contact; to a contact's page, in a Projects tab, the projects it
commissioned: the projects collection scoped to the contact, by a
hidden client id column, which names the contact it is `of`, as its
jump in Related counts them, and in its Related a project it
commissioned that its reader cannot read, as Restricted
([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)).

## Lanterne

Each of the eight client projects is for the contact its title names:
the Halles shop for Les Halles Paysannes, the town website for Ville de
Clairval, and so on. The three the circles run for themselves, the
statutes, the 2027 pipeline and the books' move, are for no contact.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `contact_project.commissions` to the analytics shell: which contact commissioned each project. It shows each end's circle, `circle`, the project's, and `contact_circle`, the contact's, and is scoped by `circle`, so a commission shows in its project's circle, never always the assembly's. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
