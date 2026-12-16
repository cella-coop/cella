+++
title = "contact-project"
updated = 2026-12-14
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

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `contact-project:project:link` | confluent | `manage-project` | each item alone | the last writer wins; a project is for one client |

`002-powers.sql` registers the power in `cella.power`, and the
membership feat checks it.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/actions.ts` declares
`atomic`, as the table says: a link of several projects links each one
it can, and a project named twice in a call ends linked as its later
item says. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `linkProject`, its
verb and the entity it writes. Its reads of whom a project is for and
what a contact commissioned take the ids they read and answer one value
for each, in their order, the clients one may link read once for the
call.

## Invariants

- a commission's project and contact exist, and the contact is a client
  when the link is made.

## Folds

A link folds by `contact_project.fold_link` (`server/drivers/pg/003-folds.sql`,
[folds](../../../../_corpus/doc/architecture.md#folds)): the project its entry names, for
the contact it names, linking again moving it; the graft's trigger
judges both sides again, as it did.

## Code

Contact-project is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, whom a project is for and the projects a contact commissioned |
| `server/ports/` | interfaces | `Commissions`, what its handler needs of storage |
| `server/handlers/` | handlers | `link`, taking a list, handed the port, and `linking`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Commissions` port, the link and the project's circle; and its reads of whom a project is for and what a contact commissioned |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`) and its analytical contract; `./api` |
| `client/api/views/` | app | its extension of the projects and contacts collections, which the shell mounts; `./app` |

`link` reaches the database only through the `Commissions` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to each project the contact's name, a record of the contacts, so
it is drawn as their chip in the list's line under the title and as a
card field of the projects' gallery, and to a project's page the client with the form that links
it, whose picker offers the clients not archived and no other contact;
to a contact's page, in a Projects tab, the projects it commissioned:
the projects collection scoped to the contact, by a hidden client id
column, which names the contact it is `of`, as its jump in Related counts them
([record page
layout](../../../../_corpus/doc/architecture.md#record-page-layout)).

## Lanterne

Each of the eight client projects is for the contact its title names:
the Halles shop for Les Halles Paysannes, the town website for Ville de
Clairval, and so on. The three the circles run for themselves, the
statutes, the 2027 pipeline and the books' move, are for no contact.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `contact_project.commissions` to the analytics shell: which contact commissioned each project. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
