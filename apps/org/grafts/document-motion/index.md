+++
title = "document-motion"
updated = 2026-12-24
+++

Adoption by motion: what content of which document a motion asks to
adopt, the statutes frozen anew as a motion adopts or ends a policy, and
motions drawn inside documents. Declared by the `document` feat.

## Schema

`document_motion` (`server/drivers/pg/`): `document_motion.adoption`, a motion
and the document it asks to adopt, by their ids, with the content it
adopts named by its canonical hash (the BLAKE3 the database gave the
version) and the version the proposer read it in: a view of the actions
of the `adopt` kind, each joined to the version it names. The action is
the motion feat's row and a version never changes, so the graft reads
both and keeps no copy. The app role and the guards role, `cella_guards`,
may select. It reads as its reader, so a reader who reads no motion of a circle reads none of the versions it adopted, nor their hashes.

It registers the `adopt` kind with the motion feat (`server/drivers/pg/002-adopt.sql`):
an action naming a version, which the New form picks from the versions
this graft adds to the motions' `about`.

The graft keeps no table, so it holds no circle of its own ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): what a
motion adopts reads where its action and its version both read, each in
its own feat's circle.

## Reads

document-motion reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): motion's `motion.docket`, `motion.actions`, `motion.options` and `motion.messages`, and document's `document.written`, `document.versions`, `document.adopted`, `document.adoptions` and `document.generating`, each reading as its reader. `document_motion.adoption` reads as its reader too, so a reader sees a motion's adoption only where they read both the motion's action and the version it names. Its guards read them too, run as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Guards

- `document_motion.asks`, on `motion:motion:propose`: each action
  to adopt names a version, and no two name versions of one document.
- `document_motion.options`, on `motion:motion:propose`, registered by
  `motion.register_ask_guard` so a motion put by any write is judged
  alike: each option linking a document names a version there, of the
  document its Ref names, hashing as the option names it, as an action
  to adopt is judged as it is carried out: `statutes@2 does not hash as
  option 2 of m-2026-031 names it. Link the version the option was
  written on.` It reads several records, so it is `sqlOnly`.
- `document_motion.adopts`, on `document:document:adopt`: the cited
  motion asks to adopt this document, and the version adopted hashes as
  the motion names it. The members consented to content, not to a row:
  a version saved later with other content is refused, one holding the
  same content is not.

- `document_motion.links`, on `motion:message:post`: each link a
  message gives names a document or one of its versions
  (`document_motion.linked`).

`links` reads the document each link names, so `motion:message:post`
binds the document too ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
the graft registers the op's `links` end, each link its payload names,
by `circle_person.register_binding`, the circle of the document it
names, or of the version's document, read through document's published
queries, `document.written` and `document.versions`, by
`document_motion.bound`, and asked `edit-document`, the power document
names over its records. Core's guard on the power judges `discuss` over
the motion's circle, then `edit-document` over each linked document's
circle in the payload's order, and refuses at the first the actor
lacks, naming that circle; a link naming a document the actor cannot
read is refused as one not there.

Each guard's conditions are document-motion's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
cited motion is there, its action asks to adopt the document, the
version is there, and it hashes as the action names it, in that order.
`asks`, over each action a proposal carries, and `links`, over each link
a message gives, read several records, so both are `sqlOnly` whole. The
driver, `server/drivers/pg/rules.ts`, lists each guard document-motion
registers, and `_tests/conformance.test.ts` (`cella test conformance
document-motion`) holds each guard's `WHEN`s equal to its rules
compiled and the `THEN`s of `adopts` to their words, and refusing and
allowing as `decide` does, in the same words, over generated states.
`adopts` says its rules' words, their reasons and their fixes with the
motion, the document and the version the payload names, so a refusal
reads the same in the preview and from the notary: `rate-card-2027@2
does not hash as mo-1 names it. Adopt a version holding the content the
members voted on.` ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

An adoption cites its motion: this graft registers
`document:document:adopt` by `motion.register_cite`, with its power, `adopt-document`, a collective mandate of the motion's circle, and the motion feat,
which counts the roll, attaches its guard `motion.carried`, that the motion closed and
passed. This graft reads no roll:
it never needs to. That the version is the document's
and its base has not moved is the document feat's guard (`base: 'adopted'`).

Adopting rate-card-2027@2 under m-2026-011 so passes four guards, each at
the lowest level that sees what it checks: the document's base, the
motion's content, the roll's outcome, and coordination's collective
`adopt-document`.

It registers `document:document:generate` by `motion.register_cite` too, with `adopt-policy`, since the statutes are generated as their policies are adopted
(`server/drivers/pg/005-generate.sql`), so the motion feat's guard `motion.carried` holds the
statutes' generation to a motion that closed and passed; that the motion
adopted or ended a policy of the document's circle that day, and that
the version reads its policies, are the document feat's guard.

## Folds

