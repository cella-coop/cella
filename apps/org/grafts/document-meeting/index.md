+++
title = "document-meeting"
updated = 2026-12-22
+++

A meeting's minutes, written as a document in the block editor.
Declared by the `meeting` feat.

## Schema

`document_meeting` (`server/drivers/pg/`): `document_meeting.minutes`, a meeting and
the document its minutes are, by their ids, with no foreign key into
either feat; one document a meeting, one meeting a document. A trigger
refuses either side not existing. The app role may select and insert;
the guards role, `cella_guards`, may select.

`minutes` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link a meeting to the document its minutes are and are no records of
their own, so it keeps no circle of its own and declares its ends,
`meeting = meeting.meeting.id, document = document.document.id`. It
takes core's policy `ends`, so a meeting's minutes read where the
meeting and the document both read, each under its own feat's row-level
policies, in its own circle. Its reads read it through core's
`circle.linked` instead, the minutes either of whose ends their reader
reads ([reading](../../core/feats/circle/index.md#reading)), so
minutes show to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Reads

document-meeting reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): meeting's `meeting.calendar`, and document's `document.written`, `document.versions` and `document.adopted`, each reading as its reader. Its guard reads only its own minutes.

Its reads of minutes read them through `circle.linked`, so minutes show to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its title:

- a meeting's minutes, on its page, kept in a document its reader cannot read, show as Restricted: its Minutes property names them so, linking nowhere, and its Minutes panel says so, with no action, every field of them null and their draft never read;
- the meeting a document minutes, on the document's page, shows a meeting its reader cannot read in its Related as Restricted, a meeting, linking nowhere, every field null.

Each reads only minutes whose own record its reader reads: a meeting's only of a meeting they read, a document's only of a document they read. `_tests/reads.test.ts` (`cella test slice document-meeting`) holds each as a reader of the meeting alone, of the document alone and of both.

## Commands

Beginning the minutes is the meeting feat's `meeting:meeting:minute`,
which this graft replaces on a meeting's page with a write that also,
the first time, starts their document, the document feat's `creating`,
in one transaction under one verdict: `minutes-<meeting>`, its draft
opening on the meeting's card, a heading for who was present and one
for each item of the agenda, as the actor's edit. After that, the
minutes are the document already kept. From then on they are written as
any document is, live, by the `edit` write, and saved as versions.

Beginning the minutes takes a list of items and answers one shape,
`Called` ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)): what
applied, the items' values in the call's order; what was refused, each
item by its place with its reason and fix; and the one entry that logged
the call. The graft has no label of its own: its command is the meeting
feat's, atomic as its label declares, `false`, so a call begins the
minutes of every meeting it can. Its api names the write `minute`, the
meeting feat's command it replaces, and its action is `plural`
(`@cella/org-db`). Its reads by id, `onMeeting` of meetings and
`onDocument` of documents, take the ids they read and answer one value
for each, in their order, the meetings' summaries read once for the
call.

