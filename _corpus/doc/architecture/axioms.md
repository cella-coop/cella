+++
title = "The axioms"
updated = 2026-12-29
+++

# The axioms

## I. Sealing

**A feat reaches only core. Only plugins and grafts name two feats.
Only a slice's own commands write its data, each through the notary.**

- *enforced* (`feat-check`, `sql-check`): a feat outside core uses only
  core: its feats, grafts and libs. Every feat sits flat in its app's
  `feats/`, never one in another's ([feats](feats.md)).
- *enforced* (`feat-check`): a core feat, in `core/feats/`, uses only
  core's libs and the notary, never another core feat nor a core graft
  ([core grafts](feats.md#core-grafts)); a lib imports no feat.
- *enforced* (`feat-check`): core's libraries sit in `core/libs/`. A
  node's `core/` holds its `feats/`, `grafts/`, `libs/`, `notary/`,
  `registry/` and `shells/`, and a package anywhere else under it, as
  one at `core/<lib>/ts` or `core/<lib>/rs`, is refused, naming it and
  saying to move it into `core/libs/` ([the tree](tree.md)). The
  check reads only what git does not ignore, as every check reads the
  tree ([how the checks read the
  tree](../enforcement.md#how-the-checks-read-the-tree)): a directory
  holding no file but ignored ones, as a move leaves its old path's
  `node_modules/` and build output behind, is no package.
- *enforced* (`feat-check`): a core feat has a feat's anatomy and
  layers: its package, and a core graft's, is laid out, each file but
  its `_tests/` in its layer's folder and no `src/` ([laid
  out](package.md#laid-out)).
- *enforced* (`feat-check`, `sql-check`): a slice's folders are its
  layers. Every feat, graft, core feat and core graft holds its package
  at its own folder and its SQL in its pg driver, `server/drivers/pg/`;
  a package left at a feat's `core/ts/` or a slice's `ts/` is refused,
  naming the folder it belongs at, and so is a slice's SQL anywhere but
  its pg driver ([laid out](package.md#laid-out)).
- *enforced* (`feat-check`, `tools/names.mjs`): only plugins and grafts
  name two feats. A feat's imports, its SQL files and its UI extensions
  reach no other feat, refused by the tree's edges, `sql-check` and the
  shell's registry; its TypeScript, outside its `_tests/`, names no
  other feat of its app by a string either: no literal is another
  feat's op, `<feat>:<noun>:<verb>` with or without `cella:`, and no
  query it writes names another feat's schema, a table, view, function
  or type of it, read by Postgres's own parser. `feat-check` names the
  file, the line and the feat, and says to move what names both into
  the plugin or graft joining them. A name built at run time no tool
  sees, and a port report is no query: it names the views of the
  slices' analytical contracts, which the port checks against its
  catalog, joined in the analytics shell ([the analytics
  shell](analytics-shell.md)).
- *enforced* (`feat-check`): sockets and plugs name only core's types
  and their own feat's. A socket a feat's models declare is named for
  the feat, `socket('<feat>', …)`, and the file declaring it, as each
  file of its `./bindings` where its plugs are, imports no package of
  the tree but its app's core and the feat's own ([plugins](plugins.md)).
- *convention*: a feat that stores a generic core Ref, like "about",
  "against" or "from", makes plugins possible without a link table.
- *enforced* (`sql-check`): no foreign key crosses a feat.
- *convention*: nest only for a removable subtree; an unlinked record
  is valid ([where a graft sits](graft-placement.md)).
- *enforced* (`feat-check`): a requirement is never an import: a feat's
  package depends on no feat it requires, as on no other feat.
- *enforced* (`circle.install_flaw` at run time; `cella test e2e
  install`): a feat requires another only at install, checked when a
  coop installs feats by motion: an install missing a feat it requires
  is refused.
- *enforced* (`circle.retire_flaw` at run time; `cella test e2e
  install`): core is always installed, and its feats cannot be
  retired, nor a feat its `feat.toml` marks `builtin`: a retire naming
  one is refused at its proposal and as it is written
  ([installing](../../../apps/org/core/feats/circle/index.md#installing)).
- *enforced* (`writes`, `sql-check`): writes stay home: a slice writes
  only its own schema ([writes stay home](graft-placement.md#writes-stay-home)).
- *enforced* (`writes`): every write is a command through the notary,
  and only the notary appends to the log.
- *enforced* (`sql-check`): a migration writes no log entry: it changes
  schemas outside the notary, and calls no function that appends, nor
  writes the log ([migrations](sql.md#migrations)).
- *enforced* (`feat-check`, `tools/rules.mjs`): a rule's body uses
  only the builder: no calls, free variables or imports
  ([rules, enforced twice](record-changes.md#rules-enforced-twice)).
- *enforced* (`cella test conformance`; `feat-check`): every guard comes
  from a rule, but those listed `sqlOnly`, and every driver passes the
  conformance suite: TypeScript and SQL agree on every generated state
  and command; a slice registering a guard holds the suite
  ([conformance](record-changes.md#conformance)).
- *enforced* (`cella test conformance`; `feat-check`,
  `tools/guards.mjs`): a refusal is a rule's reason and fix, the same
  words in the preview and from the notary: each guard's `THEN`s are
  its rules' words compiled, and over generated states Postgres and
  `decide` say them alike; a ruled slice's conformance test holds both
  ([conformance](record-changes.md#conformance)).
- *enforced* (`feat-check`, `tools/guards.mjs`): a rule or a guard that
  runs only in SQL or only in TypeScript (`sqlOnly`, `tsOnly`) says why
  and is listed by the checker.
- *enforced* (the reference index at run time, `sql-check`; `cella
  test e2e refs`): Refs are declared: a slice declares each kind it
  keeps and each role its records store Refs in, once, as itself, and
  an entry storing a Ref no slice whose write it carries declared is
  refused, and the write with it ([references](feats.md#references)).
- *enforced* (`cella test e2e refs`): a Ref resolves as the viewer: its
  title and card only if they may read it, otherwise restricted; its
  Linked from too ([references](feats.md#references)).
- *enforced* (the notary at run time, by `circle_person.supports`,
  `membership_motion.supports` and `circle_person.holds`; `cella test e2e
  support`): a support mandate is time-limited and revocable: a motion
  grants a named outside person one role in one circle until a day at
  most 30 days on, and a later motion ends it; from either day they hold
  nothing by it ([who may run it](shells.md#who-may-run-it)).
- *enforced* (`writes`, `sql-check`): only `transaction` writes journal
  lines. Writes stay home refuses every other slice's insert, update,
  delete or trigger on `transaction.entry`, `transaction.line` or
  `transaction.journal`, in its SQL and in its TypeScript; a slice that
  posts to the books calls transaction's published write, `record`, as
  `bill-transaction` and `invoice-transaction` do, and registers a line
  check by `transaction.register_line_check` or an entry check by
  `transaction.register_entry_check`
  ([writes stay home](graft-placement.md#writes-stay-home), [posting](plugins.md#posting)).
- *convention*: something enters core only if every feat needs it, it
  is infrastructure rather than a domain, or it is a generic socket
  every record gets. Anything else stays a feat.
- *enforced* (`circle_person.empowered` at run time; `cella test slice
  membership`): every agent has an operator, a person, a role or a
  circle, and uses no power by a mandate its operator does not give it.
- *enforced* (`motion.operated` at run time; `cella test slice
  motion`): an agent's vote and an action of its carrying out a motion
  are bounded by its operator as much as a write with a power is.
- *enforced* (`circle_person.human` at run time; `cella test slice
  circle-person`): a command the coop's rules make human-only refuses
  an agent, with the rule and what would fix it; cella makes none so.
- *enforced* (`circle_person.human` at run time, on every command;
  `cella test slice db`): an agent's log entry names its operator, and
  the notary refuses one naming none or another.
- *enforced* (`sql-check`): every document row and payload carries one
  currency: no `cella.amount` on a table that carries none and reaches
  none, or reaches two, and no fold writing an amount from its entry
  without reading the entry's currency ([money](locales.md#money)).
- *enforced* (`feat-check`, `tools/floats.mjs`): no float path: a
  slice's TypeScript and Svelte, outside its `_tests/`, reads no amount,
  rate or quantity by `parseFloat`, `Number` or a unary plus, but through
  `@cella/org-db`'s money ([money](locales.md#money)).
- *enforced* (`sql-check`): row-level security decides who reads a
  row, on every table ([reading](graft-placement.md#reading)).

## II. Grafting

**A joint ties feats and exists only when all of them are installed. A
plugin holds no memory, and a graft holds only what needs all its
feats.**

- *enforced* (`feat-check`): a graft uses its feats and the smaller
  grafts among them, found by name, never one of equal or higher order
  ([graft order](graft-placement.md#graft-order)); of them it imports only their
  contract, never a slice's `./app`.
- *enforced* (`circle.linked`, `circle_person.empowered`, `sql-check`'s
  `links`): a graft's permissions come from the records it links. A
  query needs read access on every end it shows, an end its reader
  cannot read shown as Restricted; a command needs power over every
  circle it changes or binds; a link binding a record that moves
  circle stands, each read judged again as its reader
  ([permission propagation](grafts.md#permission-propagation)).
- *enforced* (`sql-check`): a graft's SQL reads a feat it joins only
  through what that feat publishes, its published queries, the
  functions it publishes as queries and its contract's views, never its
  tables, itself or through a function of the feat's that reads them,
  and a guard that must judge the whole through the feat's guard query,
  which only `cella_guards` may read, with no exception
  ([permission propagation](grafts.md#permission-propagation)).
- *enforced* (`feat-check`): core grafts join core feats ([core
  grafts](feats.md#core-grafts)).
- *proposed*: a nested node's core feats can be joined by a graft from
  above; today `feat-check` refuses a feat's graft that joins `circle`
  or `person`.
- *enforced* (`cella check registry`, the shell's registry as it
  loads; `registry.test.mjs`): a plugin or a graft exists only when all
  its feats are installed. `cella registry` writes a graft into the
  shell's registry only where `app.toml` installs every feat it joins,
  and a plugin, its client side and its server side, exactly where it
  installs its owner and its host, as it writes its barrels; `cella
  check registry` refuses a registry naming one whose feat `app.toml`
  leaves out, and the shell's registry refuses, as it loads, a plugin
  tying a feat no slice mounts.
- *enforced* (`feat-check`): a feat adds a socket only when a plugin
  or a graft fills it. A socket a feat's models declare, `const <name> =
  socket(…)`, that no plugin of `plugins/` and no graft joining the feat
  plugs, `plug(<name>, …)`, is refused by name, the check saying to
  remove it or add the joint that plugs it. A plug counts only where its
  argument resolves to the module declaring the feat's own socket,
  through the joint's imports, the export each package names for the
  subpath imported, and the barrels and re-exports on the way: a local
  of the joint's own, or another export of the same name, even the
  feat's, plugs nothing. Field and attachments
  sockets, which core's stores fill, are held by their own checks
  ([custom fields](plugins.md#custom-fields), [attachments](plugins.md#attachments)).
- *enforced* (`ui-check`): embeds go through core's embed socket; no
  graft joins the editor to what it embeds ([embeds](shells.md#embeds)).
- *enforced* (`sql-check`, `feat-check`, `writes`): no SQL, commands,
  handlers or state in `plugins/` ([graft or plugin](grafts.md#graft-or-plugin)).
- *enforced* (the shell's registry as it loads, `plugin.test.ts`):
  plugins hook their host's public domain events only, and plug only
  into their host's sockets ([how a plugin acts](plugins.md#how-a-plugin-acts)).
- *enforced* (`feat-check`): a plugin sits in its app's
  `plugins/<owner>-<host>/`, depends only on its app's core, and only
  a shell depends on it.
- *enforced* (`feat-check`, `cella registry`): a plugin imports only
  its two generated barrels, core and its own files.
- *enforced* (the shell's registry): a plugin writes only through its
  owner's api: an effect's `call` runs only a write its owner
  publishes, and `writes` refuses any write its TypeScript makes.
- *enforced* (`feat-check`, the shell's registry): plugins are named
  owner-host, two distinct feats, sharing no graft's name; grafts are
  named by their feats in alphabetical order.
- *enforced* (the shell's registry as it loads, `plugin.test.ts`): the
  registry refuses a cycle among plugins' subscriptions, effects whose
  owners' published writes other plugins hook, and so on back to the
  first, naming each plugin, the event it hooks and the write it calls
  ([when a plugin acts](plugins.md#when-a-plugin-acts)).
- *enforced* (the shell's registry, `plugin.test.ts`): an effect's call
  more than three causes from the person's write fails, saying so, and
  writes nothing.
- *enforced* (the shell's registry, `plugin.test.ts`): a plugin along a
  requirement edge, its owner one its host's `feat.toml` requires or one
  requiring its host, runs its effects in the same transaction as the
  write that triggered them, each call an effect of that write, and a
  call refused or failed refuses the write with it, or forgoes it where
  the write is itself an effect; `cella registry` lists such plugins,
  `along`, `cella migrate` registers the `cella.follows` rows that
  let the owner's public ops follow the host's, and a call runs only
  those ops, one of the owner's published writes that is not public
  failing unrun. Every other effect runs
  after the write commits, its calls each a write of its own ([when a
  plugin acts](plugins.md#when-a-plugin-acts)).
- *proposed* (`sql-check`): a motion decided at an event is refused
  where the event is below its circle's quorum; holding an event never
  needs one.
- *convention*: a plugin that needs memory is promoted to a graft, in
  its own commit. The no-memory checks refuse the plugin that
  remembers; that the graft comes in its own commit no tool sees, and
  review holds it.
- *enforced* (`cella check pruned`, `cella test pruned`, `cella test
  slice`): **each graft and plugin is tested with exactly its feats
  installed**: on a tree of core, its feats and the grafts and plugins
  among them, composed by the registry as a coop installing exactly
  those feats composes it, it is type-checked, built, migrated and
  signed in to, so a joint that reaches a feat it does not join fails
  ([removing a feat](dependencies.md#removing-a-feat)).
- *enforced* (`cella migrate`): migrations run core first, then feats,
  then grafts from pairs up ([migrations](sql.md#migrations)).

## III. Layering

**A slice's layers import only the layers below. Other slices use only
its public models and its api.**

- *enforced* (`feat-check`): each layer imports only the layers below
  it. A laid-out package, expense's first, holds every file of its
  `client/`, `server/` and `shared/` in its layer's folder, and no
  `src/` beside them ([laid out](package.md#laid-out)); its handlers reach the
  database only through its ports, and call no query of their own
  ([ports and drivers, laid out](package.md#ports-and-drivers-laid-out)). Every
  feat's and graft's package is laid out, a `src/` in one refused by
  its path.
- *enforced* (`feat-check`, `tools/faces.mjs`): **other slices reach a
  feat only through its public models, sockets, plugs and view
  handles.** Of a feat's client, a core feat's as any other's, another
  slice imports only its `./bindings`, and of those only what core's
  constructors make: a view handle, a plug it offers (`offer`) or a
  socket. An import of its component, its hook or any other export of
  its bindings, in a graft's, a plugin's or another feat's code, core's
  grafts' too, through the feat's package or a plugin's client barrel,
  generated, is refused, naming the import,
  what it is and the plug or handle to import instead
  ([the client's api](code.md#the-clients-api); `tools/_tests/faces.test.mjs`).
- *enforced* (`feat-check`, `tools/specs.mjs`): **the shell mounts a
  feat's views by core's specs**, card, collection, page and dashboard.
  Every feat's `./app`, core's feats' and the log's with them, exports
  its views so, `views`, its handles, which the registry and the shell
  mount by spec ([the client's api](code.md#the-clients-api)); a module of a
  package's app layer that builds an `App`'s collections by hand is
  refused, naming its line and the specs that declare each collection
  instead (`tools/_tests/specs.test.mjs`).
- *enforced* (`feat-check`): client layers import models, never a
  server layer.
- *enforced* (`ui-check`): **a slice's hooks export only `use*` hooks
  as values, and their state classes as types; a state class's methods
  are arrow fields** ([hooks](code.md#hooks)). A module of a slice's `hooks/`
  exports a function named `use*`, a class or a type, and nothing else;
  a module outside the layer imports from it only its `use*` hooks as
  values, and a state class only as a type; a class in it declares no
  method but its constructor and accessors, each other an arrow field.
- *enforced* (`feat-check`, `tools/calls.mjs`) for every slice of the
  tree: **calls take and return arrays**, each command declaring
  `atomic` on its label, and every command has one result shape, what
  applied and what was refused with its reason and fix
  ([plural calls](record-changes.md#plural-calls)).
- *enforced* (`ui-check`): **nothing blocks while a write waits**
  ([immediate intent](code.md#immediate-intent)). A write says it is pending,
  by `aria-busy`, only past 100 ms, and moves only past 400 ms, never
  where the reader prefers reduced motion, and a slice writes only
  through the kit's write path. `ui-check` refuses an element held,
  `disabled` or `inert`, by a write's waiting state, `aria-busy` set by
  it the moment the write leaves, and a slice's request outside the
  kit; it reads a waiting state by its name.
- *enforced* (`ui-check`): **a write answers with
  immediate intent**: the element shows the write's intended result at
  once; a refused or failed write returns it to its last confirmed
  state and says why, in the guard's words; a command sends the state
  it sets, never a delta, so a retry is safe; an element posts one
  write at a time, a newer one superseding any still waiting, and a
  late answer is ignored. Built in the kit's write path for a property,
  a setting and expense's, bill's, membership's, invoice's,
  timesheet's, task's, motion's, payslip's, project's, account's,
  contact's, document's, returns', meeting's and core person's forms,
  held by its own tests, and for the finance grafts' forms, each by the
  evolve of the slice its write changes: invoice-project's,
  expense-project's, account-membership-transaction's repayment and
  account-membership-payslip-transaction's spread by the graft's own,
  invoice-transaction's void by invoice's and returns-transaction's
  distribution by returns'; and for the governance grafts' forms, the
  same way: document-membership's reading and meeting-membership's
  marks by the graft's own, motion-returns' approval by returns'; and
  for the work grafts', membership-project's project members, picked in a popover,
  by the graft's own; employment's, file's, import's and report's forms
  are creates, as core field's Define, meeting's agenda item,
  invoice-transaction's payment, expense-file's claim and receipt,
  account-membership-transaction's payment in and draw,
  document-meeting's minutes begun, meeting-motion's tabling, a motion
  proposed on a circle's or a mandate's page or by
  employment-membership-motion's or membership-motion's forms, a
  stance, project-task's new task, project-timesheet's time,
  membership-project's share and employment-project-timesheet's week
  are, each making a record no page shows before it stands, so each
  shows once it settles. `ui-check` refuses a form a slice draws on a
  record's page whose write no page predicts: neither the page's own
  `intends`, nor the extension's drawing it, nor, where it posts the
  owner's own command, the owner page's; a create, marked `creates`,
  predicts nothing. It holds every slice.
- *accepted*: a slice's api is its calls, each a query or a command,
  framework-free and validated by a Standard Schema ([remote
  functions](package.md#remote-functions)). Built for every read the
  web shell makes, which `ui-check` holds by refusing a route's `load`.
- *proposed*: a slice declares sockets in its bindings, which a graft
  or another module fills with a plug from its own app.

## IV. Composition

**Only shells compose. Building is installing.**

- *accepted*: the web shell serves calls as remote functions and REST,
  the cli shell as commands, the analytics shell reads the SQL queries;
  a new transport touches one shell ([shells](shells.md)).
- *enforced* (`cella check registry`; `registry.test.mjs`): **each
  coop's shell is built from its `app.toml`.** `apps/org/app.toml` is
  the app's one manifest: it names the app, `org`, and the rung it
  arrives at, and the coop this tree serves, Lanterne: the feats it installs and the
  grafts joining them, each list in the order the shell mounts it, core
  built always and never named. `cella registry` writes the shell's
  registry from it, the client's `lib/feats/registry.ts` and the
  server's `lib/server/feats/registry.ts`: each slice's own app and
  slice, and those its contract exports beside them as namespaces, as
  membership's `seats`; a slice whose contract exports its slice as a
  function of the shell's analytics port, as report's, is called with
  it; and each plugin of `plugins/` whose owner and host it installs,
  the client's `plugins` its ties and the server's its effects, from
  each plugin's `./app` and `./api`, none where it installs only one of
  them. The composition root's `index.ts` adds the root's own slice
  after them and hands the plugins on. The registry refuses an `app.toml` naming a feat or a
  graft the tree does not hold, or one twice; leaving out a feat its
  `feat.toml` marks `builtin`; naming a graft without every feat it
  joins; or leaving out a graft whose feats it installs every one of,
  a graft of SQL alone with them, which the shell mounts nothing of.
  It reads the tree by its source, never by its folders alone: a
  folder under `feats/`, `grafts/` or `plugins/` holding no file but
  installed packages' modules (`node_modules`) and build output, as a
  checkout keeps after a slice folds away, is no slice to the registry
  nor to `feat-check`, so a long-lived checkout reads what main holds.
  So building is installing: every install costs the coop a build, and
  `cella check registry` refuses a registry its `app.toml` no longer
  makes. `cella migrate` still migrates every feat of the tree, so the
  catalogue holds them all ([installing](../../../apps/org/core/feats/circle/index.md#installing)).
- *enforced* (`cella migrate`; `installs.test.mjs`): **a database is
  served only by a build that carries every feat it installed.** The
  build and the database meet where the build's inputs are written, as
  the jurisdiction record is: `cella registry` writes the feats
  `app.toml` names into `core/feats/circle/built.json`, and `cella
  migrate`, after the catalogue, refuses a database whose installs,
  `circle.installed_feat`, hold a feat that list lacks, naming each, so
  a coop that installed a feat by motion is rebuilt from an `app.toml`
  naming it before it is served again. A feat the build carries and the
  database has not installed is available, and passes.
- *enforced* (`cella check registry`, `tools/registry.mjs`;
  `registry.test.mjs`): **an unmatched plug fails the build.** Before
  it writes the registry, `cella registry` matches each plug of every
  plugin it builds, in any source of the plugin's package, a script of
  any kind or a component's script, its tests left out, against the
  sockets its host's models export, as the plugin's client barrel
  exports them (`socketsOf`), and refuses a plug whose socket the host
  does not export, a socket it takes from anywhere but its barrel among
  them, a use of `plug` it cannot follow, and a socket two plugs of
  one plugin name; and it matches each
  installed feat's embed plug, its page's `embed`, on core's one embed
  socket, following each of its `views` to the call of core's spec that
  makes it, and a page to its fields and its collection's name, by a
  name, an import from a module beside it or a spread, refusing two
  feats that offer one embed kind, a collection's name, and an app whose
  views it cannot read so, a call that is no spec's, fields made by a
  call or a collection named by no string, naming what it cannot read. Each refusal names the plugin or
  the feats, the plug and the socket, and says what would fix it:
  export the socket from the host's models, or drop the plug. `cella
  check registry` refuses the same. No slice declares a bridge yet; the
  check names one once a slice does ([open](open.md)).
- *enforced* (`feat-check`, `tools/specs.mjs`, `ui-check`; the type
  check): **no string keys: every reference across slices, to a view, a
  domain event or a socket, is an import.** A slice extends another's
  collection by its handle, `extend(collection, added)` in
  `@cella/org-ui`, imported from its owner's `./bindings`, and a
  record's tab lists another's collection by its handle too (`scoped`),
  and a column the collection its value's record is of by the handle's
  name (`record`, `of`); `mounted` alone builds what an `App` extends,
  and `cella check feats` refuses an `extends` a client app writes by
  hand and a column's `record` or `of` written as a string. A page's
  tabs, the sockets its owner gives the record's further views, are
  handles too: its owner declares them in its bindings, `tabs({
  overview: 'Overview', tasks: 'Tasks' })`, and lists them on its page,
  and a block or a scoped collection, the owner's or an extension's,
  names its tab by importing it, `{ tab: projectsTabs.tasks, block }`;
  `ui-check` refuses a `tab` set to a string and a page's tabs listed as
  `{ id, label }` literals, each by its line, naming the handle to name
  it by. A plugin hooks a domain event by its handle, `on(events.<name>,
  run)`, from its server barrel, and keys a plug by its socket,
  `plug(socket, offer)`; `extend`, `on`, `scoped` and a block's `tab`
  take no string, which the type check refuses. Nor do they take a
  handle a slice writes by hand: every handle, a view's
  (`CollectionHandle`, `PageHandle`, `CardHandle`, `DashboardHandle`),
  a domain event's (`DomainEvent`), a socket's (`Socket`) and a tab's
  (`Tab`), is an instance of a class with a private field, frozen, which
  only core's constructors make, `collection`, `page`, `card`,
  `dashboard`, `domainEvent`, `socket` and `tabs`, each handing it a key
  its library never exports (`core/libs/ui/ts/src/models/handle.ts`,
  `DomainEvent` in `core/libs/db`). A class with a private field is
  nominal, so the type check refuses an object literal shaped like a
  handle, as `on({ spec: 'event', op: 'meeting:item:agree' }, run)` in a
  plugin or `extend({ spec: 'collection', name: 'people', view }, added)`
  in a graft, one rebuilt from a handle's parts, and one copied from a
  handle with a part overridden, as `{ ...people, name: 'foreign' }` or
  `{ ...events.itemAgree, op }`, none of which carries the field. And
  what takes a handle checks it at run time: `extend`, `on`, `plug`,
  `page`, `card`, `dashboard` and `mounted` refuse one their library did
  not make, and one it made of another kind than they take, a socket
  or a tab where a view's is taken, or a page's where a collection's
  is, each naming the kind it is and the kind wanted; so a cast to a
  handle's type, which the type check lets pass, is refused as the
  slice loads, whatever was cast; a tab, and a scoped collection
  inside a page, are held by the type check alone
  (`apps/org/core/libs/ui/ts/_tests/specs.test.ts`,
  `apps/org/core/libs/db/ts/_tests/plugin.test.ts`). Nor is a handle minted
  from another slice's name (`tools/specs.mjs`, `mints`):
  `domainEvent(op)`, which `on` takes, is called only in the plugins'
  generated registry, `core/registry/`, which hands each plugin its
  host's events, and `collection(<name>, …)` only by the feat that owns
  the collection, once in the tree, its name a string; `cella check
  feats` refuses a `domainEvent` called anywhere else, a graft's or a
  plugin's `collection`, a collection two feats declare and one named
  by no string, each naming the string and the handle to import
  instead. It reads a constructor however a module binds it, by name,
  aliased or off its package's namespace (`ui.collection`,
  `db['domainEvent']`, a `const` naming either or destructuring it),
  and refuses a use of either it cannot follow: passed on, exported,
  read by a computed key or imported at run time. A name stays only as
  an address, a link's `href`.
  Two places that are no slice's client keep names: a slice's server
  api names the collection its rows serve, which the server shell
  refuses where no slice it joins owns it, and the root's extensions, a
  shell's, name collections no one slice may name together ([the
  client's api](code.md#the-clients-api)).
- *enforced* (`circle.installs`, `membership_motion.installs`; `cella
  test e2e install`, `cella test e2e founding`): **a coop installs a
  feat, or a whole category, by motion.** Installing is core's command `circle:circle:install`, which
  a passed motion carries out (`install-feat`) under the collective
  mandate `install-feats`, ordered, its entry in the log naming the
  feats it installs and the motion it cites; a category, the `category`
  of a feat's `feat.toml`, installs each of its feats not yet
  installed, and a feat is installed with every feat it `requires`.
  What the build holds is the catalogue, `circle.catalogue`, which
  `cella migrate` writes from each feat's `feat.toml`: a feat in it and
  not installed is available. Core is always installed, and so is a
  feat its `feat.toml` marks `builtin`; neither is installed or retired
  by motion. A coop retires a feat the same way, core's
  `circle:circle:retire` carrying out a motion's `retire-feat`, and
  reinstates it by an install. An install folds as every write does: a
  fresh scope's log holding an install by motion folds to the installs
  its live write left
  ([installing](../../../apps/org/core/feats/circle/index.md#installing)).
- *proposed* (the notary): every pipeline run records the authority it
  used: a motion, a mandate or an upgrade policy.
- *enforced* (`cella check registry`, `tools/registry.mjs`;
  `circle.installs`, `membership_motion.installs`; `registry.test.mjs`,
  `cella test e2e install`): **a build and an install are refused where
  the coop's jurisdiction lacks data in a feat that keeps it.** A feat
  keeps jurisdiction data where its models' `jurisdictions/` holds a
  file per country, `<code>.ts`, account's and transaction's `fr.ts`
  and `es.ts` today ([jurisdictions in the
  feats](locales.md#jurisdictions-in-the-feats)). `cella registry` refuses an
  `app.toml` installing such a feat with no file for its record's
  country, naming the feat and the country and saying what would fix
  it: add the country's data, or leave the feat out; `cella migrate
  --app` refuses the same. `cella migrate` writes beside each feat of
  the catalogue the countries it keeps data for, `countries`, none
  where it keeps none, and `circle.install_flaw` refuses an install by
  motion, or a category's, that would install a feat whose countries
  lack the coop's, read from `cella.jurisdiction`, at the proposal and
  as it is written
  ([installing](../../../apps/org/core/feats/circle/index.md#installing)).
- *proposed* (the registry): an install is refused where an offered
  language lacks messages in an installed feat; it waits on the
  messages ([shaken at install](locales.md#shaken-at-install)).
- *accepted*: a module is a manifest and its contributions, named in
  reverse-DNS by its publisher's domain; its tables are private to it,
  reached from outside only through its calls and published keys; it is
  upgraded by a policy adopted by motion; two installed feats sharing a
  name are aliased at install.

## V. Evolution

**A contract expands, migrates or contracts, never changes in place.**

- *enforced* (`cella check public`; `public.test.mjs`): **public
  contracts only expand.** A domain event or command another slice
  guards on, runs or reacts to, or a plugin hooks or calls, is marked
  public in its feat's slice (`public`), and each public op's request,
  its TypeScript type as the compiler sees it, a named type's members
  spelled out, is fingerprinted
  member by member into the committed `apps/org/public.json`. A public
  op that goes, or a member of its request that goes or changes type, is
  refused; a new op or member is an expansion, which `cella public`
  records. A contract that must change contracts by hand, in a commit
  of its own. A contract change is planned as an expand, one migration
  per dependent, each its own lane, and a contract once all have landed.
- *convention*: a core's contract is the costliest to change, since its
  whole subtree depends on it; keep core small.
- *accepted*: after launch, data changes the same way: add, backfill,
  drop.
- *enforced* (`feat-check`; `events.test.mjs`): every domain event
  carries a version, and every version ever written is frozen. A slice
  declares each of its `Event`'s versions in its models, `versions`,
  and each version's shape is fingerprinted member by member into the
  committed `apps/org/events.json`; an event with no version, a version
  whose shape changed and one not yet recorded are refused, and `cella
  public` records a new one ([domain events over
  time](record-changes.md#domain-events-over-time)). A public one adds only that other
  slices may depend on its latest shape.
- *enforced* (`cella migrate`; `installs.test.mjs`): a feat with
  entries in the log cannot be left out of the build, only retired.
  `cella migrate` refuses a database whose log, `cella.log`, holds an
  entry of an op of a feat `core/feats/circle/built.json` lacks, a
  graft's op counting for each feat it joins, installed, `builtin` or
  retired alike, naming each feat and how many entries name it, so a
  coop that retired a feat keeps it in its `app.toml` and its log
  still replays.
- *enforced* (`cella test conformance`; `events.test.mjs`): conformance
  replays a fixture log through every upcaster chain. A slice declaring
  versions declares its `upcasters` beside them, and its conformance test
  replays a fixture log holding each of its domain events at every
  version, from 1 to its latest, through its chain into its evolve, by
  `replays` from `@cella/org-models`, which fails where the log leaves an
  event at some version out, a chain is broken or an old version no
  longer folds; `feat-check` refuses a slice declaring versions with no
  `upcasters`, or whose conformance test calls no `replays` ([domain
  events over time](record-changes.md#domain-events-over-time)). A retired feat stays in
  its `app.toml`, so its versions, upcasters and evolve are built and
  its chain replayed as an installed feat's is.
- *enforced* (`circle.enabling` at run time; `cella test e2e
  retired`): a feat is available, installed or retired, never erased.
  Retired, it is built read-only: its evolve and upcasters kept, its
  commands refused, its queries answering. Core's guard on every op a
  feat or a graft registers a power for refuses an op of a retired
  feat, or of a graft that retired with it, naming the feat and, as
  its fix, a motion reinstating it, so a reaction of it is forgone as
  any refused effect is; its collections and pages still answer, drawn
  with no create or action form
  ([features](../../../apps/org/core/feats/circle/index.md#features)).
- *enforced* (`circle.retire_flaw`, `circle.retires` at run time;
  `cella test e2e install`): retiring a feat retires the joints that
  need it; a feat others require stays installed until they go. A
  retire's entry names the grafts joining each feat it retires, and a
  retire leaving an installed feat without one it requires is refused,
  naming the feat to retire with it or first
  ([installing](../../../apps/org/core/feats/circle/index.md#installing)).
- *proposed* (no tool yet): saved work degrades: a saved view, sheet
  relation or circle template that points at a retired or available
  feat shows it as unavailable, and retiring first lists what it will
  hide.
- *accepted*: folds are versioned per release.
