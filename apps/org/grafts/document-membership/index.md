+++
title = "document-membership"
updated = 2027-01-01
+++

Who has read the org's texts: a member marks a document's binding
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

`reading` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link a member to a version they read, on a day, and are no records of
their own, so it keeps no circle of its own and declares its ends,
`version = document.version.id, member = membership.member.address`. It
takes core's policy `ends`, so a reading reads where the version and the
member both read, each under its own feat's row-level policies: an
invitee reads their own, since they read their own membership. A
reading's write names the version's circle, the one its power is asked
over. A member's texts read their readings through core's
`circle.linked` too, the readings either of whose ends their reader
reads ([reading](../../core/feats/circle/index.md#reading)), so a
reading shows to a reader of the member, its version as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

document-membership reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): membership's `membership.roster`, and document's `document.written`, `document.versions` and `document.adopted`, each reading as its reader. `document_membership.texts` reads as its reader too, so it lists a member's text only where its reader reads both the member and the document. A member's texts, `texts`, list after them each reading of the member's of a version its reader cannot read, read through `circle.linked`, as a Restricted row: its document, title, version and adoption null, by its role's words alone, its day the reading's own; the Texts block draws it as Restricted, linking nowhere, and offers it no Mark read. They read only the readings of a member their reader reads; no page lists a version's readers, so a reader of the version alone reads none. `_tests/reads.test.ts` (`cella test slice document-membership`) holds it as a reader of the member alone, of the document alone and of both. Its guard reads them as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `document-membership:version:read` | confluent | `mark-read`, a mandate scoped `holder` the org grants (Lanterne: every circle's members) | each item alone | a fact a person states of themselves, the invitee's as a member's; marking a version read again changes nothing |

A reading is this graft's own record, in the circle of the version it
is of, judged there by `mark-read`, and binds nothing past it but its
member, which is no end, as a person is. Its one end is the version,
its record's own: `001-document-membership.sql` registers the payload's
`version`, read by `document_membership.owning(id)`, its circle through
document's `document.versions`, by `mark-read`, so the version's circle
is judged as the version holds it, and declares its `member` by
`circle_person.register_unbound` ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`document-membership:version:read` judges its power over the version's
own circle, read by `document_membership.owning_version(jsonb)`, the
one `document_membership.owning(id)` reads, never over a circle its
payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

It registers whose record it concerns, the member its payload names,
read by `document_membership.whose(jsonb)` (`circle.lets_own`,
`004-own.sql`), so core's guard on `mark-read` judges whose it is: a
mandate scoped to its holder covers only the actor's own
reading.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a reading of several versions marks each
one it can. A call of several is one entry, signed once; a call of one
is the entry it always was. Its api names the write `readVersion`, its
verb and the entity it writes. Its read of a member's texts takes the
addresses it reads and answers one value for each, in their order.

Marking a text read declares its field beside its reader, and a
command's flags, and its body in the description, are that field
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): `version`, the version read, required. So `cella
document-membership read --help` lists it, and a flag or a field none
declares is refused before anything is signed.

## Guards

- `document_membership.reads`, on `document-membership:version:read`: the
  reading is of a version that exists, marked on the verdict date. That
  it is the actor's own is core's guard on the power's, as the op
  registers whose record it concerns.
  A reading of a version not there is refused by the handler before
  anything is written, in the guard's words, `no version <id>. Name a
  version the org holds.`

The guard's conditions are document-membership's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order; a member reads a version once, so the guard
reads the version and the member's reading of it as one row each. The
driver, `server/drivers/pg/rules.ts`, lists the guard with the columns its
rules read, and `_tests/conformance.test.ts` (`cella test
conformance document-membership`) holds its `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does, in the same words, over generated states. The guard
says its rules' words, their reasons and their fixes with the version
the payload names, and never the member, so a refusal reads the same
in the preview and from the notary: `no version internal-rules@9. Name
a version the org holds.` ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A reading folds by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1: the member's reading of the
version on the entry's day; one marked already keeps its first day, as
its handler keeps it.

Its evolve, `shared/models/evolve.ts`, makes the same readings from its
own domain event, `read`, from the readings the founding carried, a
member's first reading of a version keeping its day. Its op's entries
carry the version of `read`, registered in `002-folds.sql` ([domain
events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`read` loads, decides, evolves and appends, as expense's grafts'
handlers do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)),
in `server/handlers/read.ts`. It loads the version the command names,
with its circle, the member's reading of it and who writes on the
verdict date, a version not there refused there in the guard's words;
reads the command as its domain event, `read`, by the actor on the
verdict date, and evolves the reading loaded by it, one marked already
keeping its first day; judges the reading evolve leaves by
document-membership's rules, refusing in the rule's own words; and
appends it, nothing where it was marked already. A reading is
confluent, so the append checks no version. The guard judges the write
again as the notary settles it, the authority.

## Tests

`_tests/reading.test.ts` (`cella test slice document-membership`): the
texts each member is to read, a new adoption asking a new reading, and
the guard outside a write, which judges no reading anyone's own, the op
reading whose it is as the payload's member. `_tests/evolve.test.ts`: a fixture log folded
by its fold and replayed by its evolve gives the same readings, row for
row, from the readings the founding carried.
`_tests/conformance.test.ts` replays a fixture log holding `read` at
every version through its upcaster chain into its evolve. `_tests/intended.test.ts`: marking a text read shows it read on the
day at once, by its evolve, one read already keeping its first day, the
read untouched for a refusal to return to; a version the texts do not
hold, and any other write, predict none. `_tests/reads.test.ts`: a
member's texts, read as a reader of the member alone, show their
reading of a version they cannot read as a Restricted row, as a reader
of the document alone show nothing, and as a reader of both show the
text whole.

## Code

Document-membership is laid out ([laid out](../../../../_corpus/doc/architecture/package.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a reading, its labels, its rules and its evolve |
| `server/ports/` | interfaces | `Reading`, what its write needs of storage |
| `server/handlers/` | handlers | `read`, taking a list, handed the port, and `reading`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Reading` port (`reading.ts`), a version's circle and its reading loaded and the reading appended; its reads of a member's texts; its rules compiled to its guard's SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its write bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Texts` |
| `client/api/views/` | app | its extension of the people collection, which the shell mounts; `./app` |

Its write reaches the database only through the `Reading` port, opened on the reader's connection for what a write loads, an end not there or one its actor cannot read refused there in the words a missing one's refusal gives ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and on the write's transaction for the rest
([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

On a person's page, under Joining, the texts the org adopted, whether
they read each, and marking one read, their own; after them, a reading
of a version its reader cannot read, as Restricted. Marking it shows it
read at once, by its extension's `intends`, its own evolve over its own
data on the person (`intended`); a refusal, as of another member's
reading, returns it to the reading last read and says why ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Lanterne

The ten members read the internal rules' third version before the
assembly adopted it on 20 June 2026; Inès has not marked it read yet. The
statutes, generated from the assembly's policies, are the other text to
read, `statutes@2` since 20 June 2026; no member has marked them read.