A proposal folds by `server/drivers/pg/007-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1. What a motion asks to adopt is
its action, which the motion feat's fold writes and `adoption` reads, so
this fold writes nothing: it checks each action to adopt names a version
and no two name versions of one document, as `document_motion.asks`
judged it when it was proposed, and each option linking a document
links a version hashing as it names, as `document_motion.options` judged
it, and refuses otherwise, saying what it
found.

Its evolve, `shared/models/evolve.ts`, makes what `adoption` reads of a
proposal from its own domain event, `adopting`, which it reads of each
`motion:motion:propose` by the part of the entry its fold reads: each
action of the `adopt` kind, by its motion and its place among the
motion's actions, and the version it names, from the actions the
founding carried; it refuses an action to adopt naming no version, as
the fold does, and leaves the version's document, which is the document
feat's, to the fold's check. The entries of `motion:motion:propose`
carry the version of `adopting`, registered in `007-folds.sql` ([domain
events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to `adoption`, by each
motion's and version's count, over every e2e scenario folded ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
The graft has no command of its own, so no handler loads, decides,
evolves and appends: its reaction changes the document feat only by
calling its published write.

## Reaction

On `motion:policy:adopt` and `motion:policy:end`, in the write's
transaction: each document generated from the policies of the circle the
policy is of, as the statutes are from the assembly's, is generated
anew by the document feat's `generate`, an effect citing the adoption
or the ending, its actor whoever signed it, and citing the motion, from
the policies in force on the day the adopted policy applies or the ended
one ends, or on the day the adopted version reads where that is later
(`server/handlers/generate.ts`). A policy of a circle no document is
generated from makes no write. The request names the motion's action,
`n`, so the reaction reads the policy it adopted or ended.

The graft declares no command of its own, so no label of its declares
`atomic`; its reaction calls the document feat's plural `generate` with
one item for each document it generates. Its reads by id take the ids
they read and answer one value for each, in their order: what motions
ask to adopt, of motions or of documents; a motion's page, each version
it adopts in full and the version it would replace, and the documents
its discussion links; and a document's page. Each reads in a fixed
number of queries for the call, however many ids it is handed, the
versions and their documents for every motion together
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Tests

`_tests/evolve.test.ts` (`cella test slice document-motion`): a fixture
log of proposals, their motions and actions written as the motion
feat's fold writes them, folded by its fold and replayed by its evolve
gives what `adoption` reads, row for row, from the actions the founding
carried. `_tests/conformance.test.ts` (`cella test conformance
document-motion`) holds its guards equal to its rules and replays a
fixture log holding `adopting` at every version through its upcaster
chain into its evolve. `_tests/bound.test.ts`: a post linking a document
of a circle the actor holds no `edit-document` over is refused, naming
that circle, and let once they hold it; a link by a version's id binds
its document's circle, a post linking nothing binds none, and a link
naming no document is refused as one not there. `_tests/options.test.ts`: an option linking a version that hashes as
it names is let, and one naming another hash, a version not there or
one of another document than its Ref is refused, by its guard and by
its fold.

## Code

Document-motion is laid out ([laid out](../../../../_corpus/doc/architecture/package.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | an adoption, its rules and its evolve; `./models` |
| `server/ports/` | interfaces | `Generating`, what its reaction needs of storage |
| `server/handlers/` | handlers | `changed`, the reaction to a policy adopted or ended, handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Generating` port (`generating.ts`), the documents generated from a circle's policies; its reads of adoptions, by the motions or documents it is handed; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its reaction bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Adoption` and `Linked` |
| `client/api/views/` | app | its extension of the motions and documents collections, which the shell mounts; `./app` |

Its reaction reaches the database only through the `Generating` port,
opened on the connection it is handed
([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

- On a motion's Overview, a panel after its proposal, the version it asks to adopt, in full: read
  with the document feat's `Reader` from the version's canonical form as
  the database computed it, with its version id, its hash and the version
  it would replace, or the day it was adopted.
- Among a motion's properties, each option's document (`pinned`, read
  through motion's `motion.options` as the reader): `Option 2` and the
  document's title with the version it pins, opening the document's
  Versions tab, never its latest; `Restricted` where the reader reads no
  document of its circle, its title never shown.
- In a motion's discussion, the `document` embed: each link drawn by
  its document's title, linking to its page.
- On a document's page, the motions that adopt its versions. A motion
  inside a document is an embed of its Ref, which the motion feat plugs
  into core's embed socket
  ([embeds](../../../../_corpus/doc/architecture/shells.md#embeds)); this graft
  draws no embed, and joins the two for the versions motions adopt.

- On the New motion form, `Adopt a document version`, with the versions
  to pick from, newest first by document: a meeting's minutes among them,
  which a circle that adopts its minutes (the meeting feat) adopts this
  way. The adoption itself, once the
  motion passes, is the document's `adopt` write, which the shell does
  not offer yet. An option linking a document picks from the same
  versions, `pins`, each carrying its document's Ref and its hash, which
  the option names as the version it pins.

## Lanterne

m-2021-001 adopted the policies `statutes@1` reads on 1 March 2021, and
m-2026-007 the rules `statutes@2` adds on 20 June 2026.
m-2026-007 adopted internal-rules@3 on 20 June 2026; m-2026-011 asks to
adopt rate-card-2027@2, by its hash, coordination's motion, open until
9 November while Malik objects. The rate card's version 2 embeds
m-2026-011.
