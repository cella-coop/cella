+++
title = "File"
updated = 2027-01-01
+++

The files the org keeps: its own papers, members' receipts and members'
records. A file is a record pointing at a blob, core's store of uploaded
bytes ([blob](../../core/feats/blob/index.md)): uploaded once, it never
changes; what it is attached to is the graft's that attaches it. A
worker's employment records are no files: they are attachments on the
worker ([employment](../employment/index.md#attachments)).

## Entities

| Entity | Fields | Notes |
|---|---|---|
| file | `id`, `circle`, `blob`, `class`, `subject?`, `uploader` | `id` is `fi-0001` and up, its number four digits or more, so `fi-10000` follows `fi-9999`, in every list too, which orders ids by their number, never as text; `blob` the blob it points at, whose name, type, size, bytes and BLAKE3 it shows; `class` the retention class of the personal data its blob holds, `none` for the org's own, `subject` whose data it is, and `uploader` who uploaded it: whom the file is shared with, which its row-level policy reads |

A file's name, type, size, bytes and BLAKE3 are its blob's, read through
`blob.held` and `blob.content` for a file its reader reads; it holds at
most what a blob holds, 10 MiB.

## Storage

A file keeps no bytes: its blob does, in core's `blob.blob`, split by
class into parts, each registering its name and bytes under its class
for erasure ([storage](../../core/feats/blob/index.md#storage)). A file
of a personal class is erased with its blob, its row kept.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/file/upload` | confluent, `upload-file` | each item alone | a file of the org's own is a fact, the uploader's; two commute; a mandate the org grants (Lanterne: every circle's members) |

Each of its commands, an upload and a body's save, takes a list of
items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: two uploads commute, so a call of several
stores each one its guards let stand; a body's save is one body at a
time, so a call of several saves all or none. A call of several is one
entry, signed once; a call of one is the entry it always was.

Each form declares its fields beside its reader, an upload's in
`server/api/index.ts` and a body's save's in `server/api/body.ts`, and a
command's flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): an upload's
`file`, required, a file, which a page uploads and a body posted as
JSON does not carry; and a body's save core body's fields, `saved`: its
`snapshot`, required, the `base` it was edited from and each
`contributor`. So `cella file upload --help` lists them, and a flag or
a field none declares is refused before anything is signed.

A personal file comes in through the graft that attaches it, in that
graft's write: a receipt with `expense-file`. It stores it with this
feat's `storing`, which
stores its blob by blob's own `storing` and the file pointing at it, and
commits to it with `committed`. No graft only links a record to a file:
a record's files are its attachments, core's
([enforcement](../../../../_corpus/doc/enforcement.md)).

## Handlers

`upload`, and `storing`, the published write a graft's own write calls
to store a file in it. Each stores by load, decide, evolve and append
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), inside
the notary's transaction `write` opens:

- **Load** finds no file: a file is new. It reserves the file's number
  from `file.number`, names its circle, the root's, and reads who writes
  and the write's verdict date. Its blob is stored first, by blob's own
  `storing`, the database naming its bytes by their BLAKE3, so the file
  has a blob to point at.
- **Decide** reads the command as the domain event its entry will be
  (`event`), the store by the actor on the verdict date, a personal
  file's name and bytes as the commitments the notary makes as it
  settles, and evolves the file by it from none. An upload's is judged
  by file's rules (`decide`, `shared/models/rules.ts`): a file of the
  org's own, uploaded by the actor on its day and holding its bytes; a
  write they refuse is refused before the file is written, in the rule's
  words, its reason and its fix with the values it read. A graft's store is judged by that graft's own guard, which no
  rule of file's names.
- **Evolve** gives the file, made from none.
- **Append** inserts it, under the number the load reserved. Its hash
  stays the database's, computed from its bytes as blob stored them.

The guard, `file.uploads`, and an attaching graft's still judge the
write as the notary settles it, the authority. A body's save stays the
body's: it loads the file as its saver, before the write's transaction,
one they cannot read refused as one not there, in the same words, `no
file <id>`, then locks and saves, and evolves nothing. `upload` and
`saveBody` map their handler over the items they are called with, and
core's db runs them as one call (`call`,
[db](../../core/libs/db/index.md)), each item in a savepoint of its
own, all or nothing as its label declares; `storing` stores one file in
the write of the graft that calls it.

They reach the database only through one port, `Files`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: `load` reads a file as its reader, `claim`
reserves a file's number and
names its circle, with who writes and the verdict date, `append`
inserts the file evolve made, and `lock` and `save` its body. Its pg
driver, `server/drivers/pg/files.ts`, holds their SQL; the api
binds each handler to it (`server/api/writes.ts`), `storing` on
the transaction a graft's write hands it, so the shell, the
`expense-file` graft and every write a test calls take no port.

## What the log keeps

Its entry names the file and its blob. Of the org's own file, its name, its BLAKE3 and its bytes, in base64
as the member signed them, which are no one's, so its entry folds to the
file. Of a personal file, a commitment to its name and to its BLAKE3,
the vault keeping them until erasure
([trust](../../../../_corpus/doc/trust.md#personal-data)), and never its
bytes. The request the member signs holds the bytes themselves, in
base64, so their signature covers the content; the receipt keeps only
its salted digest.

## Who opens a file

`file.opens(id, actor)`, read from the file's own row: the org's own files anyone may; a personal file
the person it concerns and who uploaded it. A graft that sees a power over
what a file records opens it to more: `expense-file` a receipt to whoever
approves or reimburses expenses. The shell serves the bytes at
`/files/<id>/content` only where one of them opens it, as an attachment
unless it is a picture, a PDF or plain text, and sandboxed.

## Embed

A file is previewed inside any body by its Ref, `files/<id>`
(`server/drivers/pg/006-refs.sql`): the feat's plug into core's embed socket, its
page's `embed` (`client/components/Preview.svelte`;
[embeds](../../../../_corpus/doc/architecture/shells.md#embeds)), a card of the
UI core's own `Card`, `Chip`, `Value` and `Meta`: its name linking to
its page, its kind, its type and size, and Open in its header, opening
its bytes, or that they were erased.

## Body

A file keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `file:body:save` (`server/drivers/pg/005-body.sql`), through its own update policy, `changes`, on the terms of `reads`. A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`file.legible`), and `based` refuses one that did not merge the body it replaces.

`file.fixed` leaves the body free: an update that changes no other column, keys included, passes once the record is fixed and when repeated, and one that changes another column beside it is refused as that column alone is.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, and is refused with another column beside it, and by one who does not read the record.

## Guards

- `file.fixed`, a trigger: a file never changes; its blob, by the
  notary's redaction alone.
- `file.stored(id, class, subject)`: why a file is not the one a write
  stored: no such file, or its blob's `blob.stored`, uploaded by the
  actor on the verdict date, of the class and about the subject named,
  and holding its bytes; every attaching graft's guard calls it.
- `file.uploads`, on `file:file:upload`: a file of the org's own,
  stored by this write.

The conditions of `file.uploads` are file's rules, declared once as data
in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)),
`file.stored`'s in that order, of the class `none` and about no one,
which its `WHEN`s write out. The guard says each rule's words, its
reason and its fix with the values it read, the file by the id the
payload names or by its own, its class and the class the write names,
and never the person a file concerns, so a refusal reads the same in
the preview and from the notary: `no file <id>. Name the file the write
uploaded.`, `<id> was not uploaded by this write. Upload it as
yourself.` or `<id> is of class <class>, not none. Upload a file of the
org's own.`. The driver, `server/drivers/pg/rules.ts`,
lists each guard file registers, `file.uploads` with the columns its
rules read and its body's three `sqlOnly`, and
`_tests/conformance.test.ts` (`cella test conformance file`)
holds the guard's `WHEN`s equal to its rules compiled and its `THEN`s to
their words, and refusing and allowing as `decide` does over generated
states, by the same rule and in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).
`file.stored` keeps its own words, which an attaching graft's guard
says.

## Schema

`file` (`server/drivers/pg/`): `file.file`, numbered from `file.number`, each
row pointing at its blob in `blob.blob`; `file.opens`, `file.stored`. The app role
may select and insert; the guards role may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another. An upload
makes the root's file and names no circle: `file` registers
`file:file:upload` the root's by design (`circle.register_rootward`),
so the guard of enabling lets it whatever the root enables.

## Folds

An upload folds by `server/drivers/pg/004-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
the org's own file under the id its entry names, pointing at the blob
it names, which blob's `blob.fold_storing` folds, uploaded by the
entry's actor on its day, with its name, type, size and the bytes its
entry keeps, which must hash to the BLAKE3 it names. The write it
publishes, `storing`, folds by `file.fold_storing`, which an attaching
graft's fold calls as its handler calls `storing`: a personal file's
blob in its class's part, its name and bytes as the commitments its
entry keeps, the bytes' to their BLAKE3, written as erasure leaves them,
its name `redacted` and its bytes null, since a folded scope opens no
commitment. An upload's entry carries the version of file's `stored` and of core's
blob's `hosted`, both registered in `004-folds.sql`, since its fold
makes both ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)).

Its evolve (`shared/models/evolve.ts`) makes the files from
their domain events as these folds do: a file stored under the id its
entry names, of its class and about its subject, with its type and
size, uploaded by the entry's actor on its day, by an upload or by the
store an attaching graft's entry carries (`expense:expense:capture`
with a receipt, and `expense-file:expense:attach`),
which a reader hands it as each graft's fold calls `file.fold_storing`;
the org's own file with its name and the bytes its entry keeps, a
personal file's name and bytes as the commitments the log keeps, an
erasure of its class about its subject taking them. It refuses a file
stored twice, one of a class no part keeps and a personal file's name
or bytes kept plain, as the folds and keys refuse them. A file's hash,
which the database computes from its bytes, it leaves out, holding the
bytes it is computed from, and so leaves to the fold the refusal of
bytes hashing otherwise than their entry names; its circle, which no
entry names and the fold leaves to its default, it leaves out too; and
its body, which `file:body:save` folds apart, is the body's own and left
out. It replays a log from the files its founding carried, each event
upcast from the version its entry was written at, as the notary
stamped it (`$v`), to the latest before evolve sees it ([domain events
over time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `file.file`, row for row, each
commitment as the fold applied it ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice file`) folds a
fixture log by these folds and replays it by evolve, and finds the same
rows; `_tests/against.test.ts` holds that the comparison names
a row the replay misses, one it holds alone and a changed column.

## Tests

`_tests/file.test.ts` (`cella test slice file`): a file points
at a blob named by BLAKE3's reference vector for its bytes, which the
log commits to, and is the file evolve makes from its entry, from
none; it never changes; who opens a file; what `file.stored`
refuses; and a personal file's name and hash are commitments in the log; `folds.test.ts`,
how an upload and a stored personal file fold. A call of two uploads
stores both, each its own file, as one entry signed once.

## Reads

Its query by id, `file(db, ids)`, takes the ids it reads and returns
their files in that order, one the reader cannot read or that is not
there left out; `files` returns every one, and `content` a file's bytes.

Who reads a file at all, and so its blob's name, type, size and bytes, is `file.opens`'s guard made a row-level policy (`server/drivers/pg/003-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)), in place of core's: the org's own files, whoever reads their circle ([reading](../../core/feats/circle/index.md#reading)); a personal file, the person it concerns, who uploaded it and whoever holds a power a graft registers for its class (`file-membership`). A file its reader may not read is none to them: its page and its content answer 404, and no name or size is shown. Its blob is read only through `blob.held` and `blob.content` for a file its reader reads, so file's policy holds for the bytes too. A write's transaction reads every file.

## Shell

The `files` collection, out of the sidebar since a file belongs to the
record it is attached to and reached from the command menu, every file with its kind, size and
day; a file of the org's own uploaded from the New form; and a file's
page, its kind, type, size, uploader, whom it concerns and its BLAKE3, and
a link that opens it; it opens on a File panel, its name, type and size
with Open at its right, or that its bytes were erased, then its Notes,
its body (`panels`, [record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)).
The New form's Upload makes a file, no record a page shows before it
stands, so it shows once it settles ([immediate
intent](../../core/libs/ui/index.md#immediate-intent)), its button
pending as any write's is; a file's page posts no write but its body's
save, so it declares no `intends`.

Its pages and blocks draw only the UI core's own components: its size
is the kit's own `bytes`, never the feat's own formatter, and its
columns are the kit's `Table` and `Value` kinds; no raw element, no
`class=` and no `Intl` of its own. Its class's tone is its own map,
`classTone` in `shared/models/file.ts`, never a literal in a block's markup.

## Code

File is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the file, its classes and their parts, its domain events and their evolve, its actions, its body's save and its rules; `./models` |
| `server/ports/` | interfaces | `Files`, what its handlers need of storage |
| `server/handlers/` | handlers | `upload` and the body's save, `saveBody`, each a call of items, `storing`, and what the log commits to of a stored file, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Files` port over `file.file`, its reads of files and their bytes, its body's reads, its rules compiled to its guards' SQL, and its folded state compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, the form a graft reads a file from, its body's mount, its published query and its analytical contract; `./api` |
| `client/components/` | components | `Upload`, `Kept` and `Preview`, its embed |
| `client/api/views/` | app | its views by core's specs, the `files` collection and its page, which the shell mounts by spec; `./app` |

## Lanterne

The statutes as adopted in 2024, Camille's subscription form on her own
file, and Sofia's and Chloé's receipts on their October expenses, each
pointing at its blob ([the fixture](../../fixtures/lanterne/index.md)).

## Queries

Its published query ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/007-queries.sql`, `file.kept`, reads each file the org keeps, its id, retention class and blob, as its reader reads it, the blob's particulars served behind it by core's `blob.held`, under its row-level policy, so a file its reader may not read is none to it. A graft joining the file feat reads it only through it, never its table ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). It is declared among its calls, in `server/api/queries.ts`, and the web shell serves it as any query.

The grafts joining file call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `file.stored`, why a file is not the one a write says it stored. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `file.classes` to the analytics shell: how many files each class keeps and their size. A file is personal data whole, so only these sums are shared. It is shared by `class`. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
