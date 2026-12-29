+++
title = "Document"
updated = 2026-12-26
+++

The coop's texts: statutes, internal rules, rate cards, policies and
minutes, written together and adopted by motion. A document is a Loro
tree of blocks that members edit at once; a version is a named, immutable
point in its history, named by the hash of its canonical form; adoption
makes one version the document's binding text. The motion that adopts
it is the `document-motion` graft's. The statutes are written by no one:
they are generated from the assembly's policies in order and frozen
at each adoption ([generated documents](#generated-documents)).

## Entities

| Entity | Fields | Notes |
|---|---|---|
| document | `id`, `title` | its binding version is its latest adoption's |
| update | `n`, `receipt`, `author`, `at`, `bytes` | a Loro update; the draft is their merge |
| version | `id`, `saved`, `snapshot`, `canonical`, `hash`, `plain`, `frontier`, `vv` | the document at a Loro frontier; `id` is `<document>@<n>` |
| comment | `version`, `author`, `at`, `quote`, `anchor`, `text`, `resolved` | on the version as a whole, or on the text it quotes, anchored by Loro cursors |
| adoption | `n`, `receipt`, `version`, `base`, `adopted` | makes a version binding, naming the one it replaces |
| generated | `document`, `circle`, `template` | a document generated from a circle's policies, around its template |
| generation | `document`, `version`, `motion`, `day` | what a generated version cites and the day it reads; a motion is cited by no version but the adopted one and those after it |

## The model

A document is one body of blocks, core's Loro tree ([blocks](../../core/libs/body/index.md)):
its block types, marks, edits and embeds are core's, and a version is
named by the BLAKE3 of the blocks' canonical form
([the canonical form](../../core/libs/body/index.md#the-canonical-form)),
which the database computes from the version's snapshot
(`cella.document_canonical`, `cella.document_hash`,
`cella.document_text`). The server never takes a hash from a client. An
embed in a document shows a record of any feat by its Ref, through
core's embed socket ([embeds](../../core/libs/body/index.md#embeds)): a
motion by the motion feat's card, a meeting by core's, a file by its
preview; this feat knows no motions, meetings or files. The draft's
embeds are the document's Refs in the role `embeds`, "embeds it"
(`server/drivers/pg/008-refs.sql`): every edit's and generation's entry, and a
create's with opening blocks, carries them as `refs`, the whole set the
merged draft holds, which core's reference index restates. An edit or a
generation reads that draft in its turn on the document, an advisory
lock it holds until it commits (`hold`, `holding` in
`handlers/loro.ts`), merging in every update committed since it began,
so concurrent edits restate in the order the log keeps them, each from
the draft as the last left it, and two editors each embedding a record,
or each removing one of two blocks embedding the same one, leave the
index as the merged draft is. Each such write keeps the set on the
document's row too, its `embeds`, which its fold sets from the entry's
`refs`; so a document carried in by the founding, as Lanterne's rate
card, enters the index with the founding, whose entry states its Refs
read from its carried row (`document.carried_embeds`, this feat's
`carried` reading of the role), and the records it embeds show it in
their Linked from before any edit. A record's Linked from names the
documents embedding it; an embed with no record chosen yet, or of a
kind no slice keeps, is none.

## Generated documents

A document may be generated from a circle's policies, as the statutes
are from the assembly's: `document.generated` names the circle, by id
as the policy register names it, and the template, the fixed text of the
coop's legal form, as blocks (the fragments `create` takes). In the
template, an `embed` block of kind `policies` stands where the policies
read, its `ref` a kind (`procedure`, `mandate` or `rule`), or empty for
every kind. Generating replaces each with one `numbered` block per
policy of the circle in force on the day, of its kind, in their order,
its legal wording as it reads. Their order is the register's (`inOrder`
in `@cella/org-policy/api`): each policy where the first policy of its line
reads, by the motion and the action that adopted that one, so a
replacement takes the place of the policy it replaces
([policies](../../../../_corpus/doc/architecture/policies.md)). An
`embed` block of kind `departures`, its `ref` a legal form
(`scop-sarl-fr`), stands where the defaults of that form the circle left,
let lapse or never took read: one `bullet` block each, `Leaves the SCOP
SARL, France default, by m-2026-020/1: <its sentence>.`, `Let the …
default lapse on 2027-06-30: …` where its policy ended by its own
until, or `Never took the … default: …`, in the form's order (`departures` in
`@cella/org-policy/api`), or one paragraph saying the document leaves none
([legal forms](../../../../_corpus/doc/forms.md)).

It changes only as its circle's policies do. Each adoption or ending of
one of them is followed by `generate`, which patches the generated
blocks onto the draft, saves the result as the next version and adopts
it, in one write whose log entry commits to the version's hash: the
document is frozen at each adoption, and every earlier version still
reads. Each generated version keeps the motion it cites and the day it
reads, and a generation never goes back: it cites a motion no version
of the document cites unless the adopted one does, so a motion's
several changes, however many, generate one version each in a row and
an earlier motion is
never cited again once a later one's version is adopted, and reads the later of the day that motion's
change applies and the day the adopted version reads, so a policy
adopted to apply before a change the document already reads lands in
the version that reads them both. An edit, a version or an adoption by hand is refused; a comment is
not. A generated document is carried over with its template, as the
seed carries Lanterne's statutes; no action creates one or changes its
template yet.

Minutes, contracts and letters are not generated: they are ordinary
documents, edited together and adopted as their own text.

## Lifecycle

| Thing | States |
|---|---|
| document | draft (no adopted version) → adopted (some version binds) |
| version | saved → adopted, or superseded when a later version is adopted |
| comment | open → resolved |

Editing never stops: a document with an adopted version keeps a live
draft, and the next adoption names a later version.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/document/create` | confluent | each item alone | a fact; a taken id is refused |
| `POST /api/document/edit` | confluent | all or nothing | Loro merges them |
| `POST /api/document/version` | confluent | each item alone | a version is the document at a frontier; two saves are two versions |
| `POST /api/document/comment` | confluent | each item alone | anchored to the text, needs no notary |
| `POST /api/document/adopt` | ordered | all or nothing | names the adopted version it replaces, not the draft; refused only if that moved on |
| `POST /api/document/generate` | ordered | all or nothing | as adopt: names the adopted version it replaces |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry
that logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: a creation, a version or a comment of
several applies each one that stands, each a fact of its own; an edit
of several applies all or none, its updates one sequence, each built
on the draft the one before it left; and an adoption or a generation
of several applies all or none, the versions a motion makes binding
standing together. A call of several is one entry, signed once; a call
of one is the entry it always was.

- **create** starts a document, named by its title's slug, and may open
  its draft with blocks as the creator's first edit, as a meeting's
  minutes open on the meeting's card and agenda.
- **edit** sends a Loro update. Loro is a CRDT: concurrent edits merge to
  the same document in any order, offline included, with no server
  ruling. An update must import onto the draft and leave it with a
  canonical form.
- **version** saves a snapshot of the document at the frontier the saver
  read, or at the merged draft's, as a numbered, immutable version; the
  log commits to its hash.
- **comment** adds a comment to a version: on the version as a whole,
  quoting nothing, or on text it quotes, anchored by Loro cursors at the
  quote's ends in the block that holds it; a cursor names characters, not
  offsets, so the draft finds the quote however the text around it moves.
- **adopt** makes a version binding. It names the version it adopts and
  the adopted version it replaces (`base: 'adopted'`); the notary refuses
  it if another adoption settled in between. The log commits to the
  adopted version's hash. Edits to the draft after the version was saved
  do not refuse it: the members voted on the version, not the draft.
- **generate** generates a generated document from its circle's policies
  in force on the day a motion's adoption or ending of one of them
  applies, or on the day the adopted version reads where that is later,
  and the defaults of its form the circle left by then, saves it as the next version and adopts it, naming the
  adopted version it replaces, as adopt does. It cites the motion. The
  log commits to the version's hash.

Its forms declare their fields beside their readers, in
`server/api/slice.ts`, and a command's flags, and its body in the
description, are those fields ([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a new document's `title`,
required; an edit's `update`, the editor's Loro update in base64,
required; a comment's `version` and `text`, each required, and
`quote`, none for the whole document; and saving a version none, its
record the document. So `cella document comment --help` lists them,
and a flag or a field none declares is refused before anything is
signed.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `document:document:adopt`, `document:document:create` and `document:document:generate`.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| create, edit, version, comment | `edit-document` | every member, through the `member` role's mandate |
| adopt | `adopt-document`, a collective mandate: the cited motion asks to adopt this content and carried | `ag` for the internal rules, `coordination` for the rate card |
| generate | `adopt-policy`, a collective mandate: the cited motion adopted or ended a policy of the document's circle that day, and carried | `ag` for the statutes |

`002-powers.sql` and `003-create.sql` register `edit-document` in `cella.power`, and the
membership feat checks it as any other: every member holds it
through a mandate on a role every member is seated in, never by
omission, so a non-member's or a suspended member's device is refused.
The power covers every document; a power per document is not built.

## Invariants

The document feat owns:

- a version, once saved, never changes, and is named by its content;
- an adoption names a version of this document;
- the adopted version only moves forward, from the base the adoption
  names; two adoptions from the same base cannot both settle;
- a generated document's version reads every policy of its circle in
  force on its day and no other of its policies, and it changes by no
  hand;
- a generated document's versions cite a motion only in a row, and
  their days only move forward: a motion cited by a version before the
  adopted one and not by the adopted one, or a day earlier than the
  adopted version's, is refused,
  the refusal naming the version that cites it or the day that version
  reads.

What it does not own: that the cited motion asks for this content (the
`document-motion` graft's), that it closed and passed on its roll
(`membership-motion`'s, attached through `motion.cites`), and which
circle a document belongs to (a later `circle-document` graft's; today the
adopting motion names its circle).

## Schema

`document` (`server/drivers/pg/`):

- `document.document`: id and title.
- `document.update`: the draft's Loro updates, numbered by `n` and
  ordered by receipt, then `n`, since one write may append several, as a
  close whose effects generate a document twice; with author and day; one carried over from before the log has no author. The draft is
  their merge, which Loro reaches in any order.
- `document.version`: `<document>@<n>`, numbered next in its document by a
  trigger under a lock on the document (a carried-over version names its
  number); its day; its Loro snapshot, and generated from it its
  canonical JSON, its hash and its plain text, each block a line; and the
  Loro frontier and version vector it was saved at. A snapshot with no
  canonical form cannot be inserted.
- `document.comment`: a version, author, day, quote, anchor (`{ block,
  from, to }`, the cursors in base64), text and whether it is resolved.
  A comment on the version as a whole has neither quote nor anchor, and
  only a quoted comment is anchored. A trigger refuses a quote the
  version's text does not hold, and checks nothing where there is none.
- `document.adoption`: an adoption, numbered by `n`, at its write's
  receipt: the version, its base and the day it was adopted, ordered by
  receipt, then `n`. `document.adopted` is each document's latest. It reads as its reader.
- `document.generated` (`004-generated.sql`): a generated document, the
  circle whose policies it reads, and its template, a JSON array of
  fragments; it never changes.
- `document.generation` (`004-generated.sql`): what each generated version
  cites and reads, one row for each motion it cites: the version, the
  motion and the day whose policies it reads; it never changes. A version `generate` makes cites one motion; one the
  seed carries over cites each motion whose change it first reads.
  `document.reads(base, day)` is the day a generation from `base` reads:
  the later of `day` and the day `base` reads.

Updates, versions and adoptions never change, by trigger; a comment
changes only by being resolved. The triggers raise SQLSTATE `09000`. The
app role may select, and insert updates, versions, comments and
adoptions, and reserves an update's, a comment's and an adoption's number
from its identity before it inserts it, so evolve makes the row under
the number its append writes; the guards role, `cella_guards`, may
select. The app inserts a generation as `generate` makes its version.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`document.document.circle` is the circle the document is owned by, which
its creation names; its updates, versions and adoptions are in its
circle and a comment in its version's, which `document.in_its_circle`
copies into each as it is made. `document.generated.circle` is the
circle whose policies it reads, which it names always. An edit, a
version and a comment name, in their payload, the circle of the row
they make, the document's, read back from it as it is written, which
core's guard of enabling reads.

`document:document:edit` and `document:document:version` judge their
power over the document's own circle, read by `document.owning(jsonb)`;
`document:document:comment` judges its power over the version's own
circle, read by `document.owning_version(jsonb)`; neither over a circle
its payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Guards

- `document.adopts`, on `document:document:adopt`: the write's adoption
  names a version of its document, and its base is the version the latest
  adoption before it made binding, and the version is later than that one.
  A second adoption from the same base is refused; edits to the draft
  never refuse one. It judges `document:document:generate` too.
- `document.generates`, on `document:document:generate`: the document is
  generated; no version of it but the adopted one cites the motion, or
  the refusal names the one that does; the cited motion adopted a policy of its
  circle applying on the write's day or ended one that day; the version
  reads the day `document.reads` gives from the version it replaces, and
  one earlier is refused, naming the day that version reads; and it
  reads, each as a line as it reads (`circle_policy.says`), every policy of the
  circle in force on the day it reads and no other of its policies.
- `document.handmade`, on `document:document:edit`, `:version` and
  `:adopt`: the document is not generated.

Each guard's conditions are document's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order. `adopts` judges generate beside `generates`
and adopt beside `handmade`, so each names its own rules; `adopts`' are
that the write adopted a version the document holds. Whether the motion
changed the circle's policies, whether the version reads those in
force, and the adoption's base and order against the latest adoption
before it, read several records, rules marked `sqlOnly`, their
`WHEN`s SQL's alone. The driver, `server/drivers/pg/rules.ts`, lists
each guard document registers with the columns its rules read.
`_tests/conformance.test.ts` (`cella
test conformance document`) holds each guard's `WHEN`s equal to its
rules compiled and its `THEN`s to their words, a `sqlOnly` rule's
among them, and refusing and allowing as `decide` does, in the same
words, over generated states. Each guard says its rule's words, its
reason and its fix with the values it read, the document, the version
and the motion as the payload names them and the days a generation
reads, so a refusal reads the same in the preview and from the notary:
`statutes@3 reads 2027-02-01, a later day than 2027-01-01. Read the
later of the motion's day and the one the version it replaces reads.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Handlers

`create`, `edit`, `version`, `comment`, `adopt` and `generate`, and
the published writes `creating`, which a graft runs in its own write,
as `document-meeting` begins a meeting's minutes, and `generating`,
which a graft runs once a motion's adoption or ending of a policy
settles. A command maps each item to the write its command makes of
one and runs them as one call (core db's `call`), the atomic its label
declares: item by item, each in its own savepoint. Each item loads
before the call's transaction, so no item's load sees what another
wrote, and a second adoption of one document from one base in a call is
refused as an append over a document moved since its load. An edit's
and a comment's reads before the write, the draft an update imports
onto and the version a quote anchors in, are made for every item before
the call is signed. Each item writes by load, decide, evolve and append
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), its
load as its reader and the rest inside the notary's transaction `write`
opens:

- **Load** reads, as evolve holds them, the document the command names,
  or the version a comment names and its document, with its generated
  row, its binding version, the latest adoption's, and the version an
  adoption names, as the actor reads them, before the write's
  transaction, under every row-level policy they read by; an edit, a
  version, an adoption or a generation of a document not there, or of
  one the actor cannot read, and a comment on a version not there, or
  on one they cannot read, are refused here in the same words, `no
  document <id>` or `no version <id>`, so a refusal never tells that a
  record exists. An edit and a version, which no version guards, read
  the document again on the write's transaction. Inside the transaction
  each reads the write's verdict date and receipt. A creation loads the
  id it claims, its title's slug where it names none, and the circle it
  names, or the root's, inside the transaction; a taken id is refused,
  `a document <id> exists already`. It reserves
  the numbers of the rows the command makes: an update's, a comment's
  and an adoption's from their identities, and a version's the one after
  its document's last, read in the write's turn on the document
  (`hold`), as an edit's and a generation's draft is, so two saves never
  take one number.
- **Decide** judges the command by document's rules (`decide`,
  `shared/models/rules.ts`) over the document as loaded and the version,
  day and receipt the write makes, before evolve: an edit, a version and
  an adoption of a generated document, an adoption of a version the
  document does not hold, and a generation of a document not generated,
  are refused before anything is written, in the rule's words. What only
  SQL judges, as whether an adoption's base is still the binding version,
  is the guards', and so is whether another version cites a generation's
  motion, whose refusal names that version.
- **Evolve** reads the command as the domain event its entry will be
  (`event`), by the actor on the verdict date, and gives the next state
  by document's evolve (`shared/models/evolve.ts`): the document started
  with its opening update, an update appended, a version saved, a
  comment made, its text the commitment the notary makes as it settles,
  an adoption, or a generation's update, version, generation and
  adoption, and the draft's embeds as the write restates them.
- **Append** writes what evolve added, under the numbers the load
  reserved, and the embeds it set. A version's canonical form, hash and
  plain text stay the database's, computed from its snapshot, and an
  update's digest the database's, from its bytes. An adoption and a
  generation are ordered: each appends only where the document's binding
  version is still the one it loaded, its version, so an append over a
  document another adoption moved since writes nothing and is refused,
  `<id> moved on since it was read`. A creation, an edit, a version and
  a comment change nothing they loaded, so they stay confluent and check
  no version.

What each does:

- `create` (confluent) starts the document under its id, and, given
  blocks, pastes them into a new Loro document and appends it as the
  draft's first update, by the creator, committing to its digest.
- `edit` (confluent) checks, before its write, that the update imports
  onto the draft and leaves it with a canonical form (bytes that are not
  are thrown, not logged), appends it with a receipt and submits its
  BLAKE3 digest, its number and its bytes in hex: a document's text is
  the coop's, so the log keeps it as it is.
- `version` (confluent) merges the updates, snapshots the document at
  the given frontier or the latest, and saves it with its frontier and
  version vector; the payload carries the hash the database computed,
  and the snapshot, frontier and version vector in hex.
- `comment` (confluent) anchors the quote, where it has one, in the
  version's snapshot before its write and adds the comment; an empty or
  absent quote comments on the version as a whole. Refused at rung 1 if
  the quote is not in the version. Submits the quote and the anchor as
  they are, each null for a comment on the whole, and the text marked
  personal: a comment is its author's words, personal data of class
  `profile`, so the log keeps its commitment and the vault its value.
- `adopt` (ordered, `base: 'adopted'`) records the adoption with the
  write's receipt on the verdict date and submits `{ document, version,
  hash, base, motion, receipt }`; the cited motion is an id this feat
  does not resolve.
- `generate` (ordered, `base: 'adopted'`) reads the template and the
  circle's policies in force on the day `document.reads` gives from the
  binding version, in their order, generates the blocks
  (`shared/models/generated.ts`), patches them onto the merged draft and
  appends what changed as an update by the actor, saves the snapshot as
  the next version and adopts it on the verdict date, from the binding
  version it loaded, with the generation that cites the motion and that
  day; it submits `{ document, version, hash, base, adopted, receipt,
  motion, day }`.
- `draft(db, document)`: the merged draft's canonical form, for reading.

Its queries by id, `document(db, ids)` and `shown(db, versions)`, take
the ids they read and return their documents' pages and their versions
as the database canonicalised and hashed them, one the reader cannot
read or that is not there left out; `documents(db)` returns every one.

The guards still judge each write as the notary settles it, the
authority.

The handlers reach the database only through one port, `Documents`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for `load` and on the write's
transaction for the rest: `load` reads a document, or a version and
its document, as evolve holds them, as the reader reads them, `claim`
the id a creation claims, with the verdict date and receipt, `by` the
verdict date and receipt, `number` and `next` reserve a row's number, `hold`
takes the write's turn on the document, `updates`, `numbered` and
`since` read its draft, `reads` the day a generation reads, `kinds` the
kinds of record some slice keeps, and `append` writes the next state.
An edit and a comment open it on the reader's connection too, for the
draft and the version they read before their write (`snapshot`). Its pg driver,
`server/drivers/pg/documents.ts`, holds their SQL; the api binds
each handler, and `draft` and `merged`, to it
(`server/api/writes.ts`), so the shell, the `document-meeting`
and `document-motion` grafts and every write a test calls take no port.
`generate` reads the circle's policies through core policy's `inOrder`
and `departures` on the transaction.

`_tests/handlers.test.ts` (`cella test slice document`) signs
each write as a member holding its power: the rows they write are those
their entries replay to by evolve; an edit, a version and an adoption of
no document, an adoption of a version the document does not hold and a
comment on no version are refused before the append; and an adoption
whose document another adoption moved since its load is refused,
`moved on since it was read`. Each command takes a list: a comment
call of several is one entry, signed once, its comment on no version
refused by its place and the others applied, and an edit call one of
whose updates is refused applies none and is no entry.

Loro is core's blocks', and this feat holds no copy of it.

## Live editing

Every member with a document open edits the same draft and sees the
others' edits as they settle. The relay is server-sent events: the
document's stream, `/documents/<id>/live`, opens with one update holding
everything the client lacks by the version vector it sends, then relays
each settled edit; listening starts before the catch-up is read, and what
arrives twice Loro imports once. The browser posts its own edits, every
quarter second while it types, as one update through the document's `edit`
write, sent by the page's `send` and signed as the acting member; offline they wait, and the stream
reopens from the client's version vector, so nothing is missed whatever
order writes committed in. Server-sent events rather than a WebSocket:
edits already go up as signed writes through the remote functions, so the
stream only carries what settled, one way, over plain HTTP the shell
already serves. The relay lives in the server process; a second process
would relay through Postgres's `LISTEN` and `NOTIFY`.

## Folds

Each action folds by `server/drivers/pg/007-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1:
a creation starts the document under its id, with its title and in its
circle, and its opening update, by `document.fold_creating`, which
document-meeting's minutes fold by too; an edit appends the update
under its number and receipt, its bytes the entry's, refusing bytes
whose digest is not the entry's; a version saves the entry's snapshot,
frontier and version vector, refusing a snapshot that hashes otherwise;
a comment adds the comment on the quote and anchor its entry carries,
or on the version as a whole where both are null, its text as its
commitment, and `document.quotes` refuses a quote the folded version
does not hold; an adoption records it from the base it
names; a generation writes, in its order, the update where the draft
changed, the version and its adoption, as the entry carries them.