Beginning the minutes declares its form's fields beside its reader,
none, its record the meeting, so the command takes no flag but its
record's, and a field it names is refused before anything is signed
([rest](../../../../_corpus/doc/architecture/shells.md#rest)).

## Guards

- `document_meeting.keeps`, on `meeting:meeting:minute`: a write naming
  a document names the meeting's own minutes.

The guard's condition is document-meeting's rule, declared once as data
in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)). The
driver, `server/drivers/pg/rules.ts`, lists the guard with the columns its
rule reads, and `_tests/conformance.test.ts` (`cella test conformance
document-meeting`) holds its `WHEN` equal to the rule compiled and its
`THEN` to its words, and refusing and allowing as `decide` does, in
the same words, over generated states. The guard says its rule's
words, its reason and its fix with the document and the meeting the
payload names, so a refusal reads the same in the preview and from the
notary: `rate-card-2027 is not the minutes of ag-2026-06-20. Name the
meeting's own minutes.` ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Minutes bind as written unless their circle adopts them by motion
(the meeting feat's setting); then they are adopted as any document is,
by `document-motion`'s adoption of a version by its hash, cited by a
motion of the circle. This graft adds nothing to adoption.

## Folds

A minute folds by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1, after the meeting feat's
fold of the same entry: the first time, the document the minutes are
kept in, started by the document feat's `document.fold_creating` from
the creation the entry carries, and the minutes tied to the meeting;
after that the entry carries no creation, and the fold writes nothing.

Its evolve, `shared/models/evolve.ts`, makes the same minutes from its
own domain event, `kept`, which a minute's entry is where it carries a
creation, by the meeting it names and the document the creation
starts, and from the minutes the founding carried; a second set of
minutes for one meeting it refuses, as the table's key does. The
minute's entries carry the version of `kept`, registered in
`002-folds.sql` beside document's `started` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`minute` loads, decides, evolves and appends, as expense-file's
handlers do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)),
in `server/handlers/minute.ts`. It runs the meeting feat's own minute,
`minuting`, which loads, evolves and appends the meeting; then loads
the minutes the meeting keeps, and where it keeps them already, the
entry carries no creation and the graft writes nothing. Else it starts
the document by the document feat's `creating`, reads the command as
its domain event, `kept`, by the actor on the verdict date, evolves the
minutes from none, judges them by document-meeting's rule, refusing in
the rule's own words, and appends them. The guard judges the write
again as the notary settles it, the authority.

## Code

Document-meeting is laid out ([laid out](../../../../_corpus/doc/architecture/package.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a meeting's minutes, its rules and its evolve |
| `server/ports/` | interfaces | `Minuting`, what its write needs of storage |
| `server/handlers/` | handlers | `minute`, taking a list and handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Minuting` port (`minuting.ts`), the minutes a meeting keeps loaded and the minutes appended; its reads of minutes; its rules compiled to its guard's SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its analytical contract, its write bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Minutes` |
| `client/api/views/` | app | its extension of the meetings and documents collections, which the shell mounts; `./app` |

Its write reaches the database only through the `Minuting` port,
opened on the write's transaction
([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

- A meeting's overview holds its minutes in a panel after its body,
  its agenda in the tab after it: the minutes' draft read with the
  document feat's `Reader`, its embeds drawn through core's embed
  socket, the meeting's card and each motion's; how many
  versions they have and which is adopted; and a link to write them in
  the editor. Until they are begun, beginning them, a create: the
  document the server makes no page shows before it stands, so the
  minutes show once it settles and the extension declares no `intends`
  ([immediate
  intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).
- The minutes open on the meeting's card, an embed of its Ref,
  `meetings/<id>`, which the meeting feat plugs into core's embed socket
  ([embeds](../../../../_corpus/doc/architecture/shells.md#embeds)); this graft
  draws no embed. A document's page names the meeting it minutes, in
  its Related, or Restricted where its reader cannot read it.

## Lanterne

The minutes of the assembly of 20 June 2026, `minutes-ag-2026-06-20`,
version 1 saved on 22 June: the meeting's card, who was present, and the
2025 accounts and the internal rules each with the motion that decided
them, m-2026-006 and m-2026-007. The assembly adopts its minutes, and
none adopts them yet: the 31 October assembly has them on its agenda.

Slice tests: the junction's sides, and the guard. `_tests/evolve.test.ts`
(`cella test slice document-meeting`): a fixture log folded by its fold
and replayed by its evolve gives the same minutes, row for row, from the
minutes the founding carried. `_tests/conformance.test.ts` replays a
fixture log holding `kept` at every version through its upcaster chain
into its evolve. `_tests/reads.test.ts`: a meeting's minutes and the
meeting a document minutes, read as a reader of the meeting alone, show
the document as Restricted, as a reader of the document alone show the
meeting as Restricted, and as a reader of both show each whole.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `document_meeting.minuted` to the analytics shell: which document holds each meeting's minutes, and each end's circle, `circle`, the meeting's, and `document_circle`, the document's. It is scoped by `circle`, so a meeting's minutes show in its meeting's circle. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
