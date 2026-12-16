+++
title = "document-membership"
updated = 2026-12-14
+++

Who has read the coop's texts: a member marks a document's binding
version read, which is what joining asks of a new member. Declared by
the `membership` feat.

## Schema

`document_membership` (`server/drivers/pg/`):

- `document_membership.reading`: a version, a member and the day they read
  it, once each, with no foreign key into either feat.
- `document_membership.texts`: for each member, every document's binding
  version, its latest adoption, and the day they read it, or none; a
  later adoption asks a new reading. It reads as its reader, so it shows only the records its reader reads.

The app role may select, insert and keep a reading's first day; the
guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `document-membership:version:read` | confluent | `mark-read`, every person's right | each item alone | a fact a person states of themselves, the invitee's as a member's; marking a version read again changes nothing |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/actions.ts` declares
`atomic`, as the table says: a reading of several versions marks each
one it can. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `readVersion`, its
verb and the entity it writes. Its read of a member's texts takes the
addresses it reads and answers one value for each, in their order.

## Guards

- `document_membership.reads`, on `document-membership:version:read`: the
  reading is the actor's own, of a version that exists, marked on the
  verdict date.
  A reading of a version not there is refused by the handler before
  anything is written, in the guard's words, `no version <id>`, with its
  fix, to name a version the coop adopted.

The guard's conditions are document-membership's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), the
list above in that order; a member reads a version once, so the guard
reads the version and the member's reading of it as one row each. The
driver, `server/drivers/pg/rules.ts`, lists the guard with the columns its
rules read, and `_tests/conformance.test.ts` (`cella test
conformance document-membership`) holds its `WHEN`s equal to its rules
compiled, and refusing and allowing as `decide` does over generated
states.

## Folds

A reading folds by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture.md#folds)), at version 1: the member's reading of the
version on the entry's day; one marked already keeps its first day, as
its handler keeps it.

## Tests

`_tests/reading.test.ts` (`cella test slice document-membership`): the
texts each member is to read, a new adoption asking a new reading, and
the guard outside a write.

## Code

Document-membership is laid out ([laid out](../../../../_corpus/doc/architecture.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a reading, its labels and its rules |
| `server/ports/` | interfaces | `Reading`, what its write needs of storage |
| `server/handlers/` | handlers | `read`, taking a list, handed the port, and `reading`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Reading` port (`reading.ts`), a version's circle and a reading kept; its reads of a member's texts; and its rules compiled to its guard's SQL |
| `server/api/` | api | its slice and its write bound to the pg driver (`writes.ts`); `./api` |
| `client/components/` | components | `Texts` |
| `client/api/views/` | app | its extension of the people collection, which the shell mounts; `./app` |

Its write reaches the database only through the `Reading` port,
opened on the write's transaction
([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

On a person's page, under Joining, the texts the coop adopted, whether
they read each, and marking one read, their own.

## Lanterne

The ten members read the internal rules' third version before the
assembly adopted it on 20 June 2026; Inès has not marked it read yet. The
statutes, generated from the assembly's policies, are the other text to
read, `statutes@2` since 20 June 2026; no member has marked them read.