Its evolve (`shared/models/evolve.ts`) makes the document
feat's state from its domain events as its folds do: a document started
under its id, with its title, in its circle, and its opening update, by
its create or by the creation a meeting's minute entry carries; an
update appended, a version saved, a comment made, an adoption and a
generation under the numbers, and with the bytes, snapshot, frontier
and version vector, its entry names, on its day, each in its
document's circle; the draft's embeds as the last entry restating them
left them; a comment's text as the commitment the log keeps, an
erasure of its author's `profile` data taking it. It refuses a document
started twice, an update, version or adoption of one not there, a
version or number taken, a comment on a version not there and a
generation of a document not generated, as the folds and keys refuse
them. A version's canonical form, hash and plain text, which the
database computes from its snapshot, it leaves out, holding the snapshot
they are computed from, and so it leaves to the folds the refusals that
read them: a snapshot hashing otherwise than its entry, an update
digesting otherwise and a quote the version does not hold. It replays a
log from the rows its founding carried, each event upcast from the
version its entry was written at, as the notary stamped it (`$v`), to
the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
a generated document among
them, and every e2e scenario folded holds it equal to `document.*`,
row for row, each commitment as the fold applied it
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice document`) folds a
fixture log by these folds and replays it by evolve, and finds the same
rows; `_tests/against.test.ts` holds that the comparison names
a row the replay misses, one it holds alone and a changed column.

## Shell

The `documents` collection, with a New form starting an empty document
by its title; a document's page edits the draft in the block editor,
over it one quiet line at the top right saying where the draft stands
(saved as the latest version, or changed since it) and whether this
member's edits are saved, with no heading of its own; `/` adds a block,
which an empty block it holds the caret in, and the last block when
empty, say; the draft's hash as the page was read is among
its Properties. The header's New version opens the shared Dialog,
saying what it saves, the draft as the version it will number, and
whether that is unchanged or changed since the latest one; it ends in
Save version and Cancel, posting `version` and closing on a settled
write, a refusal staying inside with its reason, and Cancel, Escape or
a click outside it saves nothing. Save version shows its result at
once, predicted by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's
answer reads the document again: the next version, numbered after the
latest, saved on the day the page read, named by the draft's hash as
the page read it and not adopted, heads the Versions tab, and the line
over the draft says the draft is saved as the latest version. Refused,
the document returns as read, its versions without it, and the guard's
reason is given. An adoption is no write of this page: the motion that
adopts a version carries it out as it closes, on the motion's page, so
this page predicts none, nor an edit, which the editor draws as it is
typed, nor a comment or a create; a generated document's version,
refused by hand, is predicted by none. Its comments are drawn as every
comment is ([comments](../../core/libs/ui/index.md#comments)), under its
Activity, oldest first: each a card, in its rich text, under the
version it is on and what it quotes, if anything, a resolved one folded
to a line. Under them the comment box is always there, written rich,
and comments on the latest saved version as a whole. Text selected
inside one block of the draft floats a Comment button at the
selection's end, which attaches the selection to the box as its quote,
shown read-only inside the box's top with the version it is on as a
quiet line and a small × that drops it, as Escape in the box does, and
puts the focus in the comment's text; another selection attached
replaces it. A document with no version takes no comment. The box posts
`comment`, by its arrow or Ctrl or Cmd with Enter, and a posted
comment's quote is highlighted in the draft as the page refreshes. Its
page is laid out as `body` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)), the
draft its body; its saved versions are the Versions tab after the
draft. The server renders the draft read-only; the editor takes it
over once the browser holds the Loro document. A generated document's
page reads its draft without the editor or the header's New version,
and says whose policies it is generated from.

The editor is core's blocks' ([the editor](../../core/libs/body/index.md#the-editor)),
mounted over the document's draft with its `edit` action and its live
stream; this feat anchors its comments to quotes, and the editor
highlights them where their cursors still find them. `Reader`, core's
too, draws a version read-only on a motion's page.

The collection's actions are `plural` (`@cella/org-db`): a form's post
calls its command with one item and answers its write's outcome, and a
post of `items`, over REST or by `send`, calls it once with them all,
answering 200 where any applied and 422 where none did, each refused
item by its place with its reason and fix ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)). An edit
call that settles relays each update it applied to everyone with the
document open.

Its pages and blocks draw only the UI core's and core body's own
components: a thread is the UI core's `Conversation`, by its own `id`
rather than a wrapping div naming it, and its reply and comment boxes
are the UI core's `Composer`; no raw element, no `class=`, no
`phosphor-svelte` and no `Intl` of its own. Where a tone is drawn (a
version's Binding, a document's Adopted), it is `document`'s own tone
map (`tone`, `shared/models/document.ts`): adopted is positive, binding; a
draft still subject to change is neutral.

## Tests

- Slice tests (`_tests/`): a version's generated columns and
  immutability, its hash the blocks' canonical form's
  ([blocks](../../core/libs/body/index.md#tests)); a comment on a quote the
  version holds, one on the version as a whole with no quote or anchor,
  and a quote the version lacks refused; and the
  folds (`folds.test.ts`): a document started, edited, saved, commented
  on, with a quote and without, a quote the version lacks refused, and
  adopted, and a generation, each folded from its entry.
- `_tests/intended.test.ts` (`cella test slice document`):
  saving shows the next version, numbered after the latest, dated the
  day the page read, named by the draft's hash and not adopted, all
  else as read; a document never saved shows version 1; a generated
  document's save, an adoption, an edit, a comment and a create are
  predicted by none.
- `_e2e/versioned.test.ts`, the shell's (`cella test e2e versioned`):
  in Chromium, Firefox and WebKit Hugo saves a document he started
  while its posts are held back, and its Versions tab reads version 1
  at once, before anything reaches the log; let through, it settles
  with no mark. With the assembly's members' mandate for `edit-document`
  scoped to Web's records while a second save is held, his write is
  refused, and the document returns to the one version last read, the
  guard's reason given.
- `_e2e/document.test.ts`: concurrent edits, versions named by hash,
  comments by cursor and on the version as a whole, adoption by hash
  under m-2026-011.
- `_e2e/capital.test.ts`: once the assembly adopts new capital terms,
  the statutes' next version is generated and adopted with the new
  sentence where the founding one read, its hash in its log entry and
  recomputed from the version; the earlier version still reads, and an
  edit, a version or an adoption of the statutes by hand is refused.
- `_e2e/generated.test.ts`: a generation never goes back: after
  `statutes@3`, the founding motion and its day cited again are refused
  naming `statutes@1`, which cites it; a motion's two changes, ending
  a policy and adopting another, generate a version each in a row, both
  citing it, the second reading both changes (`forms`); a motion's three
  policy changes generate three versions in a row, each citing it and
  the third reading all three; a motion's second change cited once
  another motion's version is adopted after its first is refused,
  naming the version its first change made; a rule adopted to apply on
  20 December after one adopted to apply on 1 January generates a version reading 1 January, and so both,
  and the January motion, cited again once that version is adopted, is
  refused;
  a motion whose generation never ran, cited later by hand, reads the
  adopted version's day.
- `_e2e/editor.test.ts`: the editor in Chromium, Firefox and WebKit
  (nixpkgs' Playwright browsers), two tabs syncing through the shell:
  typing, Enter and Backspace across blocks, shortcuts, the slash menu and
  its embeds, Tab, Delete, Ctrl-K, arrows, choosing blocks by keys and by
  drag, moving them, reordering by grip with pointer and keyboard, the
  clipboard, composition (driven over CDP in Chromium; elsewhere as the
  events an IME fires), the caret held through the other tab's edits,
  undo of one's own edits, offline edits converging, a block repainted
  after a foreign mutation, and a fuzzer of random keys, compositions and
  remote edits that checks the page shows the model and the tabs
  converge. Then what a walk of the editor in a headless browser found
  broken, each walked again: a new document typed into, and one undone past its
  first block; the caret leaving a code block that ends the document; the
  caret after a picked embed, and its picker browsed by arrow without
  picking; the slash menu near the window's bottom; the drag preview
  holding its text; chosen blocks copied and pasted, and a comment's
  text cut and copied while blocks are chosen, the blocks left in the
  draft and the clipboard holding the text; a comment quoting
  the selection, highlighted once posted; a comment on the document as a
  whole, its attached quote dropped first; and the toolbar following its
  selection as the window narrows. Real IMEs, touch, screen readers and
  right-to-left text are not tested.

## Code

Document is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the document, its versions, comments and adoptions, its domain events and their evolve, what its page's writes intend by it, its actions, a generated document's blocks filled from policies, its tone map and its rules; `./models` |
| `server/ports/` | interfaces | `Documents`, what its handlers need of storage |
| `server/handlers/` | handlers | `create`, `edit`, `version`, `comment`, `adopt` and `generate`, with `creating` and `generating`, each handed its port, and the draft merged, read and held through it |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Documents` port over `document.*`, its reads of documents and versions, its rules compiled to its guards' SQL, and its folded state compared for replay equality |
| `server/api/` | api | its slice, its writes and the draft's readers bound to the pg driver, the live relay and its analytical contract; `./api` |
| `client/hooks/` | hooks | `useDraft`, `useQuote` and `useLazy`, the lazy loading of the draft and its editor |
| `client/components/` | components | the draft and its live editor, the New form, the New version dialog, the comment box and the version history |
| `client/api/` | bindings | the handle of its `documents` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `documentsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `documents` collection and its page, which the shell mounts by spec; `./app` |

## Lanterne

- The statutes are generated from the assembly's policies, around the
  fixed text of a worker co-operative limited company with variable
  capital: `statutes@1`, adopted on
  1 March 2021 with m-2021-001's procedures, mandates and rules, and
  `statutes@2`, on 20 June 2026, once m-2026-007 adopted the internal
  rules' five rules. The seed generates each and adopts it that day.
- The internal rules, version 3, were adopted on 20 June 2026 by
  m-2026-007: remote days, the pay ratio of 1.6, the solidarity rate and
  the clients Lanterne refuses.
- The 2027 rate card has two versions. Version 2 (20 October) embeds
  m-2026-011, adds online shops and raises brand identity to 6 500 €. The
  seed carries each version over as one Loro update from one peer,
  patching the outline onto the one before.
- Each working circle keeps a working text of its own: Web's
  accessibility checklist, embedding m-2026-017, Brand's print
  specifications, Marketing's newsletter style guide, embedding
  m-2026-015, and Operations' month-end close.
- Malik commented on version 2's retainer price, asking whether Nuvola's
  renewal in January keeps the current rate; he objects to m-2026-011,
  which would adopt version 2, by its hash, open until 9 November.

## Queries

The grafts joining document read it only through the queries its server api declares, `server/api/queries.ts`, never its tables: `document.written`, each document by its id and title, `document.versions`, each version, its number and the hash of its content, `document.adoptions`, each adoption of a version, its day and its receipt, and `document.generating`, each document generated from a circle's policies, that circle and its template, views in `server/drivers/pg/009-queries.sql`, and `document.adopted`, each document's binding version, its latest adoption, a view of `server/drivers/pg/001-document.sql`, each reading as its reader under the tables' row-level policies ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). document-meeting, document-membership and document-motion read them, their guards as `cella_guards`, who reads the whole.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `document.documents` to the analytics shell: each document, how many versions it has, when it was last saved and adopted. It is scoped by `circle`, the circle that owns the document. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

A command that names a version loads it as its reader through its published query `document.versions` ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), which reads as its reader, so a version they cannot read is none, as one not there is.
