+++
title = "Inside a package"
updated = 2026-12-28
+++

# Inside a package

Seedling's layers, innermost first; imports point inward only, and
`cella check feats` refuses a file that imports a layer outside its own,
by the layer each path names.

- Server: `models` (types, schemas, invariants, `permissions`, `commands.ts`) →
  `interfaces` (repository contracts) → `handlers` (`(input, deps) → Result`,
  jobs) → `drivers` (repositories over the feat's schema) → `api` (remotes,
  endpoints, events, subscriptions).
- Client: `hooks` → `components` → `bindings` (sockets, plugs, what other
  slices' clients share) → `app`
  (pages, views, panes, blocks).
- Tests in `_tests/` beside `src/`, a feat's or graft's slice tests; an app
  root's e2e tests in `_e2e/`.

A package's `exports` name its public surface: a core library's `.`, and a
slice's `./models`, `./api` (its writes, its reads and its server slice),
`./bindings` (what another slice's client may use of it: a card it draws
elsewhere, a word it says the same way everywhere) and `./app` (its client
slice, which only a shell imports). Nothing else is importable from outside
it, and `cella check feats` refuses any other export, an export whose
target lies outside the layer its key names, a module that re-exports
another package of the tree, and an import of a slice's `./app` by any
package but a node's root.

## Laid out

A slice's package is **laid out** once its feat's turn moves it: its
code sits in three folders, `shared/` for what both sides read,
`server/` and `client/`, each layer in a folder of its own and no
`src/` beside them (`tools/layers.mjs`). Expense is the first, bill
the second, task the third, invoice the fourth, timesheet the fifth,
membership the sixth, payslip the seventh, contact the eighth,
account the ninth, document the tenth, employment the eleventh,
import the twelfth, file the thirteenth, project the fourteenth,
motion the fifteenth, report the sixteenth, returns the seventeenth,
transaction the eighteenth and meeting the nineteenth, the last: every feat is laid out. Every core feat
and core graft is laid out: blob, circle, field, person, policy and
analytics, circle-person and circle-policy. Of the grafts, the account
grafts are the first laid out: `account-membership`,
`account-membership-payslip-transaction`, `account-membership-returns`,
`account-membership-returns-transaction`,
`account-membership-transaction`, `account-motion`, `account-returns`
and `account-transaction`, an app's `blocks/` its
`client/components/`; the posting and record grafts the second:
`bill-transaction`, `contact-invoice`, `contact-project`,
`expense-file`, `expense-membership`, `expense-project`,
`expense-transaction`, `invoice-project`, `invoice-transaction`,
`payslip-transaction` and `returns-transaction`; the work grafts the
third: `employment-membership`, `employment-membership-motion`,
`employment-payslip`, `employment-project-timesheet`,
`employment-timesheet`, `membership-payslip`, `membership-project`,
`membership-task`, `membership-timesheet`, `payslip-returns`,
`payslip-timesheet`, `project-task`, `project-timesheet` and
`returns-timesheet`; and the governance grafts the fourth:
`membership-motion`, the largest, `motion-returns`,
the meeting grafts, `meeting-motion` and `meeting-membership`, and the
document grafts, `document-meeting`, `document-membership` and
`document-motion`. Every graft is laid out. `expense-invoice-project-timesheet`, retired, holds only its
SQL, in its pg driver, and no package. A plugin and the registry's barrels keep `src/`, as
[Barrels only](plugins.md) gives a plugin its own, and the checks read
either shape by the folder each path names.

A slice's folders are its layers, and every slice's are: each feat's,
graft's, core feat's and core graft's package sits at its own folder,
`apps/org/feats/<feat>/`, `apps/org/grafts/<graft>/`,
`apps/org/core/feats/<feat>/` or `apps/org/core/grafts/<graft>/`, its
`package.json` beside its `index.md`, and a feat's beside its
`feat.toml` too, its `shared/`, `server/` and `client/` there, its
`_tests/` beside them, and its SQL in its pg driver,
`server/drivers/pg/`, beside the TypeScript that queries it, its
migrations' names and order, and so their ids, those it had in `sql/`.
Every tool reads a slice from one place, `tools/slices.mjs`
(`packageOf`, `sqlOf`): the feat check, the SQL check, writes, the UI
check, guards, the registry, the scaffold, `cella migrate` and `cella
test`; it reads the tree as every check does, through `tools/repo.mjs`
([how the checks read the
tree](../enforcement.md#how-the-checks-read-the-tree)). `cella check feats` refuses a slice's package anywhere else, a
feat's `core/ts/` or `ts/`, a graft's, a core feat's or a core graft's
`ts/`, naming the folder it belongs at (`tree.test.mjs`), and a slice's
SQL anywhere but its pg driver, a `sql/` directory in it among it
(`powers.test.mjs`).

| Layer | Today, `src/` | Laid out |
|---|---|---|
| models | `src/models/` | `shared/models/` |
| interfaces | `src/interfaces/` | `server/ports/` ([ports and drivers, laid out](#ports-and-drivers-laid-out)) |
| handlers | `src/handlers/` | `server/handlers/` |
| drivers | `src/drivers/` | `server/drivers/`, a folder per system, `pg/` or `analytics/` |
| api | `src/api/` | `server/api/` |
| hooks | `src/hooks/` | `client/hooks/` |
| components | `src/components/`, an app's `blocks/` | `client/components/` |
| bindings | `src/bindings/` | `client/api/` |
| app | `src/app/` | `client/api/views/` |

`cella check feats` refuses a laid-out package's file under `client/`,
`server/` or `shared/` that sits in no layer's folder, a `src/` beside
them, an import against the layers' direction, and an export whose
target sits outside its key's folder (`tree.test.mjs`). Every feat's
and graft's package, core's and an app's, is held laid out whatever it
holds: its `src/`, and any file of it outside a layer's folder but its
`_tests/`, is refused, by its path, saying to lay it out as expense's
is. A slice
laid out keeps its schema, its migrations' ids, its package name and its
`_tests/`.

## Ports and drivers, laid out

A laid-out package's handlers reach the database only through its
**ports** ([ports](code.md#ports)): what a handler needs of storage, written
as a type in `server/ports/`, the interfaces layer. A port names what
the feat does, never how a system does it: capture an expense, move it
to a status, lock its body and save it. Its **driver** implements it
for one system, in `server/drivers/<system>/`: `pg/`, which holds
every SQL statement the handlers run beside the feat's reads, and
`analytics/`, where report draws through the analytics port
([drivers](code.md#drivers)).

A port is opened on the transaction `write` hands a handler's state,
so a driver's statements run inside the notary's transaction as a
handler's own did: a handler is handed the port's opener, `(tx) =>
port`, and calls nothing on `tx` itself. The handlers import the ports
and the models, never a driver; the api, the outermost server layer,
binds each handler to the pg driver and exports it bound, so a graft
and a test call a write by its name and never see the port.

`cella check feats` refuses a laid-out package's handler that calls a
query of its own, `.query(` (`tree.test.mjs`). Expense is the first, bill
the second, task the third, invoice the fourth, timesheet the fifth,
membership the sixth, payslip the seventh, contact the eighth,
account the ninth, document the tenth, employment the eleventh,
import the twelfth, file the thirteenth, project the fourteenth,
motion the fifteenth, report the sixteenth, returns the seventeenth,
transaction the eighteenth and meeting the nineteenth, its `Meetings` port opened on the write's transaction, and
`adding` and `minuting`, the writes a graft runs in its own, bound to
its pg driver as a write is; of core's feats,
blob's handlers reach it through its `Blobs` port, circle's through its
`Circles`, field's through its `Fields` and person's
through its `People`, and a graft calls `seating`, `hold`, `entering`
and `enrolling` bound to their pg drivers as it calls a write;
circle-policy's reach it through its `Mandates` port, and the motion
feat calls `granting` and `revoking` so bound. Policy holds no handlers
and analytics none: their statements sit in their pg drivers, called
through their `./api`. Of the grafts, the account grafts' handlers,
the posting and record grafts' and the governance grafts',
`membership-motion`, `motion-returns`,
`meeting-motion`, `meeting-membership`, `document-meeting`,
`document-membership` and `document-motion`, reach it through their
ports, each graft's port opened on the reader's connection for a load, on the write's transaction for the rest or, for a
reaction or a read deciding whether or what to write, on the
connection it is handed; a posting graft's port gives the lines its
SQL posts and links the entry the transaction feat's `record` made,
which its handler calls on the same transaction. Of the work grafts,
employment-membership's, membership-project's, membership-task's,
payslip-timesheet's, project-task's and project-timesheet's handlers
are handed their ports, `Candidacies`, `Places`, `Assignments`, `Hours`,
`Filings` and `Bookings`. No feat's or graft's handler calls a query of
its own.

## Client state

The client layers follow seedling's hooks: a component holds no state of
its own beyond its props and what it derives from them. State lives in a
**state class**, `hooks/<Name>State.svelte.ts`, with `$state` fields,
`$derived` fields and methods for its commands, and is reached through one
hook, `hooks/use<Name>.ts`: `useName(…)` returns the instance in context
(`createContext`'s `has` and `get`), or creates it, sets it and returns
it. The first component to call it creates it; its descendants share it.
A state class starts from the queries it is handed, each awaited where
it is read ([remote functions](#remote-functions)), so the server and
the browser render the same state and it follows a query when a write
refreshes it; nothing reads data from a component but through a query.
Writes go through `form` remote functions. No client module keeps mutable state at
module level, which the server would share between requests.

## Remote functions

The shell reads through SvelteKit's remote functions and renders with
async Svelte: `vite.config.ts` turns on `experimental.remoteFunctions`
for the kit and `compilerOptions.experimental.async` for Svelte
(SvelteKit 3 reads no `svelte.config.js`). Both are experimental, so
`svelte` and `@sveltejs/kit` are pinned to exact versions in the
shell's `package.json`, and a bump of either is a change of its own that
runs the browser e2e in all three browsers.

A slice's api is its calls, and the shells own the transports. A call
is a query, which reads, or a command, which writes and which the
notary logs with its power and its fold; it is framework-free, a
function over the slice's own layers that imports no SvelteKit, and
its argument is validated by the Standard Schema the call declares, so
nothing reaches a slice unvalidated. The web shell derives its remote
functions from the calls through the slice registry
(`#lib/server/slices.ts`), so no call is written twice and
the shell writes no SQL: the calls over a collection's reads, the
collection, the item and the search's index, are composed once in
`#lib/server/calls.ts`, each with its argument's schema (`texts` in
`@cella/org-db`), and `/search` serves the index's call as JSON too.
Only a shell imports a slice's `./app`.

The web shell's remote functions are one module a route family,
`src/lib/remote/<family>.remote.ts` (`collection`, `item`, `settings`,
`session`), each
serving the calls of the slices its routes mount, and `query`, serving
every query a slice writes in SQL ([queries in SQL](#queries-in-sql)). A
query is served as a `query`: a collection's rows a page at a time
with its counts and its values, its `about`, the search's index; what
the shell around every page reads, the scope, who is signed in, the
people's names, the circles and the lens, and the counted collections'
counts (`shell`, in `session.remote.ts`, the scope alone before a
person signs in); what the sign-in page offers (`signing`) and whom an
invitation's link invites (`invited`), which the server hook opens to a
person not yet signed in with `accept`; and a settings page as its
slice reads it (`page`, in `settings.remote.ts`). No
page asks for one row per thing it lists or shows what changes while
it is open, so none is served by `query.batch` or `query.live`: what
changes while a page is open comes as server-sent events from a
`+server.ts` endpoint, as a record's presence does ([presence](the-shell.md#presence)),
whose page says it is there, where it points and where its caret is by
posts to the stream's own address, never by remote commands, so it can
abort one. Each
remote function validates its argument
by its call's schema, and a query runs as the session's person through
`using`, as every read does (`served` in `#lib/remote/serve.ts`), what
is missing or not the reader's thrown as a 404. The item's query lends
each of its reads a connection of its own (`borrowing`), so Postgres
runs them at once, never one after another on one connection; a read
holds its connection only while it runs, never while it waits on
another ([page loads](../../../apps/org/core/shells/web/index.md#page-loads)).

A component reads a query by awaiting it, in its markup, in a
`$derived` of its script, as the root layout awaits the shell's so its
`<svelte:head>` has it, or in a `$derived` of a state class, never in
an `$effect`; awaits that do not
depend on each other are started together, so they run in parallel and
never one after the other. Each page's content sits in a
`<svelte:boundary>` whose `failed` snippet, the UI core's `Failed`,
draws the error a query throws, so an error reaches the nearest
boundary and never the whole shell, its status the response's, a 404
for what is not the reader's. The server renders the content with its
queries awaited, so the page it sends holds what it shows: the
`pending` snippet, the UI core's `Skeleton`, static and drawing no
data, is handed to the boundary in the browser alone, where it draws
the page's skeleton while a page it opens reads the first time; a query
the browser holds answers at once. A navigation changes the address as
it starts, before the next page's queries answer, so a page draws its
collection's view and slices as its data names them, never as the
address does. After the first load, a page reading
again, after a write or for another address on its route, keeps the
content it has, its frame busy while a navigation runs (kit's
`navigating`); `settled()` or `tick()` is awaited where a test or a
focus needs the DOM ready. Three bugs of the experimental features are
open and worked around: a cached query's refresh flashes its pending
snippet (sveltejs/kit#17561), so the browser e2e checks that a page
reading again for a new address keeps its content and draws none; `$effect.pending()` read inside a boundary breaks a
keyed `{#each}` when a refreshed query lands (Svelte 5.57.2), so no page
reads it; and a pending snippet
remounts its children (sveltejs/svelte#19107), so a pending snippet
holds no component with state. The browser e2e covers each page's
boundary, its pending skeleton, its content and its failed snippet, in
all three browsers.

A write is served as a `form`, `write`, in `collection.remote.ts` for a
collection's pages and its items' and in `settings.remote.ts` for the
settings pages: each form on a page binds an instance of its own, keyed
by the page's address, the write and the form (`write.for(key)`), and
each of its fields is bound to it by name, as SvelteKit's remote forms
ask, the field's own name spelled in the letters a bound name takes,
under `f`, each a list (`bound` in `@cella/org-ui/models`, which `Field`,
`Grid` and `Hidden` name through). The form is unchecked by SvelteKit,
since a write's fields are its own: the write's reader takes them, and
refuses what it cannot, as a handler's input is read. It runs the
handler as the relay does ([the shell](the-shell.md)) and answers with
what to sign or its outcome, Settled, Refused or Pending, with the
guard's reason when refused, and the status a plain HTTP answer would
carry. Posted without JavaScript it is answered at once, failed, since
only the page's script signs. SvelteKit's `command` serves what no form
fits, each with its argument's schema: the proof the browser posts back
to a run that asked for a signature (`prove`, in `session.remote.ts`);
a write a page's script posts, a dropped card's move, an agenda's, a
document's edit, a settings page's saves and the motion it offers
(`send`, beside each `write`), whose argument on a collection may carry
`items`, each `{ fields, id }`, and `atomic` in place of `fields`, a
plural command's call, answered as REST answers it ([plural
calls](record-changes.md#plural-calls)); and an invitation's acceptance, started
and proved by the link's holder (`accept`). The page's route names them
to the UI core (`#lib/writes.ts`, `useWrites` in `@cella/org-ui`). A
write's proof asks for the queries the page reads, the collection's rows
and counts, the item and its cards, the search's index and the shell's
counts and theme (`shell`), and the answer
that carries its outcome brings them back refreshed, in the same flight
(`requested(…).refreshAll()` in `#lib/remote/write.ts`), so a page asks
for none of them again after it writes, since the shell's query
refreshed apart, once the proof's have landed, throws inside Svelte's
flush (Svelte 5.57.2); a settings page reads `shell` and its `page`
again after a save that took or reached a verdict, as a theme's save
is no proof, and a page whose write was refused before any signature
reads again, so what a drop moved goes back. An invitation's acceptance
reads nothing again once it settles: the invitee's own page loads
afresh under the new session, so the link's page is never drawn inside
the signed-in shell, whose refresh would remount it to ask for a link
now spent before the browser leaves it.

Every command is served over HTTP too, at `POST /api/<feat>/<verb>`, the
address of its permission `<feat>:<entity>:<verb>` ([commands](commands.md)),
for a client with no page (`src/routes/api/[feat]/[verb]/+server.ts`).
It runs the write a page's form runs, through the same relay, as the
session's person and signed by the session's device: a request with no
session is answered 401 by the server hook, as on every route but the
sign-in's. Its body is JSON, validated by its schema (`called` in
`#lib/server/api.ts`) before anything runs: the write's fields by name,
each a text or a list of texts; the item it is on, `id`, as an item's
page names it in its address; and, where more than one collection's form
serves the permission, which one, `form`, the collection and the
write's name (`tasks.create`), a body naming none of them refused with a
400 that lists them (`commands` in `#lib/server/slices.ts`). A run that
asks for a signature is answered 202 with what to sign, the run's id
among it, and the client posts the proof back to the same address,
`{ "run", "proof" }`, each time the run asks. A plural command's body
may carry `items` in place of `fields` and `id`, each `{ fields, id }`,
and `atomic` where its label leaves it to the caller, and the command
runs them as one call ([plural calls](record-changes.md#plural-calls)). The answer is
JSON, the outcome `done` with its status: Settled 200, Pending 202,
Refused 422 with the guard's reason, a plural call's `called` beside
it, 200 where any item applied and 422 where none did, and a write that
reached no verdict 400, or
404 for a command no slice serves, 409 for a run that is over or not
the poster's and 429 past the relay's caps. The endpoint takes
`application/json` alone and answers anything else 415, so a page of
another site cannot post to it as a form with the session's cookie; a
write carrying a file is posted by its page's form, since JSON carries
none. A client signs in as the sign-in page does, by its device's
answer to `/session`'s challenge, and keeps the session's cookie; no
credential for a client with no device is built. The slice registry
refuses two permissions served at one address, so `<feat>/<verb>` names
one command whichever collection's form runs it.

Every collection and every item is read over HTTP too, at `GET
/api/<collection>` and `GET /api/<collection>/<id>`, the same queries
the `collection` and `item` remote functions serve, as JSON
(`src/routes/api/[collection]/+server.ts`, and the item's beside the
command's at `src/routes/api/[feat]/[verb]/+server.ts`, since the two
addresses share a shape and differ by method): a collection's rows a
page at a time with its counts, its values and its about, and an item
with each extension's data on it, its cards' data. Each runs as the
session's person through `using`, as a page's read does, so the
row-level policies decide what a client reads as they decide what a page
shows; a request with no session is answered 401 by the server hook. The
query string takes what the page's address takes, the view, the filter
and the page; a collection reads the records of the circle the client
is in, as a page does: the one its `cella-lens` cookie names, the
assembly's for a client with none, and `across=1` reads every circle's
records it may read ([the circle you are in](the-shell.md#the-circle-you-are-in)).
The argument is validated by the query's own schema
before it runs (`fetched` in `#lib/server/api.ts`), a 400 naming what is
wrong; a collection that is not, or an item that is missing or of another
circle's, is a 404, as on a page.

Every query a slice serves is read over HTTP too, at `GET
/api/<slice>/<query>`, those its analytical contract publishes and those
it writes in SQL alike: the call the `ask` remote function serves
([queries in SQL](#queries-in-sql)), served from the slice registry, so
no route is written for a query (`src/routes/api/[feat]/[verb]/+server.ts`,
beside the item's and the command's). Its argument is the query string,
each name a column the query's `by` holds, validated by the query's own
schema, `texts` of those columns in `@cella/org-db`, before it reads: a
name missing, too long or one the query does not take is a 400 naming
each issue. It runs as the session's person through `using`, as `ask`
does, and answers its rows as a JSON list; a request with no session is
answered 401 by the server hook, and a query no installed slice serves
is a 404. The path has an item's shape, `GET /api/<collection>/<id>`,
and is told apart by its first name: a collection's names an item, any
other a slice's query. The slice registry refuses, as the shell starts,
a query of a slice named as a collection, which the path could not
reach, and a query of a slice's part, `<slice>/<part>`, which no path of
two names names, so each query has one path (`queries` in
`#lib/server/slices.ts`).

`cella check feats` enforces what it can see (`tools/ui-check.mjs`): of the
tree's packages only the UI core holds CSS, the tokens it wears coming from
the brand outside the tree, no other `.svelte` file has a `<style>` or a
`style` attribute; `$state` appears only in a state class under `hooks/`;
no client module, nor a component's `<script module>`, declares a
top-level `let` or `var`; no `.svelte` file or module under `app/`,
`hooks/` or `components/` imports a server layer: a package's `api`,
`drivers`, `handlers` or `interfaces`, `@cella/*-db` or `pg`; `$effect`
appears only in a state class, so a component derives, attaches
(`{@attach}`) or handles an event instead, and it writes no `$state`
field, which a `$derived` holds instead, or `onMount` or `afterNavigate`
sets where only the browser holds it, its storage or a live document
(the check sees the effect's own body, not a method it calls); no
source uses a legacy
Svelte or SvelteKit form: `on:event`, `<slot>`, `use:`, `{@const}`,
`$$props`, `export let`, `$:`, `createEventDispatcher`, `svelte/store`,
`setContext`, `getContext` or `hasContext` with any key, context being
made by `createContext` alone and reached through a `use<Name>` hook,
`$app/stores`, `$lib`, `$env` or `invalidateAll`, nor `{@html}`; and no
rule of a stylesheet or a `<style>` sets `outline: none` without drawing
`--focus` as its box-shadow; and, never native components, no `.svelte`
file of the org app draws the browser's own `<select>`, nor an `<input>`
of type date, datetime-local, month, week, checkbox or radio, which the
UI core's `Select`, date field and `Checkbox` replace, and no `.svelte`
file of the tree draws a native `<datalist>`, which the UI core's
combobox replaces. A slice, every `.svelte` file outside the UI core and
outside a shell's own root (`apps/<app>/ts/` or `apps/<app>/rs/`), draws
only the kit's components: no raw HTML element in its markup, past those
the rules above already name, and no `class=` or `class:`; and no tone
written as a literal on a tag of its markup, quoted directly or inside
an expression, `Form`'s and
`Button`'s own excepted, its feat's `models/` map giving it instead. No
module outside the UI core imports `phosphor-svelte` or uses `Intl`: an
icon is the kit's `Icon`, a format its `models/format.ts`. No route of the shell has a
`+page.server.ts` or a `+layout.server.ts`, nor a `load` in a
`+page.ts` or `+layout.ts`: a page reads through queries and writes
through forms, a redirect is the server hook's, and what stays on the
server of a route is a `+server.ts` endpoint (an item's stream and
content, a record's presence, the session's challenge, the search, the theme). Each refusal has a negative test in
`tools/_tests/ui.test.mjs`, a source that holds the form and is refused
by name.

## Queries in SQL

A query may be written in SQL, as a view. It is a view in its slice's
own schema, made by the slice's migrations in its pg driver, that
reads only what the slice's SQL may read ([SQL](sql.md)) and reads as its
reader, `WITH (security_invoker = true)`, so the row-level policies of
every table it reads decide its rows as they decide a page's; its
comment says it is one, `'query: <what it reads>'`, and the app role is
granted SELECT on it. The slice declares it among its calls, in its
server slice's `queries` (`Query` in `@cella/org-db`): its name, the
view, the columns its argument names, each a text matched by equality,
the columns of its rows, and those they are ordered by. `ask` in
`@cella/org-db` runs one, framework-free: it validates the argument by
the query's schema, `texts` of the columns it names, and reads `SELECT
<columns> FROM <view> WHERE <column> = $1 … ORDER BY <order>` on the
connection it is lent, so a slice's own read, as a graft's data on an
item, asks it as the shell does.

A feat publishes a function as a query too, for the grafts joining it
to call in their SQL, as `membership.active` answers whether a person is
a member on a day: its comment says it is one, `'query: <what it
reads>'`, and it is `SECURITY INVOKER`, so it reads as whoever calls
it, a graft's query as its reader and a graft's guard as `cella_guards`.
A function that runs as its owner shares only what it declares,
`'audience: …'`, as `motion.tally` does, and a graft calls that too. A
function published so is no call of the feat's api: the shell serves
the views its `queries` declare, and a graft calls the function in its
own SQL alone.

The web shell serves every declared query as the `query` remote
function `ask`, in `src/lib/remote/query.remote.ts`: its argument names
the slice, the query and the query's own argument, validated first by
the call's schema and then by the query's, and it runs as the session's
person through `using`, as every read does (`ask` in
`#lib/server/calls.ts`); a slice or a query no slice declares is a 404,
and an argument the query's schema refuses a 400. A query a slice
publishes in its analytical contract is declared the same way, marked
`published`, and its view reads as its owner, not as its reader: `ask`
in `@cella/org-db` refuses it, and the web shell's `ask` runs it through
the analytics port as a report for the session's reader, so the web
shell and the analytics shell read the same views
([analytical contracts](sql.md#analytical-contracts)).

A project's tasks are read so: `project_task.tasks` joins the graft's
filings to the task feat's tasks and the project feat's milestones, each
task with its milestone's title and its place in its project's list,
open ones first, and the graft's query `tasks` reads it by `project`;
the project's page reads it through `ask`, in the graft's data on the
item ([project-task](../../../apps/org/grafts/project-task/index.md#shell)).
It reads the filings through `circle.linked`, so a reader of the
project reads each of its tasks, and one whose circle they do not read
as a Restricted row, with no id, title, status, priority or due day,
after the rest, which the project's page draws in Related as a
Restricted Ref ([permission propagation](grafts.md#permission-propagation)).

`cella check feats` refuses what it can see: `tools/sql-check.mjs`
refuses a view commented as a query that reads as its owner, whatever
else it declares (`unshared`), a function commented as one that runs as
its owner (`joined`), and a query's view that reads past its
slice's reach, as it refuses any of the slice's SQL, each by a negative
test in `tools/_tests/views.test.mjs`. The shell's registry refuses, as
it starts, a query whose view is outside its slice's own schema, or
whose columns are not plain names. That the view a query names is
commented a query, and has the columns it declares, no tool sees before
it is read: `ask` names each column, so one the view lacks fails the
read, and the reading e2e reads every declared query but the published
ones as a person who left, who reads no row through any.
