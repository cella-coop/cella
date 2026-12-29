+++
title = "Body"
updated = 2026-12-25
+++

Core's body: free-form content as a Loro tree of blocks, its
canonical form, the edits that change it and the block editor that
draws it, inspired by Notion's block editor, which every slice that
keeps a body builds on. It is a library of org's core,
`apps/org/core/libs/body` (`@cella/org-body`), pure
TypeScript, and no feat: it has no schema, no SQL and no actions of its
own. The document feat keeps its drafts and versions in it
([document](../../../feats/document/index.md)), and the task feat each
task's body ([task](../../../feats/task/index.md)); it knows no slice.

One `Body` (`./app`) draws every record page's body: a slice with one
mounts it on its page (`body: Body`), naming nothing of its own. `Body`
reads the record's collection from the page that renders it, the record
itself (`Bodied`, `./models`: its `snapshot` and `canon`) from `data`,
and its one state (opening, read-only, saving, saved, offline or not
saved, by a banner where it is not simply "saved" and a quiet note by
the editor's foot otherwise) from `useBody(collection, page)`, which
holds the one `BodyState` for the body mounted, over the live session
`Editor` or `Reader` beneath it draws. A slice keeps its own commands
and schema (`BodySave`, `BodySaved`, its save action, its guard) in its
own `models/`, `handlers/` and `drivers/`, read through `Bodied`; it
never holds a `Body` block, a `BodyState` or a `useBody` of its own.
Its save action declares the fields its form reads by body's own
declaration, `saved` (`./models`): the `snapshot`, required, the
`base` it was edited from and each `contributor`, as the editor's
browser posts them
([rest](../../../../../_corpus/doc/architecture/shells.md#rest)).

A page loads the body only where it draws one: `Body` is fetched as
the page first draws it (`lazy`, [loading](../ui/index.md#loading)),
and draws the server's rendering of the record's canonical form, its
`Reader`, which imports no Loro. Its live editor, `Live.svelte`, with
the Loro document, the live session and the block editor, and Loro's
WebAssembly, is fetched once `Body` is mounted and the page has painted
after it hydrated (`LazyState`), so none of it shares the browser's time
with the page's own hydration, and the reader stands until it attaches,
with nothing shifting when it does; a document's draft fetches its own
the same way. What a page reads of a body's canonical form without
editing it, its shape and whether it is `blank`, is in `canon.ts`, and
the kinds of block in `kinds.ts`, neither of which imports Loro.

## The model

A body of blocks is one `LoroTree` (`blocks`). Each node is a block: its data
map holds the block's `type`, the props its type keeps and a `LoroText`,
atomic blocks too, so a change of type never races two peers creating a
text. A block's id is its node's; nesting is the tree's.

| Type | Props | Text |
|---|---|---|
| `paragraph`, `bullet`, `numbered`, `quote` | none | yes |
| `heading` | `level`, 1 to 3 | yes |
| `todo` | `checked` | yes |
| `code` | `language` | yes |
| `divider` | none | no: atomic |
| `embed` | a Ref: `embed`, its kind, the collection's name (`motions`), and `ref`, the record's id | no: atomic |

Marks are Loro's: `bold`, `italic` and `code` expand after the text they
cover, `link` (its address) does not. Every client configures the same
expansion (`createDoc`), since Loro keeps it per document and outside the
history. The edits (`models/edits.ts`) are plain functions that never
commit: split, merge, indent, outdent, move, retype, toggle a mark, paste
fragments, and `patch`, which makes a list of blocks read as an outline
while keeping the blocks that already do. One user action is one commit:
one undo step and one update.

## Embeds

An embed shows a record of any feat inside the blocks, through core's
one embed socket, typed on a core Ref
([embeds](../../../../../_corpus/doc/architecture/shells.md#embeds)): the blocks
hold only its kind and id, and the feat whose collection the kind names
draws it, by the plug its page offers (`EmbedPlug`, `/org-ui`), from
what its collection's read of one item gives the reader. This library
knows no feat's records and no graft draws an embed. The web shell sets
the socket around a record's page (`EmbedSocket`, read by
`useEmbedding`): the plugs, and every Ref the page's data embeds,
resolved as the reader with the page, so the server renders them whole;
a Ref picked since is read in the browser once its block asks.
`Embedded` draws one: by its plug's block, or core's card, `<Kind> ·
<id>` over its title linking to its page, where the plug has none;
Restricted, by its kind's word alone, where the reader does not read
it; unavailable, by its Ref, where no feat offers its kind, retired or
pruned. An editor offers embeds only where its owner stores them as
Refs, which core's reference index keeps (`Editor`'s `embeds`, the
document's draft today); a record's Notes draw the embeds they hold but
offer none, nor take one from a paste, which leaves its embed blocks
out at any depth (`unembedded`, `ts/_tests/paste.test.ts`), so no body
stores an embed its Linked from misses. Where it
offers them, the slash menu offers each plug once; the block it inserts has
a kind and no id yet, and asks which record it shows, its picker
offering the records its collection's index names to the reader, read
again once ten seconds old, so a picker opened later offers a record
made since.

## The canonical form

A body of blocks has a canonical form, and a document's version is
named by its BLAKE3, as `b3sum` computes it: the block tree as JSON per RFC 8785 (JCS),
`{"blocks":[…],"v":1}`, each block in reading order with its `type`, the
props its type keeps, its text as `runs` (each a `text` with its sorted
`marks`) and its `children`; block ids left out, empty runs and children
left out, equal neighbouring runs joined. Numbers are safe integers;
anything else, an unknown type, or bytes that are not a whole Loro
document, has no canonical form. See
[trust](../../../../../_corpus/doc/trust.md#what-a-motion-adopts). A body
is blank (`blank`) where it holds nothing anyone wrote: none, or only
empty text blocks; a divider or an embed is something written. A
record's page offers its Notes as a quiet "Add a note" while its body
is blank ([record page
layout](../../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)).

The database computes it from a Loro snapshot, as a document's version
generates its `canonical`, `hash` and `plain` columns, by the
`cella` extension (`cella.document_canonical`, `cella.document_hash`,
`cella.document_text`, Rust over the `loro` crate pinned to the
`loro-crdt` the browser runs). The server never takes a hash from a
client. `models/canonical.ts` writes the same bytes in TypeScript, so the
editor previews the hash a version saved now would have; the slice tests
hold the two to the same bytes on 300 random bodies.

Loro is `loro-crdt`, pinned to an exact version, in this package only
among the TypeScript packages, and the `loro` crate pinned to it in the
notary's.

## Arriving

A record's page never waits on the live session for its first paint. The
slice that keeps a body reads its own record with one query, in the same
statement as the rest of the row, `cella.document_canonical(body)` beside
it (as the task feat's driver does); that query is the page's own remote
function (`#lib/remote/item.remote.ts`, a SvelteKit `query` from
`$app/server`, never a route `load`, which `ui-check` refuses), awaited in
the page's component, so it runs during SSR and its canonical form is
serialized into the page the server sends: the page shows, and its body
reads, whole, at once, hydration finding the same data already there and
fetching nothing again for it. Only once the page has mounted does
`Body`'s own `BodyState` (or a document's `DraftState`) build the Loro document
from that same read's snapshot and open the live stream
(`/<collection>/<record>/body/live`) to hydrate it for editing: the
`Reader` draws the canonical form the whole time until then, and the
`Editor` takes over once the session has joined and said this browser may
write. A session that joins slowly, or not at all, delays only who may
edit, never what is shown.

## Its WebAssembly

Loro is Rust compiled to WebAssembly, `loro_wasm_bg.wasm`, about 3.6 MB
(840 KB as Brotli). The shell's server imports `loro-crdt` from
`node_modules` at run time and reads the file beside it. The browser
loads it once, the first time a body or a draft mounts, without
blocking its main thread. The shell's Vite config resolves every
browser import of `loro-crdt` to the package's `bundler` entry, never its
`browser` one, which its exports list first
(`cella:loro-crdt-bundler`, `apps/org/core/shells/web/vite.config.ts`). The
`browser` entry reads the file by a synchronous request, which blocks
the main thread while the file is fetched and compiled. It also takes a
request a navigation cut off, status 0 with an empty body, for a file
and compiles it, which Firefox reports as "failed to match magic number".
The `bundler` entry imports the file as an ES module, which Vite
compiles into a `fetch` of the file's URL and
`WebAssembly.instantiateStreaming`. A fetch a navigation cuts off is
abandoned with its page, never compiled.

The dev server serves the file from the pnpm store under `/@fs/`, and
the built server from `/_app/immutable/assets/` under a content hash,
cached for a year, Brotli or gzip where the browser accepts them. Both
serve it whole as `application/wasm`. `_e2e/body.test.ts` runs the
built server alone (`serve()` spawns `build/index.js`); the dev
server's own path is untested by it.

## The editor

The editor (`components/`, its state in `hooks/`) draws each block's text
by hand: Svelte draws the element, never its children. Every
`beforeinput` is refused and made in Loro, with the browser's target
range for grapheme, word and spelling edits; composition is the
exception, owned by the IME until it ends, then inserted at a Loro cursor
taken where it began. A mutation of a block that the editor did not make,
by an extension or a browser's own edit, is undone by painting the block
again from Loro. Its parts:

- `EditorState`: the blocks as views, painting, the caret as Loro cursors
  carried through remote edits, undo per peer, and a block dropped by its
  grip; a draft holding no block, a new document's or one undone past its
  first, is given an empty paragraph with the caret in it, committed
  outside the undo, so there is always a block to type in (two members
  opening an empty draft at once give one each);
- `Input`: typing, Enter, Backspace and Delete across blocks, markdown
  shortcuts (`#`–`###`, `-`, `1.`, `[]`, `>`, ```` ``` ````, `---`), marks
  pending at a caret, and the keys; Enter on a code block's empty last
  line, and ArrowDown on its last line where it ends the document, leave
  the code for a paragraph after it;
- `ChoiceState`: blocks chosen whole (Shift and an arrow at an edge,
  Escape, a grip, a drag leaving its block), deleted, copied, cut, nested
  and moved together; the page hears their copy and cut too, since
  Chromium leaves the selection mirroring them outside the editor, but
  only those fired at that selection: a press outside the editor ends
  the choice, and text selected and copied or cut anywhere else on the
  page, a comment's under Activity or a field's, is that text's, never
  the chosen blocks', which stay in the draft;
- `MenuState`: the slash menu, the plugs the embed socket offers among
  its items, the toolbar over a selection, and Ctrl-K's link in the UI core's
  popover; the menu and the toolbar follow their caret as the window is
  resized or scrolled, and the menu opens above the caret where below it
  would pass the window's edge; an embed's picker, the UI core's `Select`, takes the
  focus, browses by its arrows and picks by a press or Enter, and a pick puts the caret in the
  paragraph after the embed, made where there is none; a code block's
  language is a `Select` too, and a to-do's box the UI core's `Checkbox`;
- `Clipboard`: blocks as fragments, text as runs, both as plain text;
- `SyncState`: the live sync of the draft the slice hands it, and the
  draft's hash;
- `LiveState`: a record's body kept live over its session and saved by
  this browser through the save write the slice hands it (`Live`, the
  same without Svelte, on a clock of its own), whether the session has
  said what this browser may do (`joined`) and whether it may edit, and
  the body's hash.

A body open by several readers shows each collaborator's caret and
selection as they write, in their ink and named beside it, over the
blocks. This is never the live session's: that session, over
`/<collection>/<record>/body/live`, carries only Loro updates and
saves, to this browser's own Loro peer, never a caret; a caret is
carried over the record's own presence stream instead, the shell's
([presence](../../../../../_corpus/doc/architecture/the-shell.md#presence)), the
same way a shared cursor is. `EditorState` keeps this browser's own
caret as it keeps the one it carries through remote edits (`shared`,
by the block it is in and two Loro cursors), none once it leaves the
blocks, and hands it to the record's presence itself, where one is
above it (`usePresent`), encoded, which says it to the others at most
ten times a second, the latest alone, and hears theirs back the same
way; a document's own page, which carries no presence, is handed none
and asks for none. `EditorState.locate` resolves another's caret, by
its block and its two cursors, against this browser's own drawing of
that block, nothing where it is not drawn or the cursors no longer
find themselves in it past some edit only this browser's peer has
seen, to a screen position alone, in `carets`: the UI core's own
`Carets` (`Editor`'s) draws and styles what resolves, named from the
address and inked, fixed to the viewport as the toolbar and the slash
menu are, letting every pointer and click through; core body knows
nothing of how a caret is drawn, only where it is. Who sees a
collaborator's caret is who sees who is on the record's page, never
wider; a reader
with no write access to the body still opens it read-only, through
`Reader`, which carries no `EditorState` at all, so it neither says
its own caret nor draws another's: a collaborator, here, is always an
editor.

Blocks reorder by their grips with the UI core's `sortable`, by pointer
or keyboard; where the slice anchors comments to quotes, the quotes are
highlighted in the draft where their cursors still find them. The look is the UI core's `Blocks`; nothing here
styles itself. `Reader` draws a canonical form read-only, for a version on
a motion's page.

Every kind draws the UI core's own presentational block (`Paragraph`,
`Heading`, `Quote`, `List`'s `Item`, `Todo`, `Code`, `Divider`, `Embed`,
each in `@cella/org-ui`'s `blocks`), styled wholly by `Blocks`; the
editor attaches only the editing behaviour, a kind's own `Text`
component binding the kit's `blocks.Editable`, which draws no content
of its own, and its controls, inside it. `Block`'s own row, the grip
and what drags it, is the kit's `blocks.Block`, `Line`, `Body` and
`Children`, the same chrome `ReadList` draws read-only, its runs the
kit's own `blocks.Text`; a to-do's box is the UI core's `Checkbox`,
`disabled` in `ReadList`'s. The toolbar over a selection and the slash
menu at the caret are the UI core's own `FormatBar` and `CaretMenu`,
the same `Floating` a comment's `RichField` floats one over a
selection from, its items the kit's own `Suggested`; core body
attaches what each chooses (a mark, a link, through the kit's own
`LinkEditor`, a block's new kind) and styles neither. A record's body
status, read or edit, its hash and its state, for the hydration
boundary and the e2e scenarios that wait on it, is the kit's own
`BodyBanner`, which `Body` and `Live` both draw their `Note` inside;
the comment box a thread replies in is the kit's own `Composer`, boxed
only where it starts one.

A slice mounts the editor over its own draft: it hands it the Loro
document, the write that takes an update, sent by the page's `send`, and
the live stream it
listens on, and the editor knows nothing of where the bytes are kept.

## The live session

A record's body is edited live: the server joins each open body as one
more Loro peer, in memory, merges what every editor sends and relays it
to the others; each editor's browser saves the merged document as a
snapshot, signed by its device as every write is. The session is core
body's (`./api`, `Session`), and it knows no feat: a feat that keeps
bodies hands it, when its `./api` mounts, its kind (the collection its
records are served under), how to read a record's circle and its saved
body as the reader sees them, and the name of its save action, as the
collection's `body`, which the shell mounts in the session by the
collection's name; the shell, which starts it, hands it its connections
and membership's `may`, the slice's `may`, with which no one holds a
power where no slice serves it. The session calls what it was handed and imports nothing, and
saves nothing itself, since the server signs with none
([signatures](../../../../../_corpus/doc/signatures.md)).

- **Joining.** An editor opens `/<collection>/<record>/body/live`, a
  stream of server-sent events: `joined`, whether this peer may edit,
  its address, the name of the save action, the session's version
  vector, the last save's, who contributed since and the hash of the
  body the record holds, the `base` its next save names; then an `update`
  holding all it lacks by the Loro version vector it sends (`vv`), then
  each update merged, from any peer, its own too, which Loro imports
  once, with who contributed since the last save. The browser names its
  Loro peer (`peer`), and the session names its person for that peer's
  edits from then on; the first to claim a Loro peer keeps it. The first
  to open a body starts the session from the saved snapshot, the next
  ones join it, and the last to leave closes it. Joining needs
  `discuss` in the record's circle, asked of the membership feat's
  `may` as every power is, and, where the feat narrows who edits a body
  beyond who may discuss it, its mount's `edits` too; one who may read
  the record and not edit it gets the body read-only, and one who reads
  no such record nothing.
  An editor posts its updates to the same address, a Loro update in the
  form's `update` field, answered as a form's post is; bytes that are
  not a Loro update, or leave the body with no canonical form, are
  refused.
- **Mid-session.** The session asks again at every update a peer posts
  and at every save, and drops the peer whose answer is no, telling it
  why (`dropped`): a mandate revoked while its holder edits ends their
  editing at their next keystroke, the update it sent refused; what
  they sent while they held it stands, and the next save names them
  among its contributors. At a save, a writable peer that may no longer
  discuss the body is dropped, and any peer that no longer reads it.
- **Saving.** An editor's browser saves through the feat's save action,
  signed by its device as a document's edits are: after a pause of 3
  seconds in its edits, and when it leaves the body, the page's
  unmounting or the tab's hiding, the hiding's save made a task later
  and only where the browser is not leaving the page for another
  document (`pagehide`), whose posts to the session in flight are
  aborted: a request the browser cuts off as the document goes saves
  nothing, and WebKit reports it as the page's error. It posts to the
  session first every
  edit it holds that the session lacks, its own and those it heard from
  other editors, and saves only once the session accepted all of them,
  its version vector holding the browser's, and once the browser holds
  all the session had accepted when it joined, the update `joined`
  promised imported, its version vector holding the one `joined` named:
  where a post fails or is refused, or the joined update has not
  arrived, it makes no save, keeps the edits, says why, and tries again
  after its next pause, so no save carries an edit the session refused
  or never had, whoever made it, and none leaves out an edit the session
  had accepted before the browser joined. The save carries the snapshot of
  the merged document as the browser holds it, in its `snapshot` field;
  its `base`, the SHA-256 of the saved body it last imported, empty for
  a body never saved; and the addresses of who contributed since the
  last save, one `contributor` field each, which the session tells each
  editor with the updates it relays, its own person among them where it
  edited. The feat's guard refuses a save whose `base` is not the hash
  of the body the record holds, naming both hashes and that the browser
  merges the saved body and saves again: the handler reads that hash,
  `encode(sha256(body), 'hex')`, under the row's lock in the save's own
  transaction and puts it in the entry as `replaced` beside the `base`,
  since at the verdict the row holds the new body, and the guard
  refuses where the two differ; so a save replaces the body
  only where its snapshot holds the one it replaces, and a stale
  snapshot never erases another editor's save. The feat's fold sets the
  record's `body` column to it. A save's guards read the record's
  owning circle from the record, by the id the save names, never from
  the `circle` its payload carries: the feat's `<feat>.owning` reads
  it, circle-person's guard judges the saver's `discuss` over it, and
  the feat's guard each contributor's
  ([circle-person](../../grafts/circle-person/index.md)). The
  feat's three guards on the save, `<feat>.contributed`, `.based` and
  `.legible`, are SQL's alone, and a feat whose guards are rules lists
  them so in its pg driver by `bodyGuards` (`src/api/guards.ts`): who
  contributes and who reads are authority, the hash the save replaced
  concurrency ([guards from
  rules](../../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)). Then the browser
  posts `saved` to the
  live address: the session reads the snapshot the record holds now, as
  that editor reads it, counts from it who contributed since, and tells
  every editor (`saved`) with the snapshot and its hash, which each
  browser imports, Loro merging it into what it holds, and takes as its
  `base`; it saves at its next pause where it holds an edit the record
  does not. A browser whose save is refused reads the record's body by
  posting `saved`, which the session answers with the snapshot and its
  hash; where that is not the body its `base` named, it imports it and
  saves at once, its edits and the saved ones merged, and where it holds
  nothing the saved body does not, it makes no save. A save with nothing
  new since the last save is not made, so of editors pausing together
  the first saves and the rest find nothing new. A save refused, or one that fails,
  keeps the edits in the session and in the browser, says why, and is
  tried again after the browser's next pause.
- **A crash.** The server keeps no buffer: what was merged since the
  last save is held in the session and in each open editor's browser. A
  server that restarts starts a body's session again from its saved
  snapshot when the first editor rejoins; an editor's browser rejoins
  with its version vector, posts the whole update the session lacks,
  its own edits and those it heard from others before the crash, and
  saves at its next pause only once the session accepted that update;
  a catch-up refused or failed is posted again at the next pause, and
  until it is accepted the browser saves nothing, though it made no
  edit of its own. So a crash of the server loses nothing an open
  browser holds, and no browser saves past the session. A browser closed
  with edits no save carried loses them, but where another editor's
  browser holds them, or this one opens the body again.
- **Reopening.** The moment a real edit is made, before it is posted or
  saved, this browser keeps the merged document in `localStorage`, keyed
  by the body's live address, replacing what it kept before; it is not
  debounced, so nothing sits between the keystroke and what is kept. The
  save itself cannot be made to survive a hard reload: it is signed by
  this browser's device through the page's own writes, itself two round
  trips around a `crypto.subtle` signature and an IndexedDB read, so a
  reload right after an edit, with nothing dispatched in between, cuts
  the save off before it is ready to post. Opening the body again, this
  browser imports what it kept, before its session even joins, Loro
  merging it into the snapshot the page read; an edit this merge adds
  past what the page showed is held unsaved again, and the session below
  joins already holding it, saved at its own next pause as any edit is.
  What was kept is dropped once this browser's `unsaved` reads false
  again, its edit carried by a save of its own or another's it heard, so
  a draft outlives only as long as it is needed. A browser that never
  opens the body again still loses what it held, as before. What is kept
  is named by who is signed in and, on a demo, the copy's own join code,
  fresh on every copy and on every reset of one, so a draft never
  replays for another person who signs in on the same browser, or into
  a copy a reset has moved past; every draft this origin holds, body's
  and a drawer property's alike, is dropped at once whenever that
  changes, by the two forms that clear on the spot (sign-out, a demo's
  Reset now) and, reactively, by anything else that changes who
  `shell()` answers with (a session that expired, a device revoked, a
  direct `/sign-out`), and the same tab's own reconcile is what another
  tab of this browser hears of over `storage`, so it drops what it held
  too rather than wait for its own next page. A draft older than a day
  is never replayed, only dropped, so a tab left open for days never
  resurfaces a stale edit.
- **Open across a change.** A body already open when who is signed in
  changes stays bound to who it was opened as: before every reconnect
  and before posting any edit it makes afterwards, `LiveState` checks
  this browser's identity again, and where it no longer matches, stops
  the session at once, drops the edit instead of posting it and removes
  its own draft, never waiting for the reload that would otherwise
  notice. The session's own `joined` carries the actor the server holds
  this browser as; `Live` refuses it outright, as a drop, where it
  names a different one than this instance opened as, rather than trust
  the stream over what it itself knows. Two tabs of the same identity
  each keep their own draft of a body under one key, the later write
  the one `localStorage` holds; a tab's own save clears it only where
  it still names the token that tab itself last stashed or replayed, so
  a newer, unsent snapshot another tab kept under the same key survives
  a save that carries an older one.

A slice mounts the editor over the session's stream, handing `LiveState`
the Loro document, the session's address and the feat's save write,
sent by the page's `send`: the editor knows
nothing of where the bytes are kept.

## Personal bodies

A body on a record about a person or party, a contact's notes or a
person's, is personal data: what is written there is about them, so it
stays out of the log as their name and email do
([trust](../../../../../_corpus/doc/trust.md#personal-data)). A slice
declares its collection's body personal in its SQL, by core body's
register: the record's `body` column registered in `cella.personal`, as
any personal column is, with its retention class and the column naming
whom the record is about, its subject. A body its slice does not
register is the coop's, and its saves enter the log as written.

A personal body is saved, read and edited live as any body is: the
record's column holds the snapshot, read under the record's row-level
policy, and the session, the editor and the page know nothing of the
mode. What differs is the entry. The save's handler hands the snapshot
to `cella.body_logged(record, key, id, snapshot)`, the record's table,
the column its id is in, the id and the snapshot as the row holds it;
it answers the snapshot in hex where the table's body is not
registered, and where it is, the snapshot marked personal under the
row's subject, so `cella.submit` seals it in the vault under that
subject's key for the body's class and the year and the entry carries
its commitment alone: no byte of a personal body is in the log, its
digest or its stored payload. The save's fold sets the body by
`cella.body_folded(record, key, id, n, snapshot)`: a snapshot in hex as
it was written, a commitment kept in `cella.commitment` and the body
left null, as a folded scope opens no commitment, so the folded
record's state hash matches the source's by its commitment
([folds](../../../../../_corpus/doc/architecture/commands.md#folds)). Both are org
core's, beside the notary (`core/notary/sql/020-bodies.sql`), and every
feat that keeps a body saves and folds through them, so a slice turns
its body personal by its `cella.personal` row alone. The feat check
holds it: a slice keeping a body whose SQL sets it otherwise than to
`cella.body_folded` naming its own table, or whose server's SQL sets it
and returns as the entry's `snapshot` anything but what
`cella.body_logged` answers naming that table, or returns the body by
another column beside it, is refused by file; every write of a query
that sets the body is judged, each by what its own statement returns at
its top level, so one nested in a WITH or a subquery is refused whatever
it returns, as is a second statement after the save, so
no body bypasses them and marking one personal seals it. The contact feat
registers its body so, of class `contact` under the contact
([contact](../../../feats/contact/index.md#body)), and its notes are the
only personal body today: core person keeps no body, and what the coop
writes about someone is their contact's notes. A body a seed writes is
carried by the founding as every personal value is, its commitment in
the log and its snapshot in the vault, so a freshly seeded Lanterne's
log holds no contact's notes.

A personal body is erased with its subject's class, by the person's
right ([trust](../../../../../_corpus/doc/trust.md#personal-data)): the
erasure destroys the key that sealed every snapshot of it and redacts
the record's body to null, as it redacts every column of the class. The
entries of its saves stay as the log keeps them, each a commitment that
now opens to nothing (`cella.opened` answers `redacted`), so the log
still verifies; and a fold, which leaves a personal body null and
replays the erasure after it (`cella.fold_erasures`), yields the same
erased body on a fresh database. Its page reads it as erased:
`cella.body_erased(record, key, id)`, beside the two above, answers
whether a record's body is personal and its subject's class erased in
full, which every slice's driver reads as `Bodied`'s `erased`; `Body`
then draws a note saying so in place of the editor, never an empty body
to write in. A later save of it is refused by the vault's tombstone, as
any value of an erased class is: erasure wins.

## Threads

A record's comments are its feat's own: each feat that has them keeps
a comment table in its schema, with a foreign key to its record and the
author's to `person.person`, and its own post and resolve actions and
folds. What every feat shares is drawn here, in the UI core's comment
parts ([comments](../ui/index.md#comments)): `Thread`, a root comment
with its flat replies under it, one level, in one quiet
card, each comment in its rich text, and at the card's foot the box
that replies; at a comment's top right, on hover, a smiley that adds a
reaction, and on the root Reply, which goes to that box, and Resolve,
which folds the thread to one line, `Resolved on` its day, opened to
read and reopened there. Reactions are a fixed set of six, 👍 ❤️ 😄 🎉
👀 🙏, drawn only once given, a chip each under the comment's text with
its count, the reader's own tinted and toggled by a click, where the
record's circle has `reactions` on, the default
([settings](../../feats/circle/index.md#settings)). Under the threads, the box
that starts one; in every box the mention picker, which offers the
people who may read the record and puts in a mention as a chip, a
reference to a core person by address, `@[address]` in the comment's
text and a row of the feat's mention table, that the thread draws by
their current name, an erased person's as erased. A thread's events sit
in the record's Activity with the log's, and a mention is a row of the
person's Inbox: no page gathers every comment. Posting, resolving and
reacting are judged over the owning circle of the record the comment is
on, read from the record by `<feat>.owning_comment`, never from the
`circle` the payload carries
([circle-person](../../grafts/circle-person/index.md)).

A feat gains a body or threads by `cella scaffold body|comments <feat>`
([the CLI](../../shells/cli/index.md#commands)), which writes them into its own
folder, as the project feat's were; then `cella check feats` holds them
whole: a feat whose table keeps a `body` of core body's, a `bytea`,
declares `<feat>:body:save` with `discuss`, its fold, its guard on the
save's `base` and the session's mount, and a feat with a thread's comment table, `<feat>.comment` with
replies by `parent`, declares post, resolve and react with theirs, and
the mention table and the reaction guard, each refused by name where
one is missing. A motion's text body and a document's anchored comments
are their feats' own, and not held.

## Tests

- Slice tests (`core/body/ts/_tests/`): the edits, marks, outlines,
  patches and anchors; three peers converging over 300 seeded rounds of
  random concurrent edits; and the canonical form, the TypeScript one
  and the database's, byte for byte on 300 random bodies, refusing the
  same ones.
- The live session's slice tests (`_tests/session.test.ts`), on a
  clock of their own: two peers editing through a session over a save
  of the test's own, converging, and a late joiner catching up; the
  saves a browser's pauses and its leaving make, each signed by its
  device and naming who contributed, a save with nothing new not made,
  and a refused save kept for the next; no save after a post that
  failed or was refused; a browser whose joined update is delayed, which
  edits, posts its edit and makes no save until the update arrives, then
  saves a snapshot holding the other editor's accepted edit with its
  own; two browsers saving from one base, the second refused for its
  `base`, then merging the first's save and saving both
  editors' edits; a peer dropped when its answer
  turns no, at an update and at a save, a reader who may not discuss
  and one who reads nothing; a restart in which a peer rejoins, posts
  what the session lacks and saves it; a restart in which a browser
  that made no edit of its own but heard another editor's rejoins, its
  catch-up refused, and makes no save until a later catch-up is
  accepted; and the live route's events and posts.
- The editor's browser walk stays the document feat's
  (`_e2e/editor.test.ts`), since a document's page is where it is
  driven; a record's page drives the same editor, over the live
  session, in the task feat's walk (`_e2e/body.test.ts`): two members
  editing one task's body in two tabs, each browser's saves signed and
  naming both, a reload opening on the save, and each seeing the
  other's caret, named, over the blocks they are not themselves
  typing in. The same walk checks, in every browser, that a task's
  page fetches the editor's WebAssembly
  once, by `fetch` and never a synchronous request, whole as
  `application/wasm`, its first four bytes `\0asm`, and that a page
  left while that fetch is still running throws no compile error.
- A personal body, end to end on a seeded Lanterne
  (`_e2e/personal-body.test.ts`): the founding carrying every contact's
  notes as their commitments, sealed under each contact, no entry holding
  a byte of them; a contact's body, registered personal by its feat,
  saved, its entry holding its commitment alone and its fold leaving
  it null; one not registered logged and folded as written; and the
  contact erased by her right, her body redacted and read as erased, its
  key and sealed snapshot gone, the save's entry kept and opening to
  `redacted`, the log verifying, a fold of both entries leaving the same
  null body and no commitment, and a later save refused.
- The threads' slice tests (`_tests/thread.test.ts`): a text's parts and
  its mentions, each once in the order given; a mention's label; and a
  record's comments grouped into threads, each root with its replies in
  order.
