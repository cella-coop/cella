+++
title = "contact-invoice"
updated = 2026-12-14
+++

Who an invoice bills: a client, a contact holding the client role
([contact](../../feats/contact/index.md#the-client-role)). An invoice
without a link is unbilled, not invalid; it still carries the name it
bills as text. The invoice copies the name and address it bills when it
is issued, so a contact's later update never changes an issued invoice,
and the link changes nothing printed on it.

## Schema

`contact_invoice` (`server/drivers/pg/`):

- `contact_invoice.billing`: an invoice and the contact it bills, by id, with
  no foreign key into either feat. A trigger refuses an invoice or a contact
  that does not exist, and a contact that is no client, naming it and
  saying to set its client role (SQLSTATE `09000`), so a refused link
  leaves no row.
- `contact_invoice.standing`: what each contact owes and is owed, per
  currency, in its minor units, summed from `invoice.standing` over its
  invoices in that currency, never one sum of unlike currencies; its
  Owes and Credit columns show each currency's amount in its own, and
  its page one Owes figure per currency. `credit` is what the coop owes back:
  Vélo Solidaire's overpayment on F-2026-0051 shows here. It reads as its reader, so it shows only the records its reader reads.

The app role may select, insert and update; the guards role, `cella_guards`,
may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/contact-invoice/link` | confluent | each item alone | the last writer wins; an invoice bills one client |

- **link** links an invoice to a client, or moves the link; a contact
  that is no client is refused.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/actions.ts` declares
`atomic`, as the table says: a link of several invoices links each one
it can, and an invoice named twice in a call ends linked as its later
item says. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `linkBilling`, its
verb and the entity it writes. Its reads of whom an invoice bills and
the invoices a contact is billed by take the ids they read and answer
one value for each, in their order, the clients one may link read once
for the call.

## Folds

A link folds by `server/drivers/pg/003-folds.sql` ([folds](../../../../_corpus/doc/architecture.md#folds)):
the invoice linked to the contact its entry names, or moved to it.

## Invariants

- a billing's invoice and contact exist, and the contact is a client
  when the link is made.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| link | `issue-invoice`: linking an invoice to whom it bills is invoicing | Julien, as finance |

`002-powers.sql` registers it in `cella.power`, and the membership
feat checks it.

## Code

Contact-invoice is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, whom an invoice bills and the invoices a contact is billed by |
| `server/ports/` | interfaces | `Billings`, what its handler needs of storage |
| `server/handlers/` | handlers | `link`, taking a list, handed the port, and `linking`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Billings` port, the link and the invoice's circle; and its reads of whom an invoice bills and what a contact is billed |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`) and its analytical contract; `./api` |
| `client/api/views/` | app | its extension of the invoices and contacts collections, which the shell mounts; `./app` |

`link` reaches the database only through the `Billings` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to the invoices the client each bills, a column a table shows
once a view does, drawn as the contact's chip; to an invoice's page the
client it bills, or that it is unbilled,
with the form that links it (`link`), whose picker offers the clients
not archived and no other contact; and to the contacts what each owes,
from `contact_invoice.standing`, and to a contact's page, in an Invoices tab, the invoices
that bill it: the invoices collection scoped to the contact, by a
hidden client id column, which names the contact it is `of` ([record page
layout](../../../../_corpus/doc/architecture.md#record-page-layout)).

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `contact_invoice.billings` to the analytics shell: which contact each invoice is billed to. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
