+++
title = "contact-invoice"
updated = 2026-12-24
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

`billing` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its
rows link an invoice to the contact it bills and are no records of
their own, so it keeps no circle of its own and declares its ends,
`invoice = invoice.invoice.id, contact = contact.contact.id`. It
takes core's policy `ends`, so a billing reads where the invoice and
the contact both read, each under its own feat's row-level policies,
in its own circle. A billing's write names the invoice's circle,
the one its power is asked over. Its reads read it through core's
`circle.linked` instead, the billings either of whose ends their reader
reads ([reading](../../core/feats/circle/index.md#reading)), so a
billing shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`contact-invoice:billing:link` judges its power over the invoice's own
circle, read by `contact_invoice.owning_invoice(jsonb)`, never over a
circle its payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/contact-invoice/link` | confluent | each item alone | the last writer wins; an invoice bills one client |

- **link** links an invoice to a client, or moves the link; a contact
  that is no client is refused.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a link of several invoices links each one
it can, and an invoice named twice in a call ends linked as its later
item says. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `linkBilling`, its
verb and the entity it writes. Its reads of whom an invoice bills and
the invoices a contact is billed by take the ids they read and answer
one value for each, in their order, the clients one may link read once
for the call.

## Folds

A link folds by `server/drivers/pg/003-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
the invoice linked to the contact its entry names, or moved to it.

Its evolve, `shared/models/evolve.ts`, makes the same billings from its
own domain event, `billed`, from the billings the founding carried, the
last link of an invoice winning. Its op's entries carry the version of
`billed`, registered in `003-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`link` loads, evolves and appends, as expense's grafts do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/link.ts`. It loads the invoice and its billing, with
the verdict date, an invoice not there refused there in its trigger's
words, "no invoice F-2099-0404"; reads the command as its domain event,
`billed`, by the actor on the verdict date, and evolves the billing
loaded by it; and appends the billing evolve leaves, moving the invoice
from any contact it billed. Contact-invoice declares no rules: its
trigger judges the append as the notary settles it, refusing a contact
that does not exist or is no client. A link is confluent, the last one
winning, so the append checks no version.

## Tests

`_tests/client.test.ts` (`cella test slice contact-invoice`): only a
client is billed, an issued invoice keeps the name it billed, linking
again moves an invoice and one not there is refused, leaving no row.
`_tests/evolve.test.ts`: a fixture log folded by its fold and replayed
by its evolve gives the same billings, row for row, from the billings
the founding carried. `_tests/enabling.test.ts`: a link is refused until
its circle enables contact and invoice. `_tests/conformance.test.ts`
holds that it registers no guard, so no refusal of its says words of
its own ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)),
and replays a fixture log holding `billed` at every version through
its upcaster chain into its evolve. `_tests/reads.test.ts`: `standing` reads each end as its reader, read whole a contact and what its invoice leaves owed, and a reader in no circle no row; and whom an invoice bills, the Client column and a contact's invoices, read as a reader of the invoice alone, show its contact as Restricted, as a reader of the contact alone show its invoice as a Restricted row, and as a reader of both show each whole.

## Invariants

- a billing's invoice and contact exist, and the contact is a client
  when the link is made.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| link | `issue-invoice`: linking an invoice to whom it bills is invoicing | Julien, as finance |

`002-powers.sql` registers it in `cella.power`, and the membership
feat checks it. A link binds its contact too, so it also needs
`edit-contact` over the contact's circle: `002-powers.sql` registers
that end, the payload's `contact` read by `contact_invoice.bound(contact)`,
the contact's owning circle through contact's `contact.named`, with
`circle_person.register_binding`, and core's guard on the power judges
both circles, the invoice's first, refusing an actor who lacks
`edit-contact` over the contact's, naming its circle and what would fix
it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
In Lanterne, Julien holds `issue-invoice` as finance and `edit-contact`
as a member.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: a contact through contact's `contact.named` and an invoice through invoice's `invoice.readable`, `invoice.booked`, `invoice.billing` and `invoice.standing`, each reading as its reader; the Billings port's `ends` and `load` read an invoice and its circle through `invoice.readable`. The trigger on `billing` reads both ends as the write reads them; `standing` reads each end as its reader, so a contact or an invoice its reader cannot read is none of what it sums.

Its reads of a billing read it through `circle.linked`, so a billing shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its name:

- whom an invoice bills, on the invoice's page, shows a contact its reader cannot read as Restricted, a client, linking nowhere, its id and name null;
- the invoices' Client column names such a contact Restricted, with no id, so the invoice shows on no contact's Invoices tab;
- the invoices a contact is billed by, on the contact's page, show an invoice its reader cannot read as a Restricted row after those they read, its id, label, day, currency, amounts and state null, drawn in its Related as Restricted, an invoice; its Owes figure sums only the invoices its reader reads.

Each reads only a billing whose own record its reader reads: an invoice's client only of an invoice they read, a contact's invoices only of a contact they read. `_tests/reads.test.ts` (`cella test slice contact-invoice`) holds each as a reader of the invoice alone, of the contact alone and of both.

## Code

Contact-invoice is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, whom an invoice bills and the invoices a contact is billed by, and its evolve |
| `server/ports/` | interfaces | `Billings`, what its handler needs of storage |
| `server/handlers/` | handlers | `link`, taking a list, handed the port, and `linking`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Billings` port, the invoice and its billing loaded and the billing appended; its reads of whom an invoice bills and what a contact is billed; and its replay equality, `against` |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/api/views/` | app | its extension of the invoices and contacts collections, which the shell mounts; `./app` |

`link` reaches the database only through the `Billings` port, opened on the reader's connection for what a write loads, an end not there or one its actor cannot read refused there in the words a missing one's refusal gives ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and on the write's transaction for the rest ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

Linking an invoice declares its field beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): `contact`, the
contact it bills, required. So `cella contact-invoice link --help` lists
them, and a flag or a field none declares is refused before anything is
signed.

## Shell

Adds to the invoices the client each bills, a column a table shows
once a view does, drawn as the contact's chip; to an invoice's page the
client it bills, that it is unbilled, or Restricted where its reader
cannot read the contact,
with the form that links it (`link`), whose picker offers the clients
not archived and no other contact; and to the contacts what each owes,
from `contact_invoice.standing`, and to a contact's page, in an Invoices tab, the invoices
that bill it: the invoices collection scoped to the contact, by a
hidden client id column, which names the contact it is `of` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)).

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `contact_invoice.billings` to the analytics shell: which contact each invoice is billed to. It shows each end's circle, `circle`, the invoice's, and `contact_circle`, the contact's, read from each feat's own contract, `invoice.invoices` and `contact.contacts`, never its tables, and is scoped by `circle`, so a billing shows in its invoice's circle, never always the assembly's. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
