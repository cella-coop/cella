+++
title = "Web shell"
updated = 2027-01-01
+++

The web shell (`apps/org/core/shells/web`, `@cella/org`) is the org
app's SvelteKit server and the pages it serves: the root layout around
every page, the routes, and the remote functions through which every
page reads and writes ([web](../../../../../_corpus/doc/architecture/shells.md#web),
[remote functions](../../../../../_corpus/doc/architecture/package.md#remote-functions)).
Its end-to-end scenarios are in `_e2e/` ([tests](../../../../../_corpus/doc/architecture/sql.md#tests)).
A scenario that drives it in a browser waits, after each `goto`, for
the root layout's mark that the page has hydrated (`html[data-hydrated]`,
`hydrated` in `_e2e/browser.ts`) before it opens a panel or a menu: one
opened on the server's markup opens natively and never reads what it
offers, a View panel's grouping left `:reading`.

Its document, `src/app.html`, marks on its root that the browser has
started to leave the page, `html[data-leaving]`, from its first byte,
before the page's script runs: set as the browser starts to leave it
(`beforeunload`, or `pagehide`), and cleared once there is evidence the
page stayed, a pointer or key pressed in the window or the page shown
again from the back-forward cache. A record page's presence reads it as it starts
([presence](../../libs/ui/index.md#presence)), so a page left before
its script has hydrated it opens no stream the browser would cut off
as the document goes.

## Due writes

The server makes one kind of write of its own accord: the close of a
motion at its deadline, which the scope signs itself
([at its deadline](../../../feats/motion/index.md#at-its-deadline)).
As it starts (`init` in `hooks.server.ts`) and every minute after, it
sweeps (`sweep` in `src/lib/server/due.ts`): for each slice listing a
`due`, it asks its `ids` as no reader, then runs, for each id, the write
the collection's pages run, an extension's where one replaces it, one
write each, as the scope, `Deps.scope`, with the reactions to it in its
transaction ([db](../../libs/db/index.md)). A write refused, as a
motion a member closed meanwhile is, or one that fails is logged and
asked again at the next sweep, and one sweep runs at a time. A server whose `CELLA_DUE` is `0` sweeps nothing, as both of the end-to-end
scenarios' servers run, the dev server the browser scenarios share
(`serve` and `serveOn` in `_e2e/browser.ts`) and the built one a story
drives (`_e2e/serve.ts`), so a motion a scenario seeds open keeps the
deadline it was seeded with and stays open past it, on the scenario's
clock or today's, until the scenario closes it. The governance scenario
runs `sweep` as the server does. A demo's server (`CELLA_DEMO`) sweeps
nothing either, whatever `CELLA_DUE` says: it lives on its story's last
day, its clock standing there, so what it would find due is only what
the story left open for its visitor to close, and two fresh copies of
one template hold the template's log until a visitor writes
([the demo](../../../../../_corpus/doc/operations.md#the-demo)).

## The founding page

A scope whose log is empty has no one to sign in, so every page asked
for without a session goes to its founding page, `/found`, and its
sign-in page does too; once the log holds an entry, `/found` goes to
the sign-in (`hooks.server.ts`). The page, the kit's `Found`
([the kit](../../libs/ui/index.md)), asks the org's legal form, its
kind, its size and whether it keeps its books in cella from the start,
each a choice the motion feat's template generator takes
([templates](../../../feats/motion/index.md#templates)), and shows the
template it makes of them as its founding motion carries it, grouped by
what each action does: the circles it makes beside the assembly, how
the assembly decides, its procedures, mandates, rights and rules, and
the features it installs. The founders strike any action, edit a
policy's wording, which then takes no default, and name themselves,
each by their name, the address they sign with and their device's
label; each choice generates the template again. Found posts the
template's parameters, what was struck and edited and the founders to
the `found` command (`#lib/remote/founding.remote.ts`), which hands
them to the one slice the registry finds serving the founding page
(`founds`, membership-motion's, which builds the founding's terms by its
`chosen`, [founding](../../../grafts/membership-motion/index.md#founding)),
as it hands an invitation to the slice serving it, so the shell names
no feat and a scope of core alone founds nothing from its page; it
runs the founding, the log's first entry, signed through the relay by
the first founder's device, as an invitation's acceptance is; settled,
that founder is signed in and lands in the new org's Inbox. Its
founders' devices are the TEST-ONLY keys derived from their addresses
and labels, the first derived and kept by the browser itself, as the
dev sign-in derives one, so the page founds only on the dev server and
in a demo's room: a demo's visitor reaches it at `demo.cella.coop/found`,
a room copied from the unfounded template
([operations](../../../../../_corpus/doc/operations.md)); any other
server says its host founds it. `_e2e/found.test.ts` founds a small
worker coop as a SCOP SARL, one rule struck and one edited, and a medium
one as a cooperativa de trabajo asociado keeping its books, through the
page in each browser, and reads their circles, policies and installs
after.

## Over HTTP

A client with no page reaches the same calls under `/api/`, as JSON and
as the session's person, a request with no session answered 401
([remote functions](../../../../../_corpus/doc/architecture/package.md#remote-functions)):

- `GET /api/<collection>` and `GET /api/<collection>/<id>`, a
  collection's rows and an item, the query string what the page's
  address takes;
- `GET /api/<collection>/<id>?format=<name>`, the item written in one
  of its collection's formats, as an invoice in UBL, read as the session's
  person reads it and served in the format's media type as a download, a
  404 for a format the collection has none of or an item they do not read;
- `GET /api/<slice>/<query>`, every query a slice serves, published in
  its analytical contract or written in SQL, its argument the query
  string, validated by the query's schema, a 400 naming each issue and
  a 404 for a query no installed slice serves; a first name that is a
  collection's names an item, any other a slice;
- `POST /api/<feat>/<verb>`, every command, its body JSON, answered
  with what to sign or its outcome;
- `GET /api/openapi.json`, every one of them described as OpenAPI 3.1.

A command's post takes an `Idempotency-Key` header, 1 to 255 visible
ASCII characters, a 400 otherwise. A post repeating a key the same
person posted answers what the first answers now and starts no second
run: the signature its run waits on, 202, the same run's, or, once the
proof has come, its outcome, so the log holds one entry; a repeat that
comes while the run works between the two waits for its next step. The
same key with another body, or posted to another command, is refused
422 naming the key; a post without one runs each time. The proof
posted back goes to its run by the run's id and takes no key. The shell
keeps each key in its memory beside the relay's runs (`relay.ts`), the
person's alone and never in the log: from the post that starts its run,
for a day, and at most 10,000 of everyone's at once, the oldest whose
run is over forgotten first. A post refused before its run starts, as
one past the relay's caps, keeps none, so its retry runs; a restart of
the server forgets every key.

A page's own writes take a key the same way: one the page keeps as it
leaves names it, in a `Form`'s key field, which the shell takes out of
the fields its command reads (`keyOf`), or a `send`'s `key`
(`#lib/remote/sent.ts`), and runs once for its person, its body its
address, its write and its fields by name, each field's texts in order
(`onced` in `#lib/remote/write.ts`), so a form's post and its replay by
`send` after the tab that made it closed read as one body
([leaving a page](../../libs/ui/index.md)).

A command's post to `/api/<feat>/<verb>?dry` is a dry run
(`rehearse` in `#lib/server/write.ts`): it starts no run, so nothing is
signed, and its handler loads, decides and writes its state in a
transaction rolled back before the notary's submit, so nothing is
logged. It is answered at once as the real call would be, 200 or 422,
its `done` naming no entry, its `called` none either, and `dry`, each
guard the notary registers for the op, `unjudged`, which a dry run
never runs ([user
commands](../../../../../_corpus/doc/architecture/shells.md#user-commands)).
A proof posted to a dry run is refused 400, and its `Idempotency-Key`
is not read.

The description is generated from the slice registry once, at its
first read (`#lib/server/openapi.ts`, kept by `#lib/server/described.ts`),
and every answer under `/api/` names its fingerprint, its
`info.version`, in its `cella-description` header, so a client that keeps
it, as the cli shell's user commands do, reads it again only when it
changed: a path per collection,
`/api/<collection>`, and its item, `/api/<collection>/{id}`, the query
string what the page's address takes; a path per query,
`/api/<slice>/<query>`, each column its `by` holds a required query
parameter, its rows a list of objects of its columns; and a path per
command, `/api/<feat>/<verb>`, beside the query at the same path where
there is one. A command's body is what the shell takes of it (`taken`
in `#lib/server/called.ts`, which the route checks it by): its fields
by name, each a text or a list of texts, and the record it is on,
either left out by a command whose form reads none; in their place,
where the command is plural and never where it is not, `items`, each
its fields and its record, and `atomic`; or a run's proof. Its `form`
is one of those the description lists: the one form that runs it,
which the post may leave out, or, where more than one does, the one it
names. A body that fits none of these is a 400 naming what is wrong
and matches no alternative of the description's `oneOf`; one that fits
matches exactly one. The command's own fields are not named: its
slice's form reader reads them in code and declares none as data, so
each command's description says so rather than naming them a second
time; a value the reader cannot read, as a status no task takes, is a
400 naming it before the device signs, and what the command refuses of
what it read is its 422. Each parameter and body is
the JSON Schema its call's Standard Schema declares beside its
`validate`, so no shape is written twice, and each answer the shape the
shell sends: what to sign, 202, the outcome, 200, and 422 where a call
applied nothing, each refused item by its place with its reason and
fix, and 400, 401, 404 and 415 as above. A call whose schema declares
no JSON Schema stops the server as it starts. The session's cookie is
the document's security scheme, and the document is read signed in, as
every path under `/api/` is. Each command names the power its op
registers in `cella.power`, `x-cella-power`, and says it in its
description; one whose op registers none, as a stance or a socket's
`host`, names none. Those powers are read once, at the description's
first read, since only a build's migrations register one, and read
again where that read failed. Its `info.version` is a fingerprint, a
hash of the paths it describes, so a call's shape or its power
changing changes it.

`cella test e2e api` reads and writes through each, and `cella test e2e
openapi` reads the description, as every slice's diff reaches it: every
collection, query and command the registry serves
is in it, each query's parameters its columns and each command's body
plural where its command is, the document holding to OpenAPI 3.1's
structure, each command naming the power its op registers in
`cella.power` and none where it registers none, Thomas and Inès
reading their own powers at `GET /api/membership/powers`, the rows
their Powers tab lists, and a query's argument or a command's power
changing changes the document and its
version. For every served command it holds the description and the
shell to agree, body by body: each of a set of bodies, among them the
empty object and each part well made, missing, of the wrong type or not
asked for, is taken by exactly one alternative of the command's
description where `taken` takes it, and by none where it refuses it. A
character is a code point to both, as JSON Schema counts it, so a
query's argument or a command's field of emoji at its `maxLength` is
taken by the description and the shell alike, and one past it by
neither. A query's argument travels in its query string, in the request's
head, which the server takes up to 16 KB with its headers, as Node does,
answering 431 past it: what bounds an argument is its query's schema,
never the length of its query string percent-encoded (`ask`'s, in
`#lib/server/calls.ts`), so an argument the description takes is taken
wherever its query string fits that head.

## Page loads

A page is measured in Chromium by Playwright, each load in a fresh
context, so every script is fetched as on a first visit, as the median
of five loads after one that warms the server, on Lanterne signed in as
Camille: the sign-in (`/sign-in`, signed out), home (`/inbox`), a
collection's list (`/projects`), a record's page (`/projects/halles-shop`)
and a settings page (`/settings/features/web`). For each it records the
first byte (TTFB), the first paint, the largest paint, when the page is
ready, which is when the root layout marks it hydrated
(`html[data-hydrated]`, every component of the route drawn and
listening), the script it runs and the fetches its script asks for
before it is ready. The server renders every page whole, so the largest
paint is the first. A move inside the app, a click on a link once a page
is ready, is measured from the click until the next page's heading is
drawn.

### The baseline

On 2 Dec 2026, locally on the box, the built shell (`cella build`) on
the dev cluster, at a load average of 9 to 12 on its sixteen cores; and
on the demo, then at app.cella.coop and now demo.cella.coop, from the
box. Times are in milliseconds:

| Route | Local: TTFB | paint | ready | Demo: TTFB | paint | ready |
|---|---|---|---|---|---|---|
| sign-in | 36 | 92 | 156 | 181 | 376 | 449 |
| home | 121 | 208 | 301 | 475 | 680 | 776 |
| list | 163 | 268 | 376 | 486 | 716 | 807 |
| record | 224 | 312 | 466 | 846 | 1088 | 1320 |
| settings | 65 | 156 | 228 | 277 | 484 | 580 |

Every route runs the same 2.0 MB of script, 405 KB as sent, 310 KB of it
one chunk, and the record's page 190 KB more: as its body mounts, it
imports the live editor (`LazyState` in the body's `Body.svelte`),
which fetches Loro, 841 KB of WebAssembly, beside the page's own
hydration, and asks for one read of its own before it is ready; every other read a page makes the server
awaits as it renders it. The record's waterfall on the demo: its
document until 812 ms; its stylesheet and twenty modules at once, until
960 ms; the fonts; the record's own four modules, from 1073 ms; Loro,
from 1116 to 1184 ms; ready at 1320 ms. Moving inside the app on the
demo, the median of five: from home to the list 395 ms, from the list
to a record 643 ms, from the record to home 151 ms. The time is the
server's: the first
byte is about 60% of a signed-in page's time on the demo, and of the server's
time, the Node process's own is about 30 ms a page, the rest waiting on
Postgres.

The causes, ranked by what they cost the slowest page:

1. **A record's reads run one after another.** Its page reads the
   record, each of its extensions' data on it, about twenty reads for a
   project, its writes judged, its jumps counted, its links and its
   embeds, every one on the one connection its query borrowed, which
   Postgres runs one statement at a time: most of the record's
   first byte.
2. **Every read pays for the row-level policies.** A table's policy asks
   which circles the reader reads in (`circle.reads`, from their
   mandates), once for each table a statement reads, 2 to 5 ms each; a
   statement over many tables, as home's count of what waits on the
   reader is, pays it for every one: that count, which the shell reads
   on every signed-in page, takes about 45 ms, 14 of them planning.
3. **The shell's reads hold back the page's.** The root layout awaits
   the shell's read before any page under it starts its own, so every
   signed-in page waits on the count above first, about 45 ms.
4. **Every route runs the whole app's script**, the sign-in's too: the
   root layout imports every slice's client modules, so each page
   parses and runs 2.0 MB before it is ready, 60 to 110 ms locally.
5. **The record's page runs more.** It runs 190 KB more script than a
   list, and its live editor and Loro's WebAssembly load beside its
   hydration, sharing the browser's time with it: it is ready about
   50 ms after a list's, its paint to its ready, locally; how much of
   that is Loro's this profile does not tell.

### Fixed

A record's reads run at once (cause 1): its query lends each of its
reads a connection of its own (`borrowing` in `#lib/remote/serve.ts`,
`item.read` in `#lib/server/calls.ts`), the record and its extensions'
data first, then, once the record is read and so the reader's, its
writes judged, its jumps, its links and its embeds. Each read holds its
connection only while it runs, never while it waits on another: pages
share the pool's six connections and wait their turn for one, but no
read holds one while it waits for the next. The record's first byte,
the median of 41 loads on the same server, went from 210 ms to 130 ms
locally. It stays under 300 ms, the median of five on the box at a load
average under 16: a slice's read that slows it past that is found by
measuring and fixed, never met by a wider budget.

A route loads the script of what it draws (cause 4): each slice's
client side names its components through `lazy`, so a record's blocks,
a collection's create form, its actions and a settings page are fetched
as a page first draws them, and the curated record icons as a record
first wears one ([loading](../../libs/ui/index.md#loading)); the kit and the
body declare no side effects but their stylesheets, so a page loads only
the exports it uses. What every page loads, the kit, the icons the app
draws but the curated ones and each slice's declarations, is held in a
few chunks (`vite.config.ts`), so a page fetches about a dozen modules
before it is ready, not a hundred queued ahead of its stylesheet, and
every component's stylesheet is one, linked by every page, so a block
fetched as it draws is styled as the server rendered it. The record's
live editor loads after the page (cause 5): `Body` draws the server's
rendering of the body, and fetches its live editor and Loro once it is
mounted and the page has painted after it hydrated, so its one read
before ready is the record's readers', and Loro and its WebAssembly no
longer share the browser's time with its hydration
([body](../../libs/body/index.md)).

On 2 Dec 2026, on the box, the built shell on the dev cluster at a load
average of 11 to 19, the median of five loads, measured one after the
other, before (6aecf8bdd) and after:

| Route | Script before | after | ready before | after |
|---|---|---|---|---|
| sign-in | 2,050,786 | 1,085,788 | 167 | 185 |
| home | 2,053,993 | 1,088,997 | 303 | 309 |
| list | 2,053,993 | 1,092,732 | 350 | 409 |
| record | 2,243,227 | 1,287,511 | 383 | 444 |
| settings | 2,052,914 | 1,090,989 | 261 | 264 |

Script is in bytes, as run, the record's live editor among them, fetched
after it is ready; ready in milliseconds. The script fell by 47%, the
record's by 43%, and the record's reads before ready from two to one;
the times stayed within the box's noise but the record's and the
list's, about 60 ms later: each fetches the blocks it draws once its
route's own script has run, one more round trip before it is ready.
Of what every page still ran, about 510 KB was Phosphor's icons, each
holding six weights of which the app draws three, and 400 KB the kit.

A page carries only the icon weights it draws: each Phosphor icon holds
its paths in six weights, and the build keeps the three `Icon` draws
(`weights.ts` in [the kit](../../libs/ui/index.md#loading)), each kept
weight's paths Phosphor's own, so every icon is drawn as before. On
3 Dec 2026, on the box, measured as above at a load average of about
20, before (4d6ee10bb) and after:

| Route | Script before | after | ready before | after |
|---|---|---|---|---|
| sign-in | 1,086,454 | 912,521 | 218 | 306 |
| home | 1,089,663 | 915,730 | 375 | 580 |
| list | 1,093,398 | 918,172 | 533 | 546 |
| record | 1,288,401 | 1,111,855 | 652 | 522 |
| settings | 1,091,655 | 917,722 | 431 | 359 |

Every route's script fell by about 174 KB, 16%, the record's by 14%;
the times are the box's noise at that load, each run's medians apart
by up to 200 ms both ways.

A record's jumps read each extension once (the read on the record's
server path its link tables made slow): a tally reads every collection
naming the record through its lens, each extension a materialized CTE
of its own ([db](../../libs/db/index.md)), never a subquery Postgres
may read again for each row it extends. Once a link table read where
every end reads, by core's policy `ends`, an EXISTS per end for each of
its rows (f93e09a0d9, the landing in which `project_timesheet.booking`
dropped its circle), reading the bookings cost about 120 ms a time, and
the project's Timesheets jump, Postgres guessing one of the time
entries in Camille's lens where there are ten, read them again for each:
1.1 s of the record's first byte. On 18 Dec 2026, on the box at a load
average of 5 to 9, the record's page alone, the median of five: before
the link tables (fe4d28f5a6), first byte 174 ms and ready 391; after
them (f93e09a0d9), 1,261 and 1,503; on main (2f9272cbc2), 1,249 and
1,503; with each extension read once, 261 and 521, and in the whole
perf run beside every route, 252 and 543.

What is left is each under the margin a budget allows a route, four
times its measured time ([budgets](#budgets)), and each needs more
than a fix of the shell's: the policies' cost (cause 2) is
the trust model's, asking a reader's circles once a transaction in
place of once a table; and the shell's reads holding back the page's
(cause 3) is how async Svelte renders a layout's awaits.

## Budgets

`cella test perf` holds each main route to its budget in
`_e2e/perf.json` ([the CLI](../cli/index.md#commands)): the e2e scenario
`perf`, which measures as above, run alone, so no other scenario's load
is counted against it. A budget names three measures:

- `js`, the script the route runs, in bytes, counted once every script
  it asked for has come, a module a component imports as it mounts
  too, however slowly, set 5% over the measured,
  so a heavier bundle fails it whatever the box's load;
- `reads`, the fetches the route's script asks for before it is ready,
  counted as they are asked, so one still on its way counts, set to the
  measured count, so a read moved from the server to the browser, or a
  new one before the page is ready, fails it; a record page's presence
  post, which says where the page is and reads nothing, is no read and
  is not counted, so the presence stream's own address leaves the
  record's budget as it was;
- `ready`, in milliseconds, set to about four times the measured median,
  and judged against that budget scaled by the reference's load beside
  it (below). `ready` catches a page that becomes much slower, a read
  that waits on something new or a waterfall the server did not have; a
  smaller slowing is what the other two measures and this baseline are
  for.

The box runs other builders' gates beside the scenario, at a load
average of 60 to 80 on 16 cores at its worst, and that load moves
`ready` alone: `js` and `reads` count bytes and fetches, which no load
changes, so they are judged exactly. Each route's `ready` is judged
against a reference measured beside it: the ink specimen
(`/specimens/ink`), a page of the shell that reads nothing, drawn
signed in by the same server and browser in the same shell, which the
scenario's built shell serves as the dev server does. Each of a route's
five loads comes straight after a load of the reference, so the two
share whatever the box carries at that moment, and the route's budget
is scaled by how much slower the reference's median loads than its
`ready` when the budgets were set, which `perf.json` keeps beside them
(`reference`), never by less than 1: a box at a load of 60 slows both
and fails neither, and a route that alone grew slower still fails. A
refusal names the route, its `ready`, its budget, the factor, the
scaled budget and the reference's two times, as `record: ready 3001
over its budget of 1000 × 3.00 = 3000, the reference ready at 600
against its 200`. The reference's `ready` is 220 ms: on 27 Dec 2026, in
two whole perf runs on the box at a load average of 25 to 34, it loaded
at 337 to 719 ms, and the median of its ratio to each route beside it,
times that route's `ready` when the budgets were set, is 222.

A load that lands anywhere but its route, answers other than 200,
draws a read's error or misses a script that failed to come, by the
network or by its answer, is no measure, and fails the run, never
counted as a fast one. Each load keeps the timing of 10,000 fetches, past the
browser's 250, so a heavy route's scripts are all counted; one that
filled even that fails the run too. The budgets were
set on 2 Dec 2026 from the fixed shell, at a load average of 13 to 16:
ready at 157 ms for the sign-in, 331 for home, 385 for the list, 410
for the record and 234 for settings. Their script was set again on the
same day, once a route loaded only what it draws: 1.09 MB for each
route, the record's 1.29 MB ([fixed](#fixed)); and no fetch before ready
but the record's one, its readers', its live editor fetched after. A
budget is changed in the commit that changes what it measures, with the
new numbers in this section.

On 10 Dec 2026 the first plugin, `timesheet-employment`, put the
plugins' client wiring on every route: the root's ties, each plug
knowing its owner, and each slice's part of a record handed its page's
blocks, 1,249 bytes of script on each route but the record's 1,337. Main measured then 957,643 bytes
for the sign-in, 960,852 for home, 963,294 for the list, 1,157,397 for
the record and 962,844 for settings, and with the plugin 958,892,
962,101, 964,543, 1,158,734 and 964,093: the sign-in's, home's, the
list's and settings' `js` each rose by 2,000 bytes, to 961,000,
964,000, 967,000 and 966,000, the record's left at 1,168,000.

On 12 Dec 2026 core field's engine, which a task's page draws its
custom fields by, joined every route's script, 2,650 bytes on each: the
sign-in measured 961,542 bytes, home 964,751, the list 967,193, the
record 1,161,384 and settings 966,743, and the sign-in's, home's, the
list's and settings' `js` each rose by 2,000 bytes, to 963,000,
966,000, 969,000 and 968,000, the record's left at 1,168,000.

On 11 Dec 2026 core blob's models, by which employment's and
membership's models declare their attachments sockets, and membership's
Records block joined the script, 2,615 bytes on each route but the
record's: on main without field's engine the sign-in measured 961,507
bytes, home 964,716, the list 967,158 and settings 966,708. Above
field's engine that comes to 964,157, 967,366, 969,808 and 969,358, and
their `js` each rose by 2,000 bytes, to 965,000, 968,000, 971,000 and
970,000, the record's left at 1,168,000.

On 12 Dec 2026 contact's evolve, by which its page predicts Set role
and Archive, joined every route's script with its app, 1,598 bytes on
each but the record's: the sign-in measured 965,755 bytes, home
968,964, the list 971,406, the record 1,165,597 and settings 970,956,
and the sign-in's, home's, the list's and settings' `js` each rose by
2,000 bytes, to 967,000, 970,000, 973,000 and 972,000, the record's
left at 1,168,000.

On 13 Dec 2026 document's evolve, by which its page predicts Save
version, joined every route's script with its app, 5,495 bytes on each,
the record's too: the sign-in measured 971,250 bytes, home 974,459, the
list 976,901, the record 1,171,092 and settings 976,451, and each
route's `js` rose by 6,000 bytes, to 973,000, 976,000, 979,000,
1,174,000 and 978,000.

On 13 Dec 2026 returns' evolve, by which its distribution's page
predicts Approve and Distribute, joined every route's script with its
app, 5,492 bytes on each, the record's too: the sign-in measured
976,742 bytes, home 979,951, the list 982,393, the record 1,176,584 and
settings 981,943, and each route's `js` rose by 6,000 bytes, to
979,000, 982,000, 985,000, 1,180,000 and 984,000.

On 20 Dec 2026 the record's page had slowed about fourfold again, its
first byte 1,154 to 1,420 ms in the integrator's runs, by its
Timesheets jump on another path. Since the landing in which a graft's
query shows a link to a reader of either end (e09c71362c), a time
entry's project is read through `circle.linked`, a function Postgres
guesses at a thousand rows where Lanterne holds 23,892 bookings, so the
jump's tally joined the ten entries in Camille's lens to the bookings
by a nested loop that built each entry's JSON again for every booking
it tried, about 239,000 times: 740 to 800 ms of that tally alone, where
reading the bookings' table in its place took 100 on the same data.
Every read builds its owner's rows once, a materialized CTE as each
extension is ([db](../../libs/db/index.md)), and the same tally takes
50 to 57 ms, `circle.linked` kept. On the box at a load average of 26
to 29, the whole perf run measures the record's first byte at 365 ms
and its ready at 691, home's at 200 and 423; main just before, run
straight after at a load of 45 to 52, measured 2,555 and 3,153, home's
443 and 875. The budgets are unchanged.

The budget's negative test is in the same scenario, which runs itself
again, as `cella test perf` runs it, on the record's page alone: its
document held back 500 ms past its `ready` budget, each load's hold
scaled by the factor of the reference's load just before it, as a
slower read on the server would hold it, the run fails, naming the
route and the budget; with nothing holding it back, the same run
passes. A test of the judgement alone holds `ready` to its budget at a
factor of 1, a reference as fast as when the budgets were set or
faster, and to three times it at a factor of 3, with `js` and `reads`
exact at either.
