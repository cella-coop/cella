+++
title = "The shell"
updated = 2026-12-28
+++

# The shell

The org app's `ts/` root is the shell, a SvelteKit 3 app that mounts every
slice; it holds the routes and no feature of its own. Each slice exports
two halves of one **slice**, matched by name:

- from `./api`, its server side (`Slice` in `@cella/org-db`): the
  collections it owns, each with its reads (`list`, a SQL select of its
  rows as the acting member sees them, `item`, given the page's address
  as a report is given its span, `index` for the command
  menu, `about` for the collection's header), each a query, and its
  commands, each a handler whose argument its schema validates; what it adds to the collections
  of the feats it joins and of the feats they nest in, and a nested feat
  to its parent's (`extends`, with `within` naming the parent): fields
  on each row (`list`, a select of each row's id and its fields), rows
  of its own in a collection that gathers them from the slices that know
  each kind (`rows`, a select too), as core person's inbox gathers
  what waits on a person, data on an item, what it adds to the collection's `about`, such as the
  circles a new motion may be put in, writes, and whether it opens an
  item's bytes its owner keeps closed (`allows`), as a power over
  expenses opens a receipt; and reactions to
  other slices' writes (`on`), each run in the transaction of the write
  it follows as an effect citing it, such as carrying out what a passed
  motion carries in its close's; and the kinds of file
  it imports from other tools (`imports`), each record read as one of its
  own writes, which the root runs as the importing member and records in
  the import feat; and the settings pages it serves (`settings`), each
  what it reads for the acting person and the writes that save it, as
  core person's Account; and how an invitation's link is taken up
  (`joins`), whom it invites and the write that takes it up, which the
  membership feat alone serves.
- from `./app`, its client side: a feat's views by core's specs,
  `views`, the collections it extends, `extensions`, and its settings
  pages, `settings`, which the registry mounts into the `App` the shell
  renders (`App` in `@cella/org-ui`), or a graft's `App`, which holds
  only what it extends ([the client's api](code.md#the-clients-api)): for each
  collection it owns, a view (its columns, its New form, the status
  badge its header shows) and a page (its title, its Properties, Related and Activity cards, its
  blocks and its header writes); for each collection it extends, columns
  over the fields it adds, cards and blocks over its data on an item,
  and a New form for a write of its own, replacing the owner's, or, where
  several slices offer one, beside the others under its title, as the
  people collection takes membership's invitation and employment's hire;
  and for each settings page it serves, its title, its icon, the group
  of Settings it sits in, Personal or Organization, and the block that
  draws it.

The root lists the slices, server and client: core's in
`lib/server/slices.ts` and `lib/slices.ts`, and every slice above core,
with the root's own, in the `feats/` module beside each, its composition
root above core, which the pruned build empties ([removing a
feat](dependencies.md#removing-a-feat)); the plugins sit beside them there, and the
registry runs each one's effects after the write it hooks and puts its
plugs in the root's context ([how a plugin
acts](plugins.md#how-a-plugin-acts)). No other file of the shell imports a feat. It
mounts them on routes that are the same for every collection: `/[collection]`, the one collection
component, and `/[collection]/[id]`, the one detail view, each reading
through the `collection` and `item` queries and writing through the
`write` form of the collection's slices; `/search` for the command menu;
`/[collection]/[id]/[stream]`, an item's live stream as server-sent
events, which the collection's owner names (`streams`, such as a
document's edits as they settle); `/[collection]/[id]/content`, an item's
bytes, such as a file's, which the collection's owner serves (`content`)
to whom its guard or an extension's `allows` opens them; `/sign-in`,
`/session`, the challenge and the device's answer to it, and
`/sign-out`; `/join/[secret]`, an invitation's link, taken up through
the one slice that serves invitations, membership's `accept` as its slice
serves it (`joins`), and no one's where none does; `/settings/[page]`, a settings page a slice
serves, with its writes and `theme`, which saves the theme as `/theme`
does; `/theme` for the user menu; `/lens` for the coop selector's circles; `/journal`, the transactions' old address,
which redirects to them; `/specimens/settings`, on the dev server alone, a
settings form of no slice for the browser test to see
([settings](../../../apps/org/core/libs/ui/index.md#settings)); and `/`, which lands a member in their Inbox until the coop has a
first page of its own. A collection's owner is a feat,
or a core library, the log or the circles. A graft extends only a collection of a feat it
joins, or of a feat one of them nests in, and a nested feat its parent's,
as membership and employment extend person's people; any slice extends
core's, which every feat builds on, as the membership feat adds a
circle's seats to its page (`core` on the circles' `Slice`); the root may join
two feats no graft joins, as it puts on the
work collections' cards fields from several grafts, and runs an import across the
slices that read its kind. A package may mount its slice in parts, each
named `<slice>/<part>` and reaching what its slice does, as a feat a
graft of the circles dissolved into keeps what that graft added beside
its own: `motion/circles`, exported as `circles` beside `slice` and
`app`. A form posts its files with its fields, and an
write reads them whole (`Form.file`). The registry refuses a
collection owned twice, an extension of a feat a slice neither joins nor
nests in, and two extensions replacing one write, as the shell loads
(`lib/server/slices.ts`); no check sees them before it runs. An extension's write replaces the
owner's of the same name: `invoice-transaction`'s issue, which posts the
invoice in the same transaction, replaces the invoice feat's.

- *enforced* (the tabs check, `tools/tabs.mjs` run by `feat-check`,
  `tabs.test.mjs`): **a record's page shows at most four tabs, and the
  slice owning its collection chooses them.** Only the owner's page
  declares tabs, in order; every extension, a core feat's, a feat's or
  a graft's, places its blocks, and the collections it lists scoped to
  the record ([record page layout](#record-page-layout)), in a tab the
  owner names, and declares none of its own. An extender the owner gives no tab is a jump in the
  drawer's Related: each collection whose rows name the record, by a
  person's address, a circle's id or a column `of` the record's
  collection, counted as the reader sees it and opening that collection
  filtered to the record. A tab no slice fills, as one whose filler is
  pruned, is not shown, so an owner may name a tab for a slice it may
  not depend on. The check reads each `App` literal's syntax and refuses
  a fifth tab, an extension's tab, and a block in a tab its owner does
  not name, each by the slice, the record and what would fix it; the
  type of an extension's page leaves `tabs` out too
  ([record pages](../../../apps/org/core/libs/ui/index.md#components)).

The shell writes no SQL and re-implements no guard: `tools/writes.mjs`
refuses a write of a table and a call of the notary in its TypeScript,
while a read in SQL or a guard copied there no tool can see, and review
holds them. It reads through each
slice's reads and writes through its handlers, which sign, submit and
return Settled, Refused or Pending. Its pages show each outcome, with
the guard's reason when refused. Every route but the sign-in, its session
and an invitation's link needs a session, a person signed in on one of
their current devices (`hooks.server.ts`, `lib/server/session.ts`): a
page asked for without one goes to the sign-in, and anything else is
refused. Every read is the session's person's: each connection the shell
borrows (`using(actor, …)` in `lib/server/db.ts`, `lending` in
`@cella/org-db`) runs what it is lent for in a transaction of its own,
which sets the app role and `cella.actor` from the session for itself
alone (`set_config(…, true)`) before any query, so both clear themselves
as it commits or rolls back, and the connection goes back to the pool
reading as no one with no query to reset it. The shell holds eight
connections, two of them kept for reading sessions: the session read
`hooks.server.ts` makes first on every request, a proof's post among
them, and the sign-in's challenge and answer (`/session`) borrow from a
pool of two that nothing else takes (`reading` in `lib/server/db.ts`),
and every other borrow from a pool of the other six, so pages and
writes that hold all six keep no one from signing in and no proof from
reaching its run. So the database's
row-level policies, not the shell, decide what a page shows
([trust](../trust.md#one-server)): a collection lists the records of the
circles its reader reads in, by their mandates ([SQL](sql.md)), and an
item of another circle's is none to them, a 404. A write is signed in the browser by the session's device: the
write runs as a relay (`lib/server/relay.ts`), and each time a handler
signs, the post is answered with what to sign; the browser signs it
(`post` in `@cella/org-ui`) and posts the proof back to the run by
`prove`, which
goes on to its outcome, the decision and its effects committed together:
a reaction asks for no signature
([trust](../trust.md#keys-and-addresses)). A run holds no connection while
it waits on a signature: a handler's reads each borrow one for their
statement alone, and `write` asks for the signature with none held, then
borrows one for its transaction (begin, state, submit, its effects,
commit, release). Nothing read before
the signature is trusted at commit: the guards run in SQL inside the
transaction and the notary checks the signature, the keyring and the
nonce under its head lock, so a state changed in between is refused,
never committed stale ([trust](../trust.md#one-server)). A run waits
`CELLA_PATIENCE` seconds for each signature, sixty unset, and is
pending from the post that starts it to its outcome. A person has at
most three runs pending, counted by actor across their devices and
sessions, and the server at most `CELLA_PENDING` of everyone's, 64
unset: a post that would start one more is answered with the write
failed, saying to wait for the writes already started or to try again
shortly, as any failed write is, and a run frees its place as it
settles, fails or gives up. The server holds no member's key,
in dev mode or not; dev mode (`cella serve`) only offers the fixture
members on the sign-in page, whose TEST-ONLY keys the browser derives.
A client with no page posts the same writes to `POST
/api/<feat>/<verb>` and signs them the same way ([remote
functions](package.md#remote-functions)).

## Record page layout

A record's page opens on its first tab, its overview, which the slice
owning its collection lays out by its **record page layout**, its
`layout` (the operator, 19 Nov): `body` for a record of words, a
document, a motion, a meeting, a project, a task, which opens on its
body, the block editor or the text it is written in, with the slice's
panels inline after it; or `panels`, unset, as most records are, a
record of structured data, an invoice, a bill, an expense, a payslip, an
entry, an account, a period, a report, a circle, a person, which opens
on its stack of panels, its body not dropped but the last of them,
Notes, which while it holds nothing is no panel and no heading, only a
quiet "Add a note", and is the editor once someone writes. The page declares its body apart
from its blocks (`body`); a record that keeps none, as a circle or a
person, shows no Notes. The title, the body and the panels are one
column of a readable width, centred in the content, the space either
side split evenly; the title's text, the body's and every panel's
content start at one edge, the column's inset. A tab listing a
collection takes the content's width. Every slice's computed figures,
its sums and counts (`figures`), are one panel, Figures, of `Stat`s,
after the body in `body` and first in `panels`; a figure is never a
property of the drawer, and is declared only as a quantity a reader
acts on or compares, never a count a tab or the Activity already gives
(the operator, 19 Nov: "Don't show useless stuff"), so a page with none
shows no Figures panel.

- *enforced* (`ui-check`'s `layouts`, `ui.test.mjs`): **on the
  overview, everything that is not the record's text is a panel.**
  Every block on the overview, its owner's or an extension's, a bare
  one or one naming the first tab, draws only `Panel`s at its top level
  ([panels](../../../apps/org/core/libs/ui/index.md#panels)): one framed
  summary, a faint fill and a hairline, the one heading at its head,
  flush with the column's left edge, never centred in it and never
  full-bleed. A `panels` page shows at least one panel, its owner's or
  an extension's, so no record opens on its notes alone, and a `body`
  page declares its body. The check reads each `App` literal and the
  markup of each block it places, and refuses a block it cannot read
  there.
- *enforced* (`ui-check`'s `panels` and `figures`, `ui.test.mjs`): **a
  panel's key actions are its footer's**, one run at its right end, in
  their context's tones with their icons; no button stands in its body.
  A sum or a count is a slice's `figures`, never its `properties`.
- *convention*: a record's own writes, Send, Close, Archive, stay in
  the page's header, never in a panel; a tone and an icon fit their
  context, which no tool sees. Inside the block editor too, whatever is
  not rich text sits in a panel, as an embed's card does.
- *convention*: **a panel summarises; a tab lists, or holds what is too
  big to summarise.** A tab is any further view of the record: a
  collection scoped to it, as a project's Tasks, or more of the same
  feat's, as an account's Ledger or an invoice's Postings. An overview
  is never spread across tabs: an invoice's lines are a panel of its
  overview, not a tab of their own. No tool sees what summarises.

A tab may list another collection scoped to the record (`scoped`, a tab
and a collection), declared by the slice that joins the two, as
`project-task` lists a project's tasks in its Tasks tab and
`contact-project` and `contact-invoice` a contact's projects and
invoices: the collection's rows that name the record, by the column
that names it, as its jump in Related counts them, read by the shell's
`within` query, which narrows every part of the collection's read to
them (the source's `scope`, `@cella/org-db`). The tab draws the one
`Collection` under the record's header with no frame, views or View
panel of its own, its filters, grouping, layout and paging working as
on its page and kept in the address with the tab, and none of it saved;
its writes are the record's, so it offers no New and moves no card. A
jump in Related to such a collection opens the tab.

## Presence

A record's page shows who else is on it, and reads the record again
when someone else's write about it settles, so a page left open never
needs a reload to show another member's change (the operator, 20 Nov).
Both live in the memory of the scope's one server process
(`#lib/server/presence.ts`), kept on `globalThis` as the room's leases
are, so the dev server's hot reload keeps them; a scope is one process,
a demo's copy one of its own, so nothing else needs to hear of it, and
nothing of it is in Redis, the database or the log.

Presence is ephemeral and personal, so it **never touches the notary**:
no command with a fold, no write through `write`, no entry. While a
record's page is in view its browser holds the page's stream open,
`GET /<collection>/<id>/presence`, server-sent events
(`#lib/server/watching.ts`), and says it is there as it opens and
every 20 seconds after (`here`, `POST
/<collection>/<id>/presence/here`, which writes nothing); put out of
view, or moved to another record or away, it closes the stream
(`PresenceState` in `@cella/org-ui`). Its posts, `here`, `point` and
`caret`, go to the stream's own address, endpoints rather than remote
commands, so the page can abort one: as the browser starts to leave
the page for another document, it closes its stream and aborts every
post under way, so it leaves no request of its own for the browser to
cut off as the document goes, which WebKit reports as an error of the
page's even where the page handles the rejection, and opens the stream
again once there is evidence the page stayed
([presence](../../../apps/org/core/libs/ui/index.md#presence)). A session is on the page
while its stream is open and it beat in the last 45 seconds, so a
closed tab, a page moved on and a browser gone silent all drop out. A
session is on at most eight records at once, the one it beat on
longest ago giving way, and holds at most sixteen streams open, the
one it opened longest ago ended; a record with no one on it is
forgotten, so what the server holds grows only with the sessions
signed in.

The stream is server-sent events from an endpoint, as an item's own
streams and a body's live session are, rather than a `query.live`: the
browser closes it the moment its page leaves, where a live query's
fetch is closed only once its cache entry is collected, and an
`EventSource` is left out of the network's idle that the browser e2e
waits for, where a streamed fetch keeps it from ever settling. A
record's page in view so holds two of its browser's connections to the
server, this stream and its body's live session, and a browser opens
six at most to one server over HTTP/1.1: three such pages in view at
once hold them all, and the next page asked of the server waits until
one closes.

**Only readers see it.** Someone's presence on a record is shown only
to those who read the record, judged as the record's page's own read
is: the owner's `item` read, as the reader, the row-level policies
deciding (`reads` in `#lib/server/calls.ts`). The stream is refused, a
404, to one who does not read the record, as its page is. It judges the
reader again, their session, their room's lease as every request
judges it (`holds`, under the generation the session opened) and their
read of the record, each time it answers after a write settled and
at most every two seconds otherwise, and it
answers at least every 20 seconds, so one who stops reading the record,
or whose lease was released or taken, hears no one and `ended`, and
the stream closes. `here` is refused, a 404, to one who does not read
the record, so only readers are ever on it; a page whose stream is
refused stops saying it is there. `here` is paced as `point` is, on a
budget of its own: past twenty a second from one session it is refused
a 429, before anything is read for it. In a demo's room `here` keeps no one
alive: neither the room's front nor the server counts it as the browser
seen, and it never renews a lapsed lease, so a tab left open on a record
frees its member as an idle one does. The stream answers with who else
is on the page, by address, each person once and never the reader, and
how many writes about the record have settled since it opened
(`heard`).

**Where the others point.** A record's page shows where the others on
it point and what they select, each in their ink, as a shared cursor:
their pointer and their name beside it, their selection washed in it,
over the page's column (`Pointers` in `@cella/org-ui`). The page says
where its own pointer is in the column and the boxes of its selection
there, as fractions of the column, its pointer none once it leaves
the column (`point`, `POST …/presence/point`, which writes nothing), at most
every tenth of a second while its stream is open, the latest alone.
`point` is refused a 429 past twenty a second from one session,
counted before anything is read for it, and a 404 to one who does not
read the record, judged only for a session not on the page, since
`here` judged the others, so a moving pointer reads nothing: a reader
whose read is withdrawn may still point until their own stream, judging
them again within two seconds of a move and twenty at most, ends and
drops them, or 45 seconds after
their last beat; a session's point is kept only while it is on
the page, where it moved last, at most eight boxes of selection: so
what the server holds is one point per session on a page, dropped
once it has not moved for 45 seconds and gone with the session. Who
sees it is who sees who is on the page: the stream answers with each
other person's point once, where their device that moved last points,
judged as every answer is, and answers at most every tenth of a second,
so a moving pointer's wakes answer together. A point keeps no demo
member alive, as `here` does not.

**Collaborators in the editor.** A body open by several readers shows
each collaborator's caret and selection in its live session, in their
ink and named beside it, over the blocks (`Carets` in `@cella/org-ui`,
over the screen positions core body's own editor resolves them to).
The body's own live session, over `/<collection>/<record>/body/live`,
carries only Loro updates and saves, to this browser's own Loro peer
alone, never a caret: a caret is carried over the record's presence
stream instead, the same `point` carries a pointer by, since the
session admits a peer no wider than the record's readers already are
and offers no channel of its own for something as ephemeral as a
caret. An editor says where its own caret is, by the block it is in
and two Loro cursors, which survive a remote edit as the undo's own
do, or none once it leaves the blocks, as a blur does (`caret`, `POST
…/presence/caret`, which writes nothing, judged exactly as `point`
is, and paced with it: `paced` counts both together, so the
twenty a second a session may say either in is one budget, not two).
Each browser resolves another's caret against its own drawing of the
block its cursors name, nothing where that block is not drawn or the
cursors no longer resolve into it, past some edit only one of them has
seen. A caret is held and swept exactly as a point is: kept only while
its session is on the page, dropped once it has not moved for 45
seconds, and gone with the session; never in the log.

A write's own answer brings back the queries its page reads ([remote
functions](package.md#remote-functions)); every other page hears of it from the
log. Once a write settles, the server reads the records its entries,
its own and its effects', are about, by `about` in `@cella/org-log/api`
(`cella.named(ns)`, every id, of which `cella.records(ns)` gives Activity
those its reader reads), as the notary names them whoever wrote, and
returns them to no reader, so a write by one who cannot read a record
still reaches the pages open on it; it wakes the
stream of every open page of each record an entry names, the writer's
own other tabs among them and the page that wrote once more, which
counts it; the page reads its `item` again as the count grows, and once
as a stream opens again, coming back into view or after the network
dropped it. Each reads again as its reader, its own read deciding what
it shows, so a reader learns from a wake only that a record they read
changed, and when; nothing of the write itself. Only writes this
process settles are heard, which is every write a scope's pages and its
API post.

The header draws the others' discs before the page's writes
(`Presence` in `@cella/org-ui`), each their initials, their name as its
tooltip and its label, four at most and how many more. The server
renders the page with no one on it: the stream opens in the browser
alone. `cella test e2e presence` covers it in Chromium, Firefox and
WebKit.

## Reading at scale

A collection is read in SQL, a page at a time. `@cella/org-db` composes
its owner's select, the selects of the extensions that add rows, and one
join per extension that adds fields into one statement (`src/read.ts`),
each row the JSON of its fields; the circle the member is in ([the circle you are in](#the-circle-you-are-in)), the view's conditions, its
text filter, the collection's order and the page's limit run in it, so the server
holds a page of rows and Postgres the rest. Which rows its reader reads
is asked once per statement, not once per row: each row-level policy
asks the circles the reader reads in as an uncorrelated subquery,
`(SELECT circle.reads(…))`, which Postgres runs once, and compares each
row's owning circle with that list, so a page costs the same reading
by mandate as reading everything. The same statement counts
the rows each tab keeps and that the sidebar counts, and gives each
enumeration's values. A field is read in SQL as the row holds it under the
column's key, so a slice's select returns what each badge and date
column shows under its key, already derived, such as an invoice's
standing, overdue past its due date; `value` only reads it. The text
filter matches the values under every column's key. The address holds
how many rows are drawn (`n`, a hundred more each time "Show more"
asks) and the text filter, which the page puts there once the typing
pauses; a board and a calendar place every row the view keeps. The
viewer's own views live in their browser, so their tabs' counts are
asked as JSON beside the collection's page (`GET /[collection]`, its
`where` a list of each view's conditions). "Today", for a date's month
or year and for every page, is `cella.verdict_date()`, the day in the
scope's timezone ([the notary](../../../apps/org/core/notary/index.md#settings)).

The UI core, `@cella/org-ui`, holds the tokens and every component the
slices compose ([its doc](../../../apps/org/core/libs/ui/index.md)); a slice's
blocks style nothing themselves. **Never native components**: every
control is the UI core's own, on-brand and accessible by keyboard and
assistive technology in every browser alike, never the browser's select,
date picker or checkbox.


## The circle you are in

A member is always in one of the coop's circles, which they choose from
the coop selector ([the shell](../../../apps/org/core/libs/ui/index.md#components)):
the circles they read, the assembly first and the default. The
assembly is the coop's root, and being in it is being in a circle as
any other is: it reads its own records, those the assembly owns, and
none of another circle's. No row of the selector reads every circle,
and none leaves the member in no circle. The circle the member is in,
the code's lens, shows its enabled features in the sidebar
([features](../../../apps/org/core/feats/circle/index.md#features)). It is the
member's view and never a write: a cookie of the scope's, which `/lens`
writes, a sign-in clears and the root layout reads, as `/theme` and the
drawer's are, naming one circle the member reads; where it names none,
a circle the member no longer reads, or one of another scope, the
member is in the assembly. A person signed in who is no member reads
no circle of the structure, not even one they sit in ([who reads
it](../../../apps/org/core/feats/circle/index.md#who-reads-the-structure)),
so the selector offers them the assembly alone, named as it is to
whoever may apply, and they are always in it, whatever their cookie
names; a view across circles still reads the records of each circle
their seats let them read. Nothing of it enters the log and no
row-level policy reads it, so it narrows what a reader reads and never
widens it.

Every collection reads the circle the member is in, but in a view that
reads across circles. An owner's `list`, and each select that adds rows
(`rows`), exposes the circle that owns each row under `circle`, as
nearly every table holds one since circles are core ([circles are
core](feats.md#circles-are-core)), and the composed read keeps only the rows
whose `circle` is the one the member is in, the assembly's as any
other's, one condition in the one statement ([reading at
scale](#reading-at-scale)): its page, its tabs' counts and its
enumerations' values all narrow with it. A circle is one circle and not
its subcircles, so a record the assembly owns leaves the view while the
member is in a working circle, and a working circle's while they are in
the assembly. A collection whose rows name no owning circle, a registry
(the chart of accounts, the periods, the imports, the circles and the
log), reads whole in every circle, and says so under its header; a row
that names none, as a report the feat draws itself, is kept. An item's
page, the command menu and the Inbox, which is what waits on the
member, read whatever circle the member is in. A view across circles is
a viewer's own view (`across`,
[views](../../../apps/org/core/libs/ui/index.md#components)) that only drops the
circle's condition: it reads every circle's rows the reader may read,
so the row-level policies and the coop's disclosure policies bound it
as they bound every read, no feature holds a read of its own for it,
and nothing says how many rows the circle the member is in would have
left out, nor how many another circle holds.
