+++
title = "Architecture"
updated = 2026-12-28
+++

# Architecture

Feats do the work, [grafts](#grafts) and plugins join them, and core
carries them all. An app is one coop's: **core**, always installed; the
**feats** it installs, each one area of work with its own data; the
**grafts**, the heavy joints that own what needs two or more feats; and
the **plugins**, the light joints that tie an owner feat into a host
and hold no memory. Five axioms hold it, Sealing, Grafting, Layering,
Composition and Evolution, each with the checks that follow from it,
every check labelled by what holds it. Categories and requirements
help a coop find and install feats; they are packaging, not
architecture. The words are [the glossary's](glossary.md#architecture).
The design is the Cella Architecture page, version 94, its text on the
box at `/srv/designs/cella-architecture-v94.md`.

The sections after [Open](#open) say how each axiom is built today, in
the code's own names. A call that writes is a **command**, declared
with its label in its slice's `shared/models/commands.ts`
([commands](#commands)), its permission `cella:<feat>:<verb>`. The
tree they describe is today's, [the tree](#the-tree); [on disk](#on-disk) is where the
axioms put each part, and maps today's paths to it.

## Which feats work together

The optional feats, by category, the people in a coop who use them:

| Category | Feats |
|---|---|
| governance | `motion` |
| business | `contact`, `invoice` |
| operations | `project`, `task`, `timesheet` |
| people | `employment`, `payslip`, `expense` |
| finance | `account`, `transaction`, `bill`, `capital`, `surplus` |
| office | `deck`, `doc`, `event`, `file`, `report`, `sheet` |

Office is the category everyone shares. A sheet, a deck, a file and
every feat's card are embeddable everywhere, through core's embed
socket.

Grafts join feats as equals, a pair, a triple or the quad:
`expense-project` files an expense under a project, `contact-invoice`
bills a client, `capital-transaction` holds members' subscriptions,
draws and repayment schedules, and `event-motion` decisions at an
event and their quorum; [grafts](#grafts) says each. Plugins run from
an owner to a host: `timesheet-employment` is built, a worker's months
drawn on their employment's Work tab; `bill-file`, `motion-event`,
`task-doc`, `task-event` and `timesheet-task` are
proposed. Where a plugin and a graft would share a name, the graft
holds the tie, as `expense-file` does, and the grafts that post to the
books stay grafts ([posting](#posting)).

## On disk

```
apps/org/                      one coop's app
  app.toml                     its manifest: the app, its rung, the coop, the feats
                               it installs, their grafts and its jurisdiction
  core/                        always installed, used by every feat
    feats/                     its own feats
      circle/                1
      membership/            1
      person/                1
      policy/                1
      blob/                  3  bytes once, attachments on every record
      field/                 3  the field store and engine: custom fields on every record
    grafts/                    its own grafts
      circle-person/         1  tenures
      circle-policy/         1
    libs/                    2  shared code: analytics, body, commands, crypto, db,
                                guards, keystore, log, models, pdf, plugins, sign,
                                sockets, ui, vat; gobl, the standard the invoice
                                codec maps to
    notary/                  2  the cella Postgres extension: checks and signs every write
    shells/                  2  every transport, built per coop: analytics, cli,
                                docs, graphql, mcp, rest, web
    import/                  2  the import engine: parse, map, preview, dedupe, undo
    jurisdictions/           2  the jurisdiction record, currencies, rounding modes
    editor/                  3  the block editor, and its embed socket
    index/                   3  the reference index: every stored Ref, and its backlinks
    views/                   3  the view specs: card, collection, page, dashboard
    registry/                2  the registry and the plugin barrels, generated per build
    operations/              2  the pipeline: plan, check, build, rehearse, switch, verify
  feats/                       the feats, by category
    expense/                   claims for money spent, opened
      feat.toml                its category and requirements
      index.md                 its doc
      shared/models/           the domain, public, imported by client and server
        expense.ts             state, commands, decide, evolve
        events.ts              domain events, some public
        rules.ts               rules, as data
        sockets/receipts.ts    what expense accepts
        jurisdictions/fr.ts    France's data and rules, shaken out where fr isn't enabled
        codecs/                pure mappings to and from standards
      server/                  what runs on the coop's server
        api/                   calls, plural, which every shell serves:
                               commands/submit.ts, queries/mine.ts, importers/expenses.ts
        handlers/expense.ts    one per command: load, decide, evolve, append
        ports/index.ts         what a handler needs, as types
        drivers/               every adapter to the outside
          pg/                  all of its SQL: schema.sql (tables, row-level security,
                               compiled rules), views.sql, queries.ts
          peppol/send.ts       a network, for example: delivery through an access point
      client/                  what runs in the browser
        api/plugs/index.ts     what expense offers: a Claims tab on a person's page
        api/views/             mounted by core's specs: card, collection, dashboard, page
        components/            its own blocks, from the UI kit
        hooks/                 screen state, shared through context
  grafts/                      the heavy joints
    expense-project/           an expense filed under a project
      shared/models/rebill.ts  its command and rules
      server/api/commands/rebill.ts
      server/drivers/pg/schema.sql   the rebill junction, both sides by id
      client/api/plugs/index.ts      the project on an expense's page
  plugins/                     the light joints, owner-host; none built yet
    task-event/                task into the event
      index.ts                 binds quickCreate into agendaActions, and on agreed calls create
      @cella/plugin/task-event/client   generated: task's plugs, the event's sockets
      @cella/plugin/task-event/server   generated: task's api, the event's domain events
```

A number is the test that admits a part of core: **1**, every feat
needs it; **2**, it is infrastructure, not a domain; **3**, it is a
generic socket every record gets. Anything failing all three stays a
feat.

Every path above is today's: each move to it landed as its own
stream.

## Why

- Two joints and five axioms. A slice is a feat or a graft, in core or
  above it; a plugin holds no memory, so it is no slice.
- A graft never edits a feat.

## Costs

- Many possible installs: each feat is tested built on its own, and
  each whole category.
- Requirements are a second kind of dependency, though only at
  install.
- One build per coop, on its own server: each change is planned,
  checked, built, rehearsed, switched and verified, and rolls itself
  back on failure.

Two other shapes were set aside: modules that require other modules,
as most ERPs work, and modules joined by graft modules.

## Labels

Every check below carries one label:

- **enforced**: a tool refuses a break. The label names the check: one
  of the `cella check feats` runs (`tools/feat-check.mjs` and, through
  it, `tools/sql-check.mjs`, `tools/writes.mjs`, `tools/powers.mjs`;
  `tools/ui-check.mjs`), or where it says so `cella migrate`, `cella
  test`, the registry as it loads, or the notary at run time. Each has
  its negative tests in `tools/_tests/`, which `cella test tools` runs,
  and [enforcement](enforcement.md) lists them.
- **accepted**: ruled, not yet built; the docs say it, the code does
  not yet.
- **proposed**: not yet ruled.
- **convention**: review holds it; no tool sees it.

A check names the tool that holds it, or will once it is built; *no
tool yet* marks one no tool can hold today. A check holds no more than
its scope: what it cannot see is said beside it, as SQL built at run
time is beside `writes`.

## The axioms

### I. Sealing

**A feat reaches only core. Only plugins and grafts name two feats.
Only a slice's own commands write its data, each through the notary.**

- *enforced* (`feat-check`, `sql-check`): a feat outside core uses only
  core: its feats, grafts and libs. Every feat sits flat in its app's
  `feats/`, never one in another's ([feats](#feats)).
- *enforced* (`feat-check`): a core feat, in `core/feats/`, uses only
  core's libs and the notary, never another core feat nor a core graft
  ([core grafts](#core-grafts)); a lib imports no feat.
- *enforced* (`feat-check`): core's libraries sit in `core/libs/`. A
  node's `core/` holds its `feats/`, `grafts/`, `libs/`, `notary/`,
  `registry/` and `shells/`, and a package anywhere else under it, as
  one at `core/<lib>/ts` or `core/<lib>/rs`, is refused, naming it and
  saying to move it into `core/libs/` ([the tree](#the-tree)). The
  check reads only what git does not ignore, as every check reads the
  tree ([how the checks read the
  tree](enforcement.md#how-the-checks-read-the-tree)): a directory
  holding no file but ignored ones, as a move leaves its old path's
  `node_modules/` and build output behind, is no package.
- *enforced* (`feat-check`): a core feat has a feat's anatomy and
  layers: its package, and a core graft's, is laid out, each file but
  its `_tests/` in its layer's folder and no `src/` ([laid
  out](#laid-out)).
- *enforced* (`feat-check`, `sql-check`): a slice's folders are its
  layers. Every feat, graft, core feat and core graft holds its package
  at its own folder and its SQL in its pg driver, `server/drivers/pg/`;
  a package left at a feat's `core/ts/` or a slice's `ts/` is refused,
  naming the folder it belongs at, and so is a slice's SQL anywhere but
  its pg driver ([laid out](#laid-out)).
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
  shell](#the-analytics-shell)).
- *enforced* (`feat-check`): sockets and plugs name only core's types
  and their own feat's. A socket a feat's models declare is named for
  the feat, `socket('<feat>', …)`, and the file declaring it, as each
  file of its `./bindings` where its plugs are, imports no package of
  the tree but its app's core and the feat's own ([plugins](#plugins)).
- *convention*: a feat that stores a generic core Ref, like "about",
  "against" or "from", makes plugins possible without a link table.
- *enforced* (`sql-check`): no foreign key crosses a feat.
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
  ([installing](../../apps/org/core/feats/circle/index.md#installing)).
- *enforced* (`writes`, `sql-check`): writes stay home: a slice writes
  only its own schema ([writes stay home](#writes-stay-home)).
- *enforced* (`writes`): every write is a command through the notary,
  and only the notary appends to the log.
- *enforced* (`sql-check`): a migration writes no log entry: it changes
  schemas outside the notary, and calls no function that appends, nor
  writes the log ([migrations](#migrations)).
- *enforced* (`feat-check`, `tools/rules.mjs`): a rule's body uses
  only the builder: no calls, free variables or imports
  ([rules, enforced twice](#rules-enforced-twice)).
- *enforced* (`cella test conformance`; `feat-check`): every guard comes
  from a rule, but those listed `sqlOnly`, and every driver passes the
  conformance suite: TypeScript and SQL agree on every generated state
  and command; a slice registering a guard holds the suite
  ([conformance](#conformance)).
- *enforced* (`cella test conformance`; `feat-check`,
  `tools/guards.mjs`): a refusal is a rule's reason and fix, the same
  words in the preview and from the notary: each guard's `THEN`s are
  its rules' words compiled, and over generated states Postgres and
  `decide` say them alike; a ruled slice's conformance test holds both
  ([conformance](#conformance)).
- *enforced* (`feat-check`, `tools/guards.mjs`): a rule or a guard that
  runs only in SQL or only in TypeScript (`sqlOnly`, `tsOnly`) says why
  and is listed by the checker.
- *enforced* (the reference index at run time, `sql-check`; `cella
  test e2e refs`): Refs are declared: a slice declares each kind it
  keeps and each role its records store Refs in, once, as itself, and
  an entry storing a Ref no slice whose write it carries declared is
  refused, and the write with it ([references](#references)).
- *enforced* (`cella test e2e refs`): a Ref resolves as the viewer: its
  title and card only if they may read it, otherwise restricted; its
  Linked from too ([references](#references)).
- *enforced* (the notary at run time, by `circle_person.supports`,
  `membership_motion.supports` and `circle_person.holds`; `cella test e2e
  support`): a support mandate is time-limited and revocable: a motion
  grants a named outside person one role in one circle until a day at
  most 30 days on, and a later motion ends it; from either day they hold
  nothing by it ([who may run it](#who-may-run-it)).
- *enforced* (`writes`, `sql-check`): only `transaction` writes journal
  lines. Writes stay home refuses every other slice's insert, update,
  delete or trigger on `transaction.entry`, `transaction.line` or
  `transaction.journal`, in its SQL and in its TypeScript; a slice that
  posts to the books calls transaction's published write, `record`, as
  `bill-transaction` and `invoice-transaction` do, and registers a line
  check by `transaction.register_line_check` or an entry check by
  `transaction.register_entry_check`
  ([writes stay home](#writes-stay-home), [posting](#posting)).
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
  without reading the entry's currency ([money](#money)).
- *enforced* (`feat-check`, `tools/floats.mjs`): no float path: a
  slice's TypeScript and Svelte, outside its `_tests/`, reads no amount,
  rate or quantity by `parseFloat`, `Number` or a unary plus, but through
  `@cella/org-db`'s money ([money](#money)).
- *enforced* (`sql-check`): row-level security decides who reads a
  row, on every table ([reading](#reading)).

### II. Grafting

**A joint ties feats and exists only when all of them are installed. A
plugin holds no memory, and a graft holds only what needs all its
feats.**

- *enforced* (`feat-check`): a graft uses its feats and the smaller
  grafts among them, found by name, never one of equal or higher order
  ([graft order](#graft-order)); of them it imports only their
  contract, never a slice's `./app`.
- *enforced* (`circle.linked`, `circle_person.empowered`, `sql-check`'s
  `links`): a graft's permissions come from the records it links. A
  query needs read access on every end it shows, an end its reader
  cannot read shown as Restricted; a command needs power over every
  circle it changes or binds; a link binding a record that moves
  circle stands, each read judged again as its reader
  ([permission propagation](#permission-propagation)).
- *enforced* (`sql-check`): a graft's SQL reads a feat it joins only
  through what that feat publishes, its published queries, the
  functions it publishes as queries and its contract's views, never its
  tables, itself or through a function of the feat's that reads them,
  and a guard that must judge the whole through the feat's guard query,
  which only `cella_guards` may read, with no exception
  ([permission propagation](#permission-propagation)).
- *enforced* (`feat-check`): core grafts join core feats ([core
  grafts](#core-grafts)).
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
  ([custom fields](#custom-fields), [attachments](#attachments)).
- *enforced* (`ui-check`): embeds go through core's embed socket; no
  graft joins the editor to what it embeds ([embeds](#embeds)).
- *enforced* (`sql-check`, `feat-check`, `writes`): no SQL, commands,
  handlers or state in `plugins/` ([graft or plugin](#graft-or-plugin)).
- *enforced* (the shell's registry as it loads, `plugin.test.ts`):
  plugins hook their host's public domain events only, and plug only
  into their host's sockets ([how a plugin acts](#how-a-plugin-acts)).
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
  ([when a plugin acts](#when-a-plugin-acts)).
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
  plugin acts](#when-a-plugin-acts)).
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
  ([removing a feat](#removing-a-feat)).
- *enforced* (`cella migrate`): migrations run core first, then feats,
  then grafts from pairs up ([migrations](#migrations)).

### III. Layering

**A slice's layers import only the layers below. Other slices use only
its public models and its api.**

- *enforced* (`feat-check`): each layer imports only the layers below
  it. A laid-out package, expense's first, holds every file of its
  `client/`, `server/` and `shared/` in its layer's folder, and no
  `src/` beside them ([laid out](#laid-out)); its handlers reach the
  database only through its ports, and call no query of their own
  ([ports and drivers, laid out](#ports-and-drivers-laid-out)). Every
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
  ([the client's api](#the-clients-api); `tools/_tests/faces.test.mjs`).
- *enforced* (`feat-check`, `tools/specs.mjs`): **the shell mounts a
  feat's views by core's specs**, card, collection, page and dashboard.
  Every feat's `./app`, core's feats' and the log's with them, exports
  its views so, `views`, its handles, which the registry and the shell
  mount by spec ([the client's api](#the-clients-api)); a module of a
  package's app layer that builds an `App`'s collections by hand is
  refused, naming its line and the specs that declare each collection
  instead (`tools/_tests/specs.test.mjs`).
- *enforced* (`feat-check`): client layers import models, never a
  server layer.
- *enforced* (`ui-check`): **a slice's hooks export only `use*` hooks
  as values, and their state classes as types; a state class's methods
  are arrow fields** ([hooks](#hooks)). A module of a slice's `hooks/`
  exports a function named `use*`, a class or a type, and nothing else;
  a module outside the layer imports from it only its `use*` hooks as
  values, and a state class only as a type; a class in it declares no
  method but its constructor and accessors, each other an arrow field.
- *enforced* (`feat-check`, `tools/calls.mjs`) for every slice of the
  tree: **calls take and return arrays**, each command declaring
  `atomic` on its label, and every command has one result shape, what
  applied and what was refused with its reason and fix
  ([plural calls](#plural-calls)).
- *enforced* (`ui-check`): **nothing blocks while a write waits**
  ([immediate intent](#immediate-intent)). A write says it is pending,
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

### IV. Composition

**Only shells compose. Building is installing.**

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
  catalogue holds them all ([installing](../../apps/org/core/feats/circle/index.md#installing)).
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
  check names one once a slice does ([open](#open)).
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
  client's api](#the-clients-api)).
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
  ([installing](../../apps/org/core/feats/circle/index.md#installing)).
- *proposed* (the notary): every pipeline run records the authority it
  used: a motion, a mandate or an upgrade policy.
- *enforced* (`cella check registry`, `tools/registry.mjs`;
  `circle.installs`, `membership_motion.installs`; `registry.test.mjs`,
  `cella test e2e install`): **a build and an install are refused where
  the coop's jurisdiction lacks data in a feat that keeps it.** A feat
  keeps jurisdiction data where its models' `jurisdictions/` holds a
  file per country, `<code>.ts`, account's and transaction's `fr.ts`
  and `es.ts` today ([jurisdictions in the
  feats](#jurisdictions-in-the-feats)). `cella registry` refuses an
  `app.toml` installing such a feat with no file for its record's
  country, naming the feat and the country and saying what would fix
  it: add the country's data, or leave the feat out; `cella migrate
  --app` refuses the same. `cella migrate` writes beside each feat of
  the catalogue the countries it keeps data for, `countries`, none
  where it keeps none, and `circle.install_flaw` refuses an install by
  motion, or a category's, that would install a feat whose countries
  lack the coop's, read from `cella.jurisdiction`, at the proposal and
  as it is written
  ([installing](../../apps/org/core/feats/circle/index.md#installing)).
- *proposed* (the registry): an install is refused where an offered
  language lacks messages in an installed feat; it waits on the
  messages ([shaken at install](#shaken-at-install)).

### V. Evolution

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
  of its own.
- *enforced* (`feat-check`; `events.test.mjs`): every domain event
  carries a version, and every version ever written is frozen. A slice
  declares each of its `Event`'s versions in its models, `versions`,
  and each version's shape is fingerprinted member by member into the
  committed `apps/org/events.json`; an event with no version, a version
  whose shape changed and one not yet recorded are refused, and `cella
  public` records a new one ([domain events over
  time](#domain-events-over-time)). A public one adds only that other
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
  events over time](#domain-events-over-time)). A retired feat stays in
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
  ([features](../../apps/org/core/feats/circle/index.md#features)).
- *enforced* (`circle.retire_flaw`, `circle.retires` at run time;
  `cella test e2e install`): retiring a feat retires the joints that
  need it; a feat others require stays installed until they go. A
  retire's entry names the grafts joining each feat it retires, and a
  retire leaving an installed feat without one it requires is refused,
  naming the feat to retire with it or first
  ([installing](../../apps/org/core/feats/circle/index.md#installing)).
- *proposed* (no tool yet): saved work degrades: a saved view, sheet
  relation or circle template that points at a retired or available
  feat shows it as unavailable, and retiring first lists what it will
  hide.

## How a record changes

Every change starts as a command. **Decide** checks it against the
current state and returns domain events, or a refusal that says what
would fix it. **Evolve** applies the domain events to make the next
state, and the notary signs them into the log. The words are [the
glossary's](glossary.md#state); the checks that hold them are in
[Sealing](#i-sealing), [Layering](#iii-layering) and
[Evolution](#v-evolution), each labelled. Today's code runs each
command's evolve in SQL, as its fold: [commands](#commands) and
[folds](#folds) say how the notary holds it now.
Expense's, task's, project's, timesheet's, bill's, invoice's, payslip's,
account's, file's and import's live writes run their evolve in
TypeScript: their handlers load, decide, evolve and append
([handlers](#handlers)), and their folds stay the replay's engine, held
equal to each evolve ([replay equality](#replay-equality)).

### The pattern

Decide and evolve are two functions in the feat's model,
`shared/models/<record>.ts`. Neither reads a database, a clock or
randomness: the day a command is decided on is in the command.

```ts
// expense/server/handlers/expense.ts
const state = await expenses.load(input.expense)
const out = decide({ type: 'submit', expense: input.expense, day }, state)
if (!Array.isArray(out)) {
  return out // a refusal
}
const next = out.reduce(evolve, state)
return (await expenses.append(out, next, state.version)) ?? out
```

A command has one handler, in `server/handlers/`, which loads, decides,
evolves and appends. Append is atomic and may refuse, as decide does:
the notary checks that the actor holds the power and that the state has
not moved on since it was loaded.

### One command

A command may span slices. Admitting a member spans two: membership, in
core, and capital.

| Step | What happens |
|---|---|
| Load | The two share typed data, never each other's tables. |
| Decide | Membership decides. Capital adds its own decide step, plugged into admission, which opens the member's capital account. |
| Evolve | Each applies only its own domain events. |
| Append | The notary signs both slices' domain events into the log in one append. |

A slice may have no command of its own. Core's policy register writes
nothing of its own: its state is a passed motion's to carry out, a
motion's action adopting or ending a policy inside the motion's write,
and its evolve applies only the domain events that write carries for
it, `registered` and `ended`, read by policy's own keys
([replay equality](#replay-equality)).

A graft evolves as a feat does, from its own domain events alone. Its
evolve, `shared/models/evolve.ts`, reads its own ops' entries and the
part of a joined feat's entry its fold reads, by the graft's own
payload keys, and makes only its own state: a receipt's link, never the
expense or the file, which the expense's and the file's evolves make
from the same entry. Expense-file's, expense-project's and
expense-transaction's are the first; bill-transaction's,
invoice-transaction's, payslip-transaction's and returns-transaction's
follow them, each making only the link from an entry it posted to the
bill, invoice, run or distribution, never the entry, which is the
journal's. Account-membership-transaction's makes a member's capital,
their subscription, payments in from the bank, draws, repayments and
withdrawal, never the capital account or the entry, which the
account's and the journal's evolves make from the same entry, read by
the graft's own keys (`holding` and `posting`). Account-transaction's
holds no table of its own: it makes the carries, each entry carried
over with the accounts it opened, and hands the account's and the
journal's evolves the part of a carry they make (`opening` and
`posting`). Account-membership-payslip-transaction's makes an
associate's plan of instalments, what each run's payment withheld and
the payment in through pay it recorded, never the payment's entry,
which the journal's evolve makes. Account-membership-returns-transaction's
makes the credit of a part of the work share employed in shares, never
the entry nor what the member holds, which the journal's and
membership's evolves make from the same entry, membership's read by the
graft's own key (`crediting`). The work grafts' follow them too:
project-task's, project-timesheet's, payslip-timesheet's and
membership-task's, each reading the part of a joined feat's entry its
fold reads, as a task made in a project, an entry logged to one and a
run's preparation; and the grafts linking contacts, invoices, projects
and members, contact-invoice's, contact-project's, invoice-project's and
membership-project's, each from its own ops alone. Core's circle-policy, the first
core graft to, has no op of its own: it reads the part of a motion's
adoption and end its folds read, the writes the motion feat extends
with it, and makes what a policy grants and revokes, never the policy,
which is the register's, nor the motion. Membership-motion, the first
of the governance grafts, reads the part of the changes of core's
circles a motion carries out its fold reads, the circle or role, the
group, item or feature and what was replaced, and makes its own row of
what each replaced, never the change, which is core's circles', nor the
motion, whose evolve proposes an application's motion from the
proposal its entry carries. Document-membership's and
employment-membership's evolve their own readings and candidacies
from their own ops' entries alone; document-motion's and
motion-returns', which hold no table, read the part of a motion's
proposal their folds read, its actions to adopt a version and to
approve a distribution, and make what their views read of it, never
the action, which is the motion's. Meeting's grafts read the part of
the meeting feat's entries their folds read: document-meeting the
document a minute's creation starts, and meeting-motion the motion an
add names, each making its own row, never the meeting or its item,
which are meeting's; meeting-membership evolves its marks from its own
ops' entries alone.

### One evolve, four places

The same evolve serves every place that needs the next state:

| Where | When |
|---|---|
| the browser | optimistically, before the append |
| the live write | with the append |
| the log's replay | rebuilding the state from the first entry |
| an offline client | later |

The live write runs every slice's evolve; the browser runs those
of the forms that predict their write ([immediate
intent](#immediate-intent)). The log's replay still runs their SQL
folds, which replay equality holds equal to them, until `cella fold`
calls a slice's evolve, which [evolve as the replay's
engine](#evolve-as-the-replays-engine) proposes how; no offline client
is built.

### Rules, enforced twice

A feat declares its rules once, as data, in `shared/models/rules.ts`.
Decide interprets them wherever it runs: on the server, in the browser,
in a dry run and in a test. The feat's driver compiles them to SQL the
notary runs, which is the authority; its refusal says the same words as
the preview, the rule's reason and its fix, `<reason>. <fix>`, each
with the values it read.

```ts
// expense/shared/models/rules.ts
export const needsReceipt = rule({
  on: submit,
  when: s => s.status.eq('draft').and(s.receipt.exists()),
  refuse: { reason: 'no receipt attached to {id}', fix: 'Attach a receipt first.' },
})
```

`s` is a proxy: the arrow runs once, at build, to capture an expression
tree, and never during decide.

| A rule about | decide, in TypeScript | SQL and the notary |
|---|---|---|
| one record, or its lifecycle | enforces | enforces |
| several records, as a budget or a quorum | previews, from a read set the rule declares | enforces natively |
| concurrency | previews | enforces, alone |
| authority | previews | the notary enforces, alone |

- **Builder only.** A rule's body uses only the builder: no calls, free
  variables or imports.
- **Conformance.** Property tests generate states and commands and check
  that TypeScript and SQL agree on each.
- **Visible gaps.** A rule marked `sqlOnly` or `tsOnly` is listed by the
  checker, so every gap stays in sight.
- **CEL.** The builder's tree follows CEL, the Common Expression
  Language, so a rule a coop adopts by motion can later be written in
  CEL and share the same evaluator, SQL compiler and conformance suite.

#### The builder, built

Core's models library, `@cella/org-models`, holds the builder:
`rule({ on, when, refuse })` over a state, its terms' `eq`, `ne`,
`lt`, `le`, `gt`, `ge`, `in`, `exists` (CEL's `has()`) and `size`,
the conditions' `and`, `or` and `not`, and `count` and `sum` over a
list the state declares. A rule's `when` is what must hold: it refuses
when that is false. Its logic is SQL's, three-valued: an order or a list
test over a missing value is unknown, and an unknown condition refuses
nothing; `eq` and `ne` are CEL's, missing equal to missing. `decide`
interprets a list of rules over a state and names the first that
refuses, and `said` writes what it refuses in: its reason and its fix,
`<reason>. <fix>`, each `{field}` in them the value the state holds
there, as text, a day as `YYYY-MM-DD`, and `none` where it is missing.
A reason names no person, so no placeholder names a field holding one
([early and actionable](#early-and-actionable)).

A rule refuses, as it is built, what TypeScript and SQL would judge
apart. Its numbers are whole, as cents are, in `eq` and `in` alike. It
orders numbers and days alone: a day is a `Day`, made by `day` of a
`YYYY-MM-DD` the calendar holds, and compares only with a day, so no
string is ordered by SQL's collation. `size` measures a string, never a
number or a day, and `sum` folds a field of numbers, refusing a state
that holds another.

Core's db library compiles a rule to SQL (`refusing`): the negation of
what must hold, pushed down to its comparisons, so it reads as a
guard's `WHEN` is written. A driver maps each field to a column; one
never null compares with `=`, one that may be null with `IS NOT
DISTINCT FROM`. A column a rule orders names its type, a number or a
date; an order over any other column, or between a number and a date, is
refused as the rule compiles, as is a size of a number or a date. It
compiles a rule's words too (`saying`): its reason and its fix as one
string of SQL, each placeholder its column as text, coalesced to
`none`, so a missing value never makes the `THEN` null, which would let
the write stand; a placeholder naming a field no column maps, or a list,
is refused as it compiles.

#### Guards from rules

Every guard comes from a rule, but those listed `sqlOnly`. A slice's
guards stay its SQL, the authority, written where it makes them; its pg
driver lists each guard it registers in `cella.guard` (`guards`): the
function, the commands it judges and the columns its rules read there.
A guard's `WHEN`s are its rules on those commands, compiled, token for
token and in order. A rule marked `sqlOnly`, with why, has no condition
in TypeScript: its `WHEN` is written by hand at its place in the order,
as one over several records or over what the notary alone reads is,
and `decide` passes over it, its refusal declared all the same. A rule
marked `tsOnly`, with why, has no `WHEN`. A guard SQL alone writes, not
as a `SELECT CASE` of `WHEN`s, is listed `sqlOnly` whole, with why, as
the three every body's save runs are: whether each contributor holds
`discuss` and whether the saver reads the record are authority, and
whether the save merged the body the record held is concurrency.

A guard judges the record as the write leaves it, so a slice's rules
read that, with the payload and the actor. A slice whose handlers evolve
before the append, expense's, task's, project's, timesheet's, bill's,
invoice's, payslip's, account's, file's and import's, decides its rules
over the state evolve leaves, before it writes, and the guard judges the
same again as the notary settles the write.

#### Conformance

Core's db library holds the conformance suite, which each ruled slice's
`_tests/conformance.test.ts` runs, by `cella test conformance [NAME]`
and with its slice's tests: every guard the slice registers is one its
driver lists, and every one listed is registered, a guard from rules on
exactly the commands it lists; each guard from rules
holds its rules compiled; and over states generated near one each
command lets stand, Postgres runs the compiled `WHEN`s over each state
read as a row and `decide` interprets the rules over it, and both name
the same first refusal, or none, each rule the first to refuse some
state and some state passing. Where several guards of one slice judge
one command, each names its own rules, and is held to those alone. A
new driver passes the same suite. The preview's first refusal is so the
notary's: the guard the notary runs is the compiled `WHEN`s, token for
token (`unheld`), and over every generated state those `WHEN`s, run by
Postgres, refuse first by the rule `decide` names first, in the words
`said` writes (`disagreeing`).

The suite holds the preview's readers too, so whom the shell offers as
a reader of a record is whom row-level security lets read it. A slice
whose collection names its records' readers, whom a mention of one may
name, as task and project do, holds them by `unread`: over
generated seats, two circles beside the assembly and, for every power
the database grants or reads by, `read` and `discuss` among them, a
person holding it by a role seated in each circle and another holding
it over each circle from the assembly, with a person seated holding
nothing and one with no seat, and over a record in each circle, the
readers the preview names are exactly the people who, reading as
themselves, row-level security shows the record, some reading it and
some not. The test writes those seats and records, since a core library
writes no feat's table, in a transaction rolled back. A slice whose
server api names `readers` and whose conformance test does not call
`unread` is refused by `cella check feats` (`tools/guards.mjs`).

The suite holds the words too, so a refusal reads the same in the
preview and from the notary: each guard's `THEN`s, on each command it
judges, are its rules' words compiled (`unsaid`), token for token and in
order, a `sqlOnly` rule's among them; and over the states generated,
the words Postgres says for the first rule to refuse are those `said`
writes in TypeScript. A slice's conformance test that does not call
`unsaid` is refused by `cella check feats`, every slice's held, expense's
first ([layers and state](#layers-and-state)).

The same test replays the slice's fixture log through every upcaster
chain into its evolve, by core models' `replays`, where its models
declare versions ([domain events over time](#domain-events-over-time)).

`cella check feats` refuses a slice whose SQL registers a guard and
that holds no conformance test; it counts the gaps, and `node
tools/guards.mjs` lists them, each `sqlOnly` and `tsOnly` rule and guard
with why. Every slice's guards are rules, expense's first (L3, [layers
and state](#layers-and-state)), every slice held.

### Plural calls

Every command and query takes and returns arrays. Decide and evolve stay
singular, one record at a time, and the handler maps them over the
batch, so a bulk import, a multi-select action and a single edit share
one path and none makes a query per item.

```ts
// expense/shared/models/expense.ts
export const approve = command('approve', Approve, { public: true }) // all or nothing
export const importRow = command('import', Row, { atomic: false }) // each item alone
export const tag = command('tag', Tag, { atomic: 'caller' }) // tag(items, { atomic: false })
```

| | |
|---|---|
| Result | One shape in every mode: `{ applied, refused: [{ item, reason, fix }] }`. Atomic, any refusal means nothing applied, and `refused` names every item by its place: each one that caused it with its own reason and fix, each other, rolled back with the call, with the call's reason, naming the places whose refusal rolled it back. |
| Transaction | One in every mode. Item by item, each runs under its own Postgres savepoint. |
| Log | One entry per call, signed once: it holds the call's items and each item's outcome, applied, or refused with its reason. A single-record call is a call of one, so the log has one shape. |
| Effects | They fire once for the applied set, with one caused-by link. |
| Transports | Rest answers 200 where anything applied and 422 where nothing did; the cli prints both lists; the screen says "28 approved, 2 refused", each with its reason and fix. |

The member signs a call once, its items together, and the notary
appends one entry for it, with one receipt and one verdict
([trust](trust.md#one-server)). Item by item, the handler opens the
item in a savepoint of its own with `cella.item`, writes the item's
state and calls `cella.judge` last in that savepoint, which runs its
guards under the head's lock; a refused item's savepoint is rolled
back and the entry keeps the item in its place with its reason and fix,
never its payload, which applied nothing, beside the items that
applied, each as it is logged. The notary checks the rollback rather
than trusting it, and binds each write to one item: its trigger on
every state table counts each row the write changes against the item
open in it and refuses a write with none open, one savepoint opens one
item, in the call's order, `judge` claims only its own item's rows, so
no item's judgment claims another's, and a rollback to an item's savepoint takes its rows and
their count with it, so `submit` refuses the call whole, naming the
table and the item's place, where a row stands that no accepted item
claims, and a refused item's state never commits unlogged, nor a row written after the verdict that no effect's `follow` claims, which the notary refuses at commit, each effect followed in a savepoint of its own opened after the verdict, so it claims only the rows written there
([notary](../../apps/org/core/notary/index.md#calls)). An atomic call with any refusal applies
nothing, and a call where nothing applied is refused whole, as a call
of one is, so it uses no number and leaves no entry. An atomic call
refused so refuses every item by its place: each one its judgment
refused with its own reason and fix, and each other, which passed its
judgment and was rolled back with the call, with the call's reason,
naming the places whose refusal rolled it back. So is a call whose
items passed their judgments that the notary refuses at its `submit`,
or whose required reaction is refused: nothing applies, and each item
is refused by its place, one its judgment refused with its own reason
and each other with the call's. A call of one
keeps its item as the entry's logged payload, as every entry did before
calls; a call of several keeps its items under `$call`
([notary](../../apps/org/core/notary/index.md#calls)). Folds stay per
item: a plural entry folds item by item, in the call's order, each
applied item by its op's fold and a refused one by none
([folds](#folds)).

Expense's calls are the first built so, and every slice's follow them,
core's feats and grafts, feats and grafts
([layers and state](#layers-and-state)). Each command's label in its
`models/commands.ts` declares `atomic`: `true`, all or nothing; `false`,
each item alone; or `'caller'`, which its caller chooses per call, all
or nothing where it does not. Its handlers map each item to the write
its command made of one, and core's db runs them as one call (`call`,
[db](../../apps/org/core/libs/db/index.md)): a call of one as the write it
always was, its entry's payload its item; a call of several signed
once, its requests together, then item by item in a savepoint that
`cella.item` opens, its state written and judged last by
`cella.judge`, a refused item rolled back to its savepoint, and the
call submitted once. Every command answers `Called`, `{ applied,
refused, entry }`: the values of the items that applied, in the call's
order, each refused item by its place with its reason and fix, and the
entry that logged the call, none where nothing applied. A refusal a
rule makes keeps its reason and its fix apart; a guard's or a
trigger's is its reason alone. A query by id takes the ids it reads and
returns their rows, one it cannot read left out; a graft's read of the
records it extends answers one value for each id, in their order, what
it adds to that record's page, and reads once for the call what every
record shares, as the projects one may be filed under. `cella check feats`
holds it for every slice of the tree, core's feats and grafts, feats
and grafts, a new slice from its first commit. Of each slice
held, every command its
labels declare names `atomic`, and its api's function of that verb,
`<verb>` for its own entity and `<verb><Entity>` for another, a
hyphenated verb's later words after the entity (`save-period` on
`body`, `saveBodyPeriod`),
takes a list first and answers `Called`, as the compiler sees it; a
command its labels declare that its own handlers never name and a
graft's handler writes is that graft's call, held as the graft's, its
api held for it by the function its op names, a reaction's
write among them, as account-membership-transaction's
`subscribeCapital` follows an admission; and a graft's api is held for every command of a feat it
joins that its slice serves in the feat's place, its handlers writing
it, by the function that command's op names, atomic as that feat's
label declares, as bill-transaction's `approve` and `pay` replace
bill's own.
A slice declaring no command, which holds no `models/commands.ts`, as
the governance grafts declare none, has no label to hold, and its reads
by id take the ids they read as every slice's do; a slice exporting no
`./api`, as account-returns, employment-timesheet and core's
circle-person, whose rules and guards are their SQL alone, has no call
to hold; nor has a slice holding no package, as
expense-invoice-project-timesheet, retired, keeps its migrations alone.

The web shell's transports answer a plural call for every command
whose collection's action is `plural` (`@cella/org-db`), expense's,
bill's, invoice's, payslip's, account's, file's, import's, task's, project's, timesheet's, contact's, employment's, report's, document's, membership's, transaction's, motion's and returns', circle's feature and layout commands', person's, blob's and field's, and the work grafts', the finance and membership grafts', transaction's posting grafts', the capital grafts' and payslip-timesheet's and project-timesheet's, today: its REST, `POST /api/<feat>/<verb>` with `items`, and its
remote function, `send` with `items` ([remote
functions](#remote-functions)). Each item's fields are read into its
input by the action's reader, as a form's are, the command is called
once with them all, and the member signs the call once. The answer is
200 where any item applied and 422 where none did, a call the notary
or a required reaction refused whole among them: its `done` is the
call's outcome, Settled with the call's entry or Refused with each
item's reason, and its `called`, `{ applied, refused, entry }`, names
each applied item by its place in the call and each refused one by its
place with its reason and fix, never an item's value. A call names
`atomic` only of a command whose label leaves it to its caller; asked
of any other, it is refused 400 before anything is signed. A call of
one, by `fields` as a form posts it, is the write it always was
(`single`). The cli shell's user commands print a plural call's answer
item by item ([user commands](#user-commands)).

### Domain events over time

Every domain event carries a version, and every version ever written is
frozen, since the replay needs it.

- **A version** is declared beside the slice's `Event`, in the same
  module of its `shared/models`: `versions`, one number for each `type`
  its events take, `as const satisfies Versions<Event>` from
  `@cella/org-models`, so the compiler refuses an event left out. Every
  domain event is at v1 today.
- **A new shape** is a new version, never an edit. `feat-check` reads
  each slice's `Event` and `versions` by the compiler, each event's
  shape written out as `cella check public` writes a request's, and
  holds it to `apps/org/events.json`, which records every version's
  fingerprint, member by member, keyed by `<slice>:<type>` and then by
  version. A version whose shape is not the one recorded, an event with
  no version, an event or a version recorded and no longer declared,
  and one not yet recorded are each refused; `cella public` records a
  new event or version, and refuses what changed or went as the check
  does.
- **Upcasters**, one pure function per step, v1 to v2, sit in the
  slice's `shared/models` beside its versions, as `upcasters`, typed
  `Upcasters<Event>`, `Object.freeze({})` while every event is at v1;
  `feat-check` refuses versions with no upcasters beside them.
  `upcast` runs an event written at one version through each step to
  the latest, refusing a chain with a step missing, so evolve only ever
  sees the latest shape, and the replay runs old entries through the
  chain.
- **The log keeps each entry's versions.** A slice registers the version
  of each domain event an op makes in `cella.event_version`, by
  `cella.lets_version(op, event, version)` from its pg driver's SQL: a
  feat for its own ops, a graft for an op of a feat it joins whose fold
  makes another's event, as a posting makes the journal's, a graft for
  its own events, on its own ops and on a joined feat's whose entry its
  fold reads, as expense-transaction's `charged` on an approval, and a feat or
  a graft for an op of its own whose fold makes a core feat's event by
  calling that feat's published fold, as an upload's makes blob's
  `hosted`. An entry's versions name each event once, so a core feat's
  event made on a host's entry is named apart from the host's own, and
  the check reads an event the host's own slices declare as theirs
  first. When an entry
  is appended, the notary stamps its logged payload with `$v`, the
  version of each event its op makes, `{event: version}`; the payload's
  digest is under the entry's hash, so a version once written never
  changes and `verify_log` holds it. `cella.items` leaves `$v` out of
  what the folds and a replay read as the payload. A slice's `Entry`
  reads it as `v`, and its `replay` runs every event through `upcast`
  from the version its entry was written at before evolve, refusing an
  entry that holds none, so production replays an old entry as
  conformance would; an `erased` event, which the replay makes from an
  erasure's `$erasure` marker and no command writes, is made at its
  latest. `feat-check` refuses a slice declaring versions whose
  `replay` calls no `upcast`; a registration of an op not the slice's
  own or a joined feat's, of an event no slice it may name versions, at
  a version `apps/org/events.json` does not record as that event's
  latest, or twice; and a versioned event, but `erased`, no op
  registers.
- **Conformance** replays each slice's chain: its conformance test
  holds a fixture log, each event the version it was written at
  (`Written<Event>`), holding each of its domain events at every
  version from 1 to its latest, and `replays` runs each through
  `upcast` and folds them all by its evolve. It fails where the log
  leaves an event at some version out or holds one its slice declares
  no version of, where a chain is broken, and where the events, upcast,
  no longer fold, naming the event; a new version adds its old shape to
  the log, so the old one keeps folding. `feat-check` refuses a slice
  declaring versions whose conformance test calls no `replays`.
- **Public** adds only that other slices may depend on the latest shape,
  which is fingerprinted. An internal domain event may gain versions
  freely, and never changes an old one.
- **A feat's states**: available, in the catalogue and not built;
  installed; retired, built read-only, its evolve and upcasters kept,
  its commands refused and its queries still answering. A retired
  feat stays in its coop's `app.toml`, so its versions, upcasters and
  evolve are built and its chain replayed, and `cella migrate` refuses
  a build lacking a feat its log holds an entry of. A motion may
  reinstate a retired feat.

### Lifecycles

A lifecycle is the commonest rule. A record's statuses are declared
once, and Cella writes the decide and evolve that move between them and
the SQL that holds them, so a lifecycle is enforced twice as any rule
is.

A slice declares it in its models' `status.ts`, with `lifecycle` from
core's models library: the column it is, `<table>.<column>`, its
statuses in order, each in one of the kit's five categories, and its
moves, each command that moves the record by its id, with the statuses
it moves from, the one it moves to and, where it keeps one, the field
it sets to the write's day; and, where it has any, `editable`, the
statuses whose record is edited in place, an update that leaves it in
such a status, as a draft's, being declared and no move.

```ts
// bill/shared/models/status.ts
export const status = lifecycle({
  column: 'bill.status',
  states: [
    { value: 'recorded', category: 'unstarted' },
    { value: 'approved', category: 'started' },
    { value: 'paid', category: 'completed' },
  ],
  moves: {
    'bill:bill:approve': { from: ['recorded'], to: 'approved', stamp: 'approved' },
    'bill:bill:pay': { from: ['approved'], to: 'paid', stamp: 'paid' },
  },
}) satisfies Lifecycle
```

The command that makes the record is no move: the record begins in its
first status, which its column's `DEFAULT` names. A lifecycle declares
one status and one move at least; a status no command moves is a
`CHECK`, no lifecycle. From the declaration, the lifecycle gives:

| | |
|---|---|
| `before` | a rule per move over the record before the write: it is in a status the command moves from. Decide previews by it. |
| `after<S>(op)` | the rule a move implies over the record as the write leaves it: it is in the status the command moves to, and its stamp is the write's day (`today`). Its types hold the state `S` to the lifecycle: it holds the status as one it declares, and, for a move that stamps one, that field and `today` of one type. The slice places it among its rules, and its guard's `WHEN` is it compiled. |
| `step(record, op, day)` | the evolve step: the record in the status it moves to, its stamp the day, refused where it is in none the command moves from. Its type is what it returns: the record with its status the one `op` moves to and its stamp the day's type, the rest as it was, by each move apart where `op` is one of several. A slice's evolve calls it, and keeps the rest of what an event changes. |
| `allows(from, to)` | whether a move leads from one status to the other. |
| the kit | its column and states, a `Lifecycle` the board and the pills draw. |

Its SQL is core db's to write (`lifecycleSql`): the column's `CHECK`,
its statuses listed in order, and the transition its trigger refuses
outside, `(OLD.status, NEW.status) NOT IN ((from, to), …)`, one pair per
status a move leads from, then one, `(draft, draft)`, per status edited
in place. Conformance holds them: `lifecycleUnheld`
finds both, token for token, in the slice's migrations; and
`lifecycleDisagreeing` holds the table as installed to the lifecycle,
in Postgres, each probe rolled back: its one `CHECK` over the status
alone lists the declared statuses; a row in each is inserted, and one
in a status none declares, chosen outside them, is refused by that
`CHECK`; and from a row in each declared status, an update to each
status stands, moving that one row, where a move's `before` rule lets
it and leads there, or it stays in a status edited in place, and is
refused, by a trigger, otherwise. A slice's
conformance runs it on its own table, and with its trigger dropped, a
refusal added or its `CHECK` dropped, to see each named.
`cella check feats` holds its states equal to the column's `CHECK`, as
for any status. Bill's lifecycle is the first so declared, and its
evolve the first to call its step; expense's is the first with a status
edited in place, its draft. Every status a command moves is declared as
one: bill's, expense's, membership's and meeting's, whose
hold and cancel each move a scheduled meeting and stamp its `settled`.
Task's status is a register any move sets, never a move from a status,
and stays a `CHECK`.

### The notary and the log

The notary is the only path that appends to the log: one append is one
Postgres transaction, holding the state and the signed entry, one per
call, its items each with its outcome and its domain events each with
its version ([plural calls](#plural-calls), [trust](trust.md#one-server)). It refuses an append whose actor holds
no power for the command, whose state has moved on, or that a rule's
SQL refuses, each with the rule's reason and fix. A write commits only
rows of the slices its entries span: each op's own slice and the
slices extending it, which register its folds, and those whose
published writes their folds call. At commit the notary refuses a row
any other state table gained, lost or changed in the write's
transaction, naming the table and the slices it spans
([span](../../apps/org/core/notary/index.md#span)). Whether a command is
confluent, bounded or ordered follows from which commands conflict
([conflicts](conflicts.md)). The replay folds the log, entry by entry,
into an empty database and rebuilds every slice's state, and it reaches
the same state the live writes did, which `cella test e2e` checks for
every scenario ([folds](#folds)).

## Agents

### An agent is a user

An agent fits the normal user model and is told apart: a core person of
kind `agent`, with its own key, badged wherever it appears. It is never
a slice, a plugin or a graft.

| | |
|---|---|
| Served api | It acts through the served api under its own identity, like any user. |
| Rules | They are enforced twice, as for anyone, with the same reason and fix. |
| Dry runs | Decide previews a change before it acts. |
| Plural calls | With `atomic`, as for anyone. |
| Reads | Row-level security holds, so what reaches a model provider is limited by design, and the vault's personal data never leaves. |
| The log | Every entry names the agent, its actor, and its operator, `operator` in its payload. |

### Every agent has an operator

An agent cannot exist without one, and holds no more than its operator
gives it: a power it uses by a mandate passes only where its operator
gives that power too, as below, and a right every person holds is its
own, as it is anyone's. A vote and an action carrying out a motion are
bounded the same way, though no mandate grants either: an agent votes
only where its operator votes on the motion itself, a person on its
roll, a role whose seats its procedure calls, the motion's own circle;
and it carries out a motion only where its operator answers in the
motion's circle, a person seated there, a role of it, the circle itself
([motion](../../apps/org/feats/motion/index.md#guards)). Every entry an
agent makes names its operator, whatever its command, a power or none,
and core's agent check on every command refuses one naming none or
another than its own
([circle-person](../../apps/org/core/grafts/circle-person/index.md#agents)).

An agent writes only under **the agent's mandate**, its operator's
grant of authority to act at all, short-lived. Whoever answers for its
operator grants it for one to seven whole days, over one circle's
records or the whole coop's; the agent renews it before it ends, signed
by its own key, with no person signing in; and whoever answers for its
operator revokes it, the agent's next write seeing it. Its key has no
end date: what ends is the mandate. Core's agent check refuses every
command of an agent holding none in force on the verdict date, its
renewal among them, so a mandate past its end or revoked is renewed by
no one and only a new grant restores it; and a mandate scoped to a
circle refuses a power held by a mandate over another circle's records,
while a right reaches past it. It grants no power: an agent's powers are
still its seats' and rights', bounded by its operator's
([circle-person](../../apps/org/core/grafts/circle-person/index.md#the-agents-mandate)).

| Operator | Who answers on a day | What the agent may hold | A typical agent |
|---|---|---|---|
| a person | that person | a subset of the person's own powers, delegated, never more | a member's personal assistant |
| a role | whoever holds the role's tenure that day, so succession is automatic | the role's mandates, or fewer | Scribe, operated by the secretary role |
| a circle | the circle, together; any seat can pause it | mandates the circle grants by motion | a finance circle's bookkeeping agent |

### Human-only commands

Some decisions are people's alone, and which is the coop's to say,
never cella's: a rule its assembly adopts by motion, as every policy is
([policies](#policies)), marks the commands only a person makes, each
by its id, and the notary refuses an agent there. Cella hardcodes none,
and no command declares it.

```text
Only a person, never an agent, makes a payment: {human_only: bill:bill:pay, expense:expense:reimburse, payslip:run:pay, transaction:transaction:pay}
```

- **Which**: the commands the coop's human-only rules in force mark; a
  coop that adopted none lists none. A rule may name a command of a
  feat not yet installed, which it holds once the feat is.
- **Copied at adoption**: core copies each command into its own rows,
  `circle.human_only`, as the rule is adopted, and revokes them as it
  ends or is replaced; the guard reads those rows, never the wording
  ([circle-policy](../../apps/org/core/grafts/circle-policy/index.md#human-only-commands)).
- **Refused**: core's guard on every command, a power or none,
  `circle_person.human`, refuses an agent's entry for one a rule in force
  on the verdict date marks, naming the rule and what would fix it, a
  person making it or a motion ending the rule; the preview says the
  same before it is made
  ([circle-person](../../apps/org/core/grafts/circle-person/index.md#human-only-commands)).
- **Started from a template**: a new coop's rules come from the template
  it adopts in one motion ([templates](#templates)); every template the
  generator builds carries five, each a default of the form, naming its
  votes, approvals, payments, employment and membership, which a coop
  leaves by motion as it leaves any default. Lanterne's founding motion
  takes the same five.
- **Why**: a coop keeps agents out of the AI Act's high-risk areas and
  the automated decisions of GDPR Article 22 by saying so here.

### Where agents run

Outside is the baseline; inside is optional.

- **Outside, in core**: core gives an agent its identity, its operator
  and its mandates, and the mcp shell, and a coop brings any MCP client.
- **Inside, optional**: an `agent` feat runs built-in jobs, each
  triggered by a public domain event and run by a runner with a model
  provider the coop chooses by motion.
- **Scribe** is the first job: it drafts motions from finalised
  minutes, operated by the secretary role.

## Where code lives

A slice's code lives in its layers, a folder each, from the shared
models at the bottom to the screens at the top; [on disk](#on-disk)
shows them in `expense/`. Two arrows reach the client, and they mean
different things. **Imports** are code: each layer imports only the
layers below it, and client code imports only the models, never a
server layer. **Calls** happen at run time: a state class sends one,
the shell carries it to the server's api, and the answer comes back
typed. The checks that hold the layers are in
[Layering](#iii-layering), each labelled; the layers the code has
today are [inside a package](#inside-a-package).

| Layer | Folder | What it holds |
|---|---|---|
| models | `shared/models/` | what a record is and what can happen to it |
| ports | `server/ports/` | what a handler needs from storage, as types |
| handlers | `server/handlers/` | one per command: load, decide, evolve, append |
| drivers | `server/drivers/` | every adapter to the outside, each behind a port |
| api | `server/api/` | what the server offers, as abstract calls |
| hooks | `client/hooks/` | screen state, shared through context |
| components | `client/components/` | the slice's own blocks, from the UI kit |
| api | `client/api/` | what the shell mounts and other slices reach: views and plugs |

### Models

The model says what a record is and what can happen to it: its state
and lifecycle, its commands and queries with their schemas, its domain
events, its rules, the sockets it accepts, and decide and evolve
([how a record changes](#how-a-record-changes)). Its rules are data,
declared once in `rules.ts` ([rules, enforced
twice](#rules-enforced-twice)). Its codecs, in `codecs/`, are pure
mappings to and from a standard, with no I/O. Its words, its labels
and tones, live here too.

```ts
// expense/shared/models/expense.ts
export type Status = 'draft' | 'submitted' | 'approved' | 'reimbursed'
export type Expense = {
  id: string; member: string; total: number
  status: Status; submitted: string | null; receipt: string | null
}
export const submitInput = v.object({ expense: v.string() })
export const submit = command('submit', submitInput)
export const submitted = event('submitted',
  v.object({ expense: v.string(), day: v.string() }), { public: true })
export type Refusal = { reason: string; fix: string }
```

- **Public**: a domain event or command declared public may be
  depended on by other slices, which subscribe to it, guard on it or
  import it through a barrel. Only these are fingerprinted ([domain
  events over time](#domain-events-over-time)).
- **Served**: one declared served is exposed by the shells, through
  web, rest, graphql and cli, as commands and queries are by default.
- **Sockets**: a socket lives in the models, not the client, since the
  layers that fire it sit below the api and must see it. It names no
  peer.
- **Small**: the model is public, so it stays small.

```ts
// expense/shared/models/sockets/receipts.ts
// The Receipts tab on an expense's page.
export const receipts = socket<{ data: Expense }>()
```

### Ports

A port is what a handler needs from storage, written as a type: load a
record, append its domain events, read a list. Append is atomic and may
refuse: the notary checks the actor's power and that the state has not
moved on, and its refusal comes back as decide's does. Enforcing the
declared rules is part of the contract: a driver is complete only when
it enforces every one, so porting to another database takes one rule
compiler and one conformance suite.

```ts
// expense/server/ports/index.ts
export interface Expenses {
  load(id: string): Promise<Expense & { version: number }>
  append(events: Submitted[], next: Expense, version: number): Promise<void | Refusal>
  read(): Promise<MineRow[]>
  // and inside append, every rule in rules.ts, compiled: the authority
}
export type Ports = { expenses: Expenses; day: string }
```

### Handlers

A handler loads the state, decides, evolves it and appends the domain
events, one handler per command; [the pattern](#the-pattern) is
expense's submit. Its append applies only if the record's version is
the one it loaded, so a write decided against a stale state is
refused, never overwriting another; the load takes no lock
([open](#open), decided by default).

A handler loads as its reader. What it decides on, it loads through its
ports before the write's transaction, on the connection the server
lends its reader, under every row-level policy they read by
([reading](#reading)), never on the write's transaction, which reads
the whole. A record its reader cannot read loads as none, and is
refused as a missing one is, in the same words, so a refusal never
tells that a record exists. Core's write path runs it: a write declares
its load beside its state (`load`), and `write` and `call` run each
item's load on the reader's connection, `Deps.db`, after the request is
signed and again on each retry, handing what it loaded to its state; a
load's refusal refuses a write of one before any transaction, and an
item of a call at its place, as its state's would. An effect, which no
reader asks for, loads in the transaction of the decision it follows.
What a load reads binds nothing: the append applies only at the version
loaded, and the guards judge the whole as the notary settles it. Since
each item of a call loads before the call's transaction, no item's load
sees what another wrote, and a second move of one record in a call is
refused as an append over a record moved since its load.

Expense's handlers are built so. A move and a body's save load the
expense the command names as their reader, and a command on an expense
not there, or on one its actor cannot read, is refused there, `no
expense <id>. Name an expense the coop holds.`, before any payload is
built; inside the notary's transaction `write` opens, a move reads the
write's verdict date.
Decide reads the command as the domain event its entry will be, on the
verdict date and by the actor, evolves the state by it, and judges the state evolve leaves by the
slice's rules; a move the lifecycle does not make from the status
loaded is refused by evolve, in the lifecycle trigger's words, and a
rule's refusal says the rule's own. The append writes the state evolve
left, its personal values the command's own, and returns what the
entry carries; an expense's version is the status it was loaded in,
which every move changes, so an append over one that has moved since
changes no row and is refused. A claim has no state to load: inside
the transaction, it reserves its number and names its circle and
currency, the root's and the coop's base where the claim names none, and the append inserts the
expense evolve makes from none. The guards still judge the write as the
notary settles it, the authority.

Every feat's and core feat's handlers load so, as expense's do: each
command naming a record loads it through its slice's port as its
reader, and one not there, or one its actor cannot read, is refused
there in the words a missing one's refusal gives, `no bill <id>`, `no
motion <id>`, before any payload is built. What the paragraphs below
call a handler's load is this load, but for what must be read inside
the transaction: the verdict date and who writes, a number reserved, a
row locked so what follows it takes the next number, and the totals a
rule sums over the whole, which the state reads there. A write whose
state locks its record and reads it again, as a body's save does,
loads it as its reader first and is refused there as one not there. A
write whose actor is no reader yet, as the founding, a sign-in and an
enrolment are, names no record its actor reads, and loads inside its
transaction. So do a motion's stance and close: a founder votes on and
closes the motions of a coop that has installed nothing, whose seats
cover no read yet.

Every graft's handlers load so too. Each command naming a record of a
feat the graft joins loads that end through the graft's port as its
reader, on the reader's connection, by the feat's published query, its
`readable` (a document's version by `document.versions`), each record
its reader reads with its id and its circle,
which reads as its reader, never by the feat's table, as every read a
graft makes of a feat it joins does ([queries in SQL](#queries-in-sql)),
and an end not there, or one its actor cannot read,
is refused there in the words a missing one's refusal gives, `no motion
<id>`, `no invoice <id>`, before any payload is built; the graft's
trigger, refusing a missing end inside the transaction, says the same
words. A graft that runs a feat's write
inside its own hands on the feat's load beside its own, so tabling a
motion loads the meeting as the meeting feat does and the motion as the
graft does, refusing a motion its reader cannot read as one not there;
the item keeps the title its member names, never the motion's, so
neither the item nor its entry carries a copy of it
([meeting-motion](../../apps/org/grafts/meeting-motion/index.md)). What a graft's rules judge, as
expense-project's of a rebill, is the record its reader loaded; what
its state reads again inside the transaction, the link it evolves and
who writes when, is read there, and its guards and triggers judge the
whole as the notary settles it. A record the write itself makes, as a
claim's receipt attaches to the expense the claim makes, is read inside
the transaction.

Task's handlers are built the same way. A move, a completion and a
change load the task the command names and evolve it by the command's
event; a move to done is refused before evolve, a completion's to
make, and task's rules judge only its comments, so what evolve leaves
goes to the append as it is. A task's version is the status it was
loaded in; the append writes the status and completion day evolve
left, and the priority and due day only where evolve changed them, so
a change of one register leaves another a concurrent write set. A
creation reserves its number and names the assembly's circle, and the
append inserts the task evolve makes from none.

Project's handlers are built the same way. A milestone's add and
completion, a budget, an archive and an icon load the project the
command names with its milestones, locking its row so a milestone
added takes the number after the last, and evolve it by the command's
event; a write over an archived project, but an archive, is refused
before evolve in its trigger's words, and a budget is judged by
project's rules over what evolve leaves. A project's version is its
archive day as it was loaded, live or archived, its one status; the
append writes the budget, icon and archive day only where evolve
changed them, inserts the milestone evolve added and sets the
completion day it gave. A creation claims the id the command names,
refused where it is taken, with its circle and the coop's base
currency, and the append inserts the project evolve makes from none.

Timesheet's handlers are built the same way. A log reserves its entry's
id and loads its member's month of its day in its circle, a correction
the entry and its month, and a submission and an approval the month,
a submission with its entries with time in them; each evolves them by
the command's event. What evolve would refuse, a write over an approved
month, a correction of no entry and an approval of a month not there
or not submitted, is refused before evolve in its trigger's or its
guard's words, and timesheet's rules judge what evolve leaves. A
month's version is its approval day as it was loaded, approval being
the one ordered write, so a log, a correction and a submission stay
confluent with one another; the append inserts the entry evolve added,
brings the one it corrected down to the minutes given, makes or keeps
the first day of a month evolve submitted and approves one it
approved. An entry's minutes are personal: evolve holds only their
commitment, and the append takes them beside it.

Bill's handlers are built the same way. Its version is the status it
was loaded in, as an expense's is. A record has no state to load: the
load prices its lines and reserves its number, circle and currency, and
the append inserts the bill and its lines; the same supplier's
reference recorded again loads the bill it merges into, and writes
nothing new.

Invoice's handlers are built the same way. An invoice has no status, so
its version is the days it was loaded sent and voided on, the two
columns a send or a void changes. An issue has no state to load: the
load spends its series' next number, prices its lines and names its
seller, circle and currency, and the append inserts the invoice and its
lines. A payment is a row of its own, which evolve leaves the invoice
without: it loads the invoice and appends the payment.

Payslip's handlers are built the same way. A run's version is its
approval and payment days as it was loaded, the two columns an approval
or a payment changes, and the append sets only the one evolve changed.
A generation has no run to load: the load reads what each salaried
member is due, in the month's one currency, evolve makes the run from
none with a payslip for each, every figure a commitment the notary
makes, and the append inserts the run and its payslips with the figures
the load read.

Account's own handlers are built the same way: each loads the periods,
the chart, a holder's accounts or the terms a rule makes, evolves them
by account's evolve, judges them by its rules and appends them only
where they are as loaded, and what a graft's write opens through
account's published writes, `opening` and `holding`, is evolved the
same way ([account's handlers](../../apps/org/feats/account/index.md#handlers)).

File's upload is built the same way: it loads no file, the load
reserving its number and naming its circle, the root's, its blob stored
first by blob's own write; evolve makes the file from none, its rules
judge it and the append inserts it, and a graft's store through file's
published write, `storing`, is evolved the same way
([file's handlers](../../apps/org/feats/file/index.md#handlers)).

Import's record is built the same way: it loads no run, the load
reserving its number and naming its circle, the root's; evolve makes the
run and its lines from none, its rules judge it and the append inserts
it ([import's handlers](../../apps/org/feats/import/index.md#handlers)).

Transaction's postings are built the same way, in `record`, which its
post, pay and adjust share and a graft's posting calls through
transaction's published write: the load reads the journal's counter and
the verdict date, a correction's the entry it corrects; evolve posts the
entry under the journal's next id, a person's figure as its commitment,
and refuses one that does not balance; its rules judge a payment and a
correction; and the append writes the entry and its lines. An entry's
version is the journal's counter as loaded, so an append over a journal
another posting moved since is refused as a serialization failure, which
`write` retries whole on the moved journal
([transaction's handlers](../../apps/org/feats/transaction/index.md#handlers)).

Motion's are built the same way: a proposal loads the year's next number
under the lock on the numbering and the procedure it names, evolve makes
the motion and its actions from none, its rules judge it, and the append
inserts it and fixes its roll; a stance, a message and a close load the
motion they name, a message the one it answers, and the write's receipt,
evolve gives the stance or the message, or closes the motion at that
receipt, its rules judge it, and the append writes it only where the
motion is still open as loaded, its version, a close then counting its
roll. An adoption and an end read the action they carry out from the
motion loaded and run through the register's published write, the
procedure an adopted procedure policy makes evolved and copied after it.
A title, a text, a message and a secret stance stay commitments; the
roll, those counted and each procedure's terms stay read from core's
seats, the counts and the policy register
([motion's handlers](../../apps/org/feats/motion/index.md#handlers)).

Contact's handlers are built the same way. An add, an update, an
archive and an erase load the contact the command names and evolve it
by the command's event, each personal value the commitment the notary
makes; what evolve leaves breaking what contact's triggers hold is
refused before the append in their words, and an erasure is judged by
contact's rules. A contact has no status, so its version is its every
column but its body as it was loaded; the append sets each field
evolve changed, and each personal value the write gives as it gives it.
An add claims the id the command names, refused where it is taken, and
the append inserts the contact evolve makes from none
([contact's handlers](../../apps/org/feats/contact/index.md#handlers)).

Employment's hire is built the same way. It loads the worker the
command names, and a hire's version is that there is none; it evolves
the hire from none by employment's evolve, the worker's name the
commitment the notary makes, refuses before the append what evolve
leaves breaking what `employment.worker` holds, in words that say how
to fix it, and judges the rest by employment's rules. The append
inserts the worker only where no worker holds the address still, so a
hire racing another of the same worker is refused
([employment's handlers](../../apps/org/feats/employment/index.md#handlers)).

Report's save is built the same way. It loads the report the command
names, with whether the feat draws one under that id, and its version
is its every column but its body as it was loaded, or that there is
none; it evolves the save by report's evolve and judges what evolve
leaves, refusing before the append a report breaking what
`report.report` holds, in words that say how to fix it, then by
report's rules. The append inserts a report evolve made from none only
where no report holds the id still, and saves one again only where it
is still at its version, so a save racing another is refused
([report's handlers](../../apps/org/feats/report/index.md#handlers)).

Document's handlers are built the same way: each loads the document the
command names, or the version a comment names, with its binding version
and the verdict date and receipt, reserving the numbers of the rows it
makes; document's rules judge it over what it loaded and the rows it
makes, evolve gives the next state and the append writes what evolve
added. Its edits, versions and comments only add rows, so they stay
confluent and check no version; an adoption's and a generation's version
is the document's binding version as it was loaded, and an append over a
document another adoption moved since is refused
([document's handlers](../../apps/org/feats/document/index.md#handlers)).

Membership's handlers are built the same way: an invitation, an
application, an admission and each move of the lifecycle load the
membership the command names with the verdict date, evolve it by
membership's evolve and append it; a move the lifecycle does not make
from the status loaded is refused before evolve, in its trigger's
words. A membership's version is the status it was loaded in and each
value the append changes as loaded, so a credit of shares, which
membership's published write `crediting` adds the same way, never
loses another's ([membership's
handlers](../../apps/org/feats/membership/index.md#handlers)).

Returns' adoption of terms is built the same way, as account's is: it
loads the terms copied from the rule, if any, and the day the rule was
adopted, a rule copied already refused there; evolve makes the terms
adopted, its rules judge them, and the append copies the rule's values,
which evolve leaves out, refused where another write copied the rule
since the load or where it makes other terms than evolve's ([returns'
handlers](../../apps/org/feats/returns/index.md#handlers)). Its
distributions are drafted, approved and distributed the same way, as
payslip's run is: each loads the year's distribution, one approved or
distributed refused there in its trigger's words; evolve drafts it with
its shares, approves it or distributes it, its rules judge it, and the
append writes it only where its dates, surplus and shares are as loaded,
the basis of the terms governing its year set by SQL, which evolve
leaves out, and an approval's parts made by each basis's registered
division, which its payload keeps.

Core's field is built the same way, the first of core's feats: a define
loads no field, the load reserving its number and reading its kind's
field socket; evolve makes the field from none, what it leaves breaking
what `field.field` holds is refused in its guard's words, its rules
judge the rest, and the append inserts it. A fill loads the record's
circle from its feat's holder, evolves its fill from none and appends
it; the guards alone judge the types a socket accepts and whether a
value fits its field
([field's handlers](../../apps/org/core/feats/field/index.md#handlers)).
Core's blob is built so too: a store loads its number, its BLAKE3
and the verdict date, evolves the blob from none, refuses what breaks
`blob.blob` in words that say what would fix it, and appends it; an
attach loads the record's circle from its feat's holder and its
kind's socket, evolves the blob and its attachment from none, decides
by blob's rules and appends both, the guard alone judging that the
blob was uploaded by this write as the record's
([blob's handlers](../../apps/org/core/feats/blob/index.md#handlers)).
Core's person is built so too: a profile, an erasure, an enrolment and
a revocation each load the person or the devices the command names and
the verdict date, refuse in their guard's words what it would refuse,
evolve the command's event, decide by person's rules and append what
evolve left, an erasure appending nothing of its own, since the notary
carries it out; entering and enrolling, run inside another feat's
write, load, evolve from none and append the person or first device the
same way
([person's handlers](../../apps/org/core/feats/person/index.md#handlers)).
Meeting's are built the same way: a hold, a cancel, the minutes and an
agenda's add, move and remove load the meeting the command names with
its agenda and the verdict date, refuse in its triggers' and guards'
words what they would refuse, evolve the command's event, decide by
meeting's rules and append what evolve changed; a schedule loads only
how many meetings of its circle the day holds, and an add reserves its
item's number before evolve places it at the end of the agenda
([meeting's handlers](../../apps/org/feats/meeting/index.md#handlers)).
With them, every feat above core loads, decides, evolves and appends,
and of core's feats field, blob and person do, and circle, below (L4).

Of core's feats, circle is built the same way, every one of its
handlers: a circle's creation, amendment and icon load the circle the
command names, an arrangement the coop's layout under the root's lock,
a group shown, an item hidden and a feature enabled their circle's row
under the circle's lock, an install and a retire the coop's installs,
a view's save its circle, a role's making and amending the role, a
seat's adding reserves its id from the seats' one sequence, and its
removal, a person's or a role's, loads the seat running under the names
it gives; each evolves what it loaded by circle's evolve, is judged by
circle's rules and appended, a circle's and a role's version their
terms as loaded, an install's the feat's as loaded and a seat's its
running, so an amendment over a circle or a role another changed since,
an install another moved and the end of a seat another ended are
refused. What circle's rules over several records judge stays its
guards': a listing, a row or a view naming what is not there appends
nothing, for the guard to refuse it in its words. A creation's copy of
the default bundle is issued by SQL after its append, mandates evolve
leaves out. A role's cap is its guard's alone, which judges a tenure as
the append inserts it, so two written at once wait on each other
([circle's
handlers](../../apps/org/core/feats/circle/index.md#handlers)).

Expense's grafts are built the same way, the first of the grafts. Each
loads what the command names and the verdict date, a command on an
expense not there refused there in its guard's words; reads the command
as its own domain event, by the actor on the verdict date, and evolves
the graft's state by it; judges what evolve leaves by the graft's rules,
in the rule's words; and appends only the graft's own rows, changing a
feat only by calling its published write. Expense-file's attach and its
claim carrying a receipt load the expense and its receipts, store the
receipt by file's `storing`, evolve the link by `receipted` and append
it; expense-project's rebill loads the expense, its filing and the
project, evolves the filing by `rebilled` and appends it; and
expense-transaction's approval and reimbursement, once expense's own
handler has moved the expense, load the event's lines, the expense's
currency and its postings, record the entry by transaction's `record`,
evolve the link by `charged` or `paid` and append it. A receipt and a
filing are confluent, so their appends check no version, a filing the
last one winning; a posting's append is refused where another write
linked the expense's event since the load
([expense-file's](../../apps/org/grafts/expense-file/index.md#handlers),
[expense-project's](../../apps/org/grafts/expense-project/index.md#handlers)
and [expense-transaction's
handlers](../../apps/org/grafts/expense-transaction/index.md#handlers)).
Core's circle-policy follows them, the first of core's grafts: its
granting and revoking, inside the motion feat's adoption and end, load
the policy's terms as the register holds them and what it and the
policy it replaces granted; make what the terms grant through the
circles' writes, which give a mandate its id, the replaced policy
withdrawn first, each copy and the mandate or the right after, the
graft holding no table of its own; and evolve what they loaded by
`granted` or `revoked`, read with the ids those writes return
([circle-policy's
handlers](../../apps/org/core/grafts/circle-policy/index.md#handlers)).
Bill-transaction's approval and payment, invoice-transaction's issue,
payment and void, payslip-transaction's approval and payment and
returns-transaction's distribution post as expense-transaction's do:
once the feat's own handler has moved its record, each loads the
event's lines and the links its record's events posted, records the
entry by transaction's `record`, evolves the link by its own event and
appends it, refused where another write linked the event since the load
([bill-transaction's](../../apps/org/grafts/bill-transaction/index.md#handlers),
[invoice-transaction's](../../apps/org/grafts/invoice-transaction/index.md#handlers),
[payslip-transaction's](../../apps/org/grafts/payslip-transaction/index.md#handlers)
and [returns-transaction's
handlers](../../apps/org/grafts/returns-transaction/index.md#handlers)).
Account-membership-transaction's subscription, payment in, draw,
repayment and withdrawal each load the member's capital rows as evolve
holds them and the verdict date, open the capital account by account's
`holding` where it subscribes and record the entry by transaction's
`record`, evolve the rows by its own event and append what evolve made,
each amount loaded as whole minor units read through `whole`, never a
float; a subscription, a payment in, a repayment and a withdrawal are
refused where another write appended them since the load, and a draw
appends the row of the entry it has just recorded, which no other write
holds, so its append checks nothing; their rules
stay the guards', which read the amount the payload only commits to
from the row the write appended
([account-membership-transaction's
handlers](../../apps/org/grafts/account-membership-transaction/index.md#handlers)).
Account-transaction's carry opens its accounts by account's `opening`
and records its entry by `record`, evolves the carry by `carried` and
judges what evolve made by its rules, against the entry the journal
holds; it appends nothing, holding no table
([account-transaction's
handlers](../../apps/org/grafts/account-transaction/index.md#handlers)).
Account-membership-payslip-transaction's spread loads the member's plan
and withholdings as evolve holds them, evolves the plan by `spread` and
appends it, the last one winning; what a run's payment withholds its
`keeps` still records by SQL
([account-membership-payslip-transaction's
handlers](../../apps/org/grafts/account-membership-payslip-transaction/index.md#handlers)).
Account-membership-returns-transaction's employ loads the member's
credit of the distribution, records the entry by `record`, evolves the
credit by `employed` and appends it, refused where another write
credited the part since the load, and adds the shares to what the
member holds by membership's `crediting`
([account-membership-returns-transaction's
handlers](../../apps/org/grafts/account-membership-returns-transaction/index.md#handlers)).
The work grafts follow them. Project-task's filing and its task
made already in a project load the task, its filing and the verdict
date, evolve the filing by `filed` and append it, the task made first
by task's `creating`; project-timesheet's booking, once timesheet's
`logging` has logged the entry, loads the entry's booking, evolves it
by `booked` and appends it; payslip-timesheet's run, once payslip's
`generating` has prepared it, loads the minutes each payslip's member
worked, the run just prepared holding none yet, evolves them by
`timed` and appends them by payslip's `timing`, holding no table of its
own; and membership-task's assignment loads the task, its assignee and
the verdict date, evolves the assignee by `assigned`, judges it by
membership-task's rules and appends it, a task taken from its assignee
deleting its row. A filing and an assignment are confluent, the last
write winning, so neither append checks a version; a booking is made
once, as its entry is logged, its evolve refusing a second booking of
an entry as the booking's key does; and a run's minutes are appended in
payslip's generation, ordered on the power to prepare payroll, so they
settle in its order. A graft's trigger still judges what its append
writes, as a project archived or an assignee no longer active
([project-task's](../../apps/org/grafts/project-task/index.md#handlers),
[project-timesheet's](../../apps/org/grafts/project-timesheet/index.md#handlers),
[payslip-timesheet's](../../apps/org/grafts/payslip-timesheet/index.md#handlers)
and [membership-task's
handlers](../../apps/org/grafts/membership-task/index.md#handlers)).
So do the grafts linking contacts, invoices, projects and members.
Contact-invoice's link, contact-project's and invoice-project's each
load the record linked, its link and the verdict date, evolve the link
by `billed`, `commissioned` or `charged` and append it, confluent, the
trigger still refusing a contact that is no client or a record not
there. Membership-project's placing loads the project and its project
members, evolves them by `placed`, judges the project by its rules and
appends them whole, confluent too; its share loads the project,
claiming the id the share takes, evolves it by `shared` in the
project's currency and appends it, bounded on the budget, which the
trigger judges under the project's lock
([contact-invoice's](../../apps/org/grafts/contact-invoice/index.md#handlers),
[contact-project's](../../apps/org/grafts/contact-project/index.md#handlers),
[invoice-project's](../../apps/org/grafts/invoice-project/index.md#handlers)
and [membership-project's
handlers](../../apps/org/grafts/membership-project/index.md#handlers)).
Membership-motion follows them, the first of the governance grafts: a
change of core's circles a close carries out, once core's handler has
made it, loads the rows the motion's changes kept, evolves its payload
by `replaced` and appends the row evolve made, none where an earlier
change of the motion's kept it; its founding loads the rows it carries
and reads them as evolve reads a founding, refusing one that carries
none; and its application, proposal, put and close change the
membership and motion feats only by calling their published writes
([membership-motion's
handlers](../../apps/org/grafts/membership-motion/index.md#handlers)).
Document-membership's marking a version read and
employment-membership's opening a candidacy follow them: each loads
what its rules read, decides by them, evolves its row by its own event
and appends it ([document-membership's
handlers](../../apps/org/grafts/document-membership/index.md#handlers),
[employment-membership's](../../apps/org/grafts/employment-membership/index.md#handlers));
document-motion and motion-returns have no command of their own, and
their reactions change a feat only by calling its published write.
Meeting's grafts follow them: document-meeting's minute and
meeting-motion's table run the meeting feat's own write, which loads,
evolves and appends the meeting, then evolve and append the graft's
own row, the minutes the first minute keeps and the motion an add
tables, and meeting-membership's mark and record load the member's
mark, decide by its rules, evolve it and append it
([document-meeting's
handlers](../../apps/org/grafts/document-meeting/index.md#handlers),
[meeting-membership's](../../apps/org/grafts/meeting-membership/index.md#handlers),
[meeting-motion's](../../apps/org/grafts/meeting-motion/index.md#handlers)).

### Drivers

The drivers are every adapter to the outside, each behind a port:
storage, networks, agencies.

- **SQL**: all of a slice's SQL lives in its pg driver, its tables,
  views and row-level security, and the mapping between rows and state.
- **Rules**: the driver compiles each rule in `rules.ts` to SQL, a
  `CHECK` constraint or a guard, which the notary runs inside the
  write's transaction.
- **Append**: a notary transaction, in which the domain events are
  signed and logged and the next state written together, or not at
  all.
- **Databases**: each has its own folder, `pg/` on the server and
  `sqlite/` for an offline client later, each implementing the same
  port. The shell checks each view against the shape its api query
  declares.
- **Networks**: a network is reached through a port its feat declares,
  said as cella would do it itself, never as one provider's API: Peppol
  through `invoice`'s `AccessPoint`, which delivers an invoice in UBL as
  an access point of the coop's own does, its one driver today the
  suites' test access point and no build binding one
  ([delivery](../../apps/org/feats/invoice/index.md#delivery)).
- **Agencies**: an agency's service has a driver behind the port that
  needs it, as California's tax agency's rate service does behind
  `invoice`'s `Rates`, called from a write's load, before its
  transaction, its answer kept in the entry so a fold never calls it
  ([sales tax](../../apps/org/feats/invoice/index.md#sales-tax)), and
  as HMRC's Making Tax Digital API does behind `transaction`'s `Filing`,
  which files the UK's VAT return (`server/drivers/mtd/`, [the
  return](../../apps/org/feats/transaction/index.md#vat-return)).

```sql
-- expense/server/drivers/pg/schema.sql
CREATE TABLE expense.expense (
  id text PRIMARY KEY, member text NOT NULL, total bigint NOT NULL,
  status text NOT NULL DEFAULT 'draft', submitted date, receipt text,
  version int NOT NULL DEFAULT 0
);
ALTER TABLE expense.expense ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense.expense FORCE ROW LEVEL SECURITY;
-- Compiled from rules.ts, needsReceipt: nothing past draft without a receipt.
ALTER TABLE expense.expense ADD CONSTRAINT needs_receipt
  CHECK (status = 'draft' OR receipt IS NOT NULL);
CREATE POLICY own ON expense.expense FOR SELECT USING (member = cella.reader());
-- Its writes are the notary's: the write policy every table gets, which lets a
-- row change only inside a notary transaction, is core's and left out here.
```

```ts
// expense/server/drivers/pg/queries.ts
export const expenses = (tx: Tx): Expenses => ({
  // The state and the version it was decided against, the load unlocked.
  load: async (id) => (await tx.query<Expense & { version: number }>(
    `SELECT id, member, total, status, submitted, receipt, version
       FROM expense.expense WHERE id = $1`, [id])).rows[0],
  // Applies only if no write moved the record since its load; else the
  // command is refused as stale, and nothing is appended.
  append: async (events, next, version) => {
    const moved = await tx.query(
      `UPDATE expense.expense SET status = $2, submitted = $3, version = version + 1
         WHERE id = $1 AND version = $4`,
      [next.id, next.status, next.submitted, version])
    if (moved.rowCount === 0) {
      return { reason: 'It changed since you opened it.', fix: 'Reload and try again.' }
    }
    return tx.append(events)
  },
  read: async () => (await tx.query<MineRow>(`SELECT * FROM expense.mine`)).rows,
})
```

### The server's api

The api is what the server offers, as abstract calls: commands, each a
shape and the handler it runs, and queries, each a shape alone, which
the driver implements. Every call is plural ([plural
calls](#plural-calls)). Each shell builds its transport from them:
remote functions in web, endpoints in rest, a schema in graphql,
subcommands in cli, tools in mcp, reference in docs, views in
analytics. So a new transport touches one shell, and the api names no
engine. Its importers map a file's rows to the slice's own commands,
so an import goes through the notary, and core's import engine parses,
maps columns, previews, dedupes and undoes a batch.

```ts
// expense/server/api/commands/submit.ts
// A command is a shape and the handler it runs. The shell passes the ports.
export const submit = command('expense:submit', submitInput, handle)

// expense/server/api/queries/mine.ts
// A query is its shape alone: the driver implements it, here as a view.
export const mine = query('expense:mine', v.array(mineRow))
```

### Hooks

A hook gets its state from context, or makes it and shares it with
everything below. Whichever component asks first owns it and its
children share it, so a page that wants one shared state asks at the
top. The layer exports only its `use*` hooks as values, and its state
classes only as types: a state class may sit in a module of its own,
exported for its hook to make it, and every module outside the layer
names it only by `import type`. Its methods are arrow fields, so a
component hands one on as a callback, `onclick={claim.add}`, and it
keeps its `this`; its constructor and its accessors are the class's
own. `ui-check` refuses a slice's hooks module exporting anything else,
a value import of anything but a `use*` hook from one, and a method
declared otherwise, by file and line.

```ts
// expense/client/hooks/ClaimState.svelte.ts
import { createContext } from 'svelte'
import { submit } from '$remote/expense' // generated by the web shell

class ClaimState {
  refused = $state<Refused[]>([])
  submit = async (expenses: Expense[]) => {
    const { refused } = await submit(expenses.map((e) => ({ expense: e.id })))
    this.refused = refused
  }
}
export type { ClaimState }
const [get, set, has] = createContext<ClaimState>()
export const useClaim = () => (has() ? get() : set(new ClaimState()))
```

### Components

A component is one of the slice's blocks, built from the UI kit, which
holds fields and lists. It draws state and styles nothing.

```svelte
<!-- expense/client/components/Status.svelte -->
<script lang="ts">
  import { Button } from '@cella/core/ui'
  import { useClaim } from '../hooks/ClaimState.svelte.ts'

  let { data }: { data: Expense } = $props()
  const claim = useClaim()
</script>

{#if data.status === 'draft'}
  <Button tone="primary" refused={claim.refused[0]?.fix}
    onclick={() => claim.submit([data])}>Submit</Button>
{/if}
```

### Immediate intent

A member's write is theirs the moment they make it: the screen takes
it at once, and the notary confirms or refuses it after. Every write a
slice makes goes through the kit's write path, `@cella/org-ui`'s
`WriteState`, which holds each element's intent:

| | |
|---|---|
| At once | The element shows the intended value as the write leaves. |
| Past 100 ms | The element is `aria-busy`, quietly pending. |
| Past 400 ms | Its pending state moves, unless the reader prefers reduced motion. |
| Never | A disabled page or form, or a spinner, while a write waits. |
| Refused or failed | The element returns to its last confirmed value and says why, in the guard's words. |
| Written again | The element posts one write at a time: a newer write supersedes any still waiting, which is never sent, so no stale request holds a slot of the server's; an answer to one superseded in flight is ignored. |
| Retried | A command names the state it sets, never a delta from the one before, so sending it twice is the same as once; a send that got no answer is sent once more, over REST under the same idempotency key ([rest](#rest)). |
| Left | While a write is under way the page asks before the tab is left, and a move inside the shell asks nothing, since the write goes on; a form's write on a record, a create and a drop a closed tab left in flight are kept in the browser and posted again under their idempotency key as their page mounts, a record's and a drop's only where the record or the card still reads as it was made over. |

The kit shows the intended value at once where the element holds a
value the write sets: a drawer's property and a setting. A form whose
write's result its slice decides, a Submit or an Approve, shows it at
once where its page predicts the write ([optimistic updates](#web)):
the browser makes the event the write's command would log and applies
it to the record shown with the slice's own `evolve`, the one replay
equality holds equal to its folds, never a second copy. The record
shows that result as the write leaves, marked unconfirmed, drawn as
intended and pending, until the server's settled entry replaces it as
the page reads the record again, so a prediction is never read as what the log holds; a write refused or
failed returns the record to the one last read and says why, by a mark
beside the form's button; but where that read is the one the write was
predicted over, which another's write may have moved past, the record
keeps what the write intended and is read again at once, tried again
where a read fails, and is drawn as read once a read lands, so a refusal
never draws a read the log has left behind. A record posts one write at a time. The
guard stays in SQL and decides: the browser predicts what a write
would leave, never whether it may be made. A verdict is never
predicted: a write whose guard judges what the browser cannot see, a
limit, a budget or a tally, as expense's approve, refuse and reimburse
and motion's close, is marked `verdict` on its label in its slice's
`models/commands.ts`, and its form is marked `verdict` too, which the
kit never predicts: its button is pending, at the kit's pace, and its
record drawn as read until the notary answers, then the entry it
settled, never a predicted Approved or Carried the notary may refuse.
Its slice's `intends` returns null for it, and `ui-check` refuses a
form posting a command its slice's models mark `verdict` that is not
marked so, and a form marked `verdict` posting none. Before a record's
page draws a verdict, the server judges that verdict's own guards for
the record: each write the page offers whose op a slice's `verdicts`
names, read from its labels (`verdicts` in `@cella/org-commands`), and
whose power the reader holds, is made as a dry run the notary judges
(`dry` with `judged` in `@cella/org-db`'s `Deps`): its load as the
reader, its state in a transaction `cella.rehearse` opens as the
session's device, read as the reader too, the item opened by
`cella.item` and judged by `cella.judge`, so
every guard registered for the op runs on what the write would leave,
as the notary runs them, then rolled back before any `cella.submit`,
nothing signed or appended. The page draws the write available, or
unavailable with the guard's reason and fix, the words the notary
refuses it with, as it draws a missing power: an approve beyond the
approver's budget for the month, a close before its deadline. Its
judgment comes apart from the powers', the page's `foreseen` beside its
`refused`, and holds of the record as read: while a write on the record
is under way, or the record it left is not yet read again, the kit sets
it aside (`asRead` in `RecordState`), since no reading judged the record
the page then predicts. What it found never stands in for the notary's
answer: pressed, a verdict is pending until the notary answers, judging
it again on the state then. A slice's conformance test holds the check
equal to the notary over generated states, each verdict of the slice
made first as the judged dry run and then signed and submitted on a
record alike: expense's approve, refuse and reimburse over each status,
claimant, approver's limit and enabling, and motion's close over each
deadline, close, consulted circle and seat, applied by both or refused
by both in the same reason and fix. REST's read of an item, in the one
transaction its caller holds, judges no verdict. A
check that reaches `cella.judge` holds the head's lock for its few
milliseconds, as a write does, and one its handler refuses first takes
none; the reactions to a verdict, its effects, are not judged before
it, and a collection's menus judge a verdict's power alone. Expense's, bill's, membership's, invoice's, timesheet's, task's, motion's, payslip's, project's, account's, contact's, document's, returns', meeting's and core person's forms are built
so, each by its own evolve (L4); the log keeps a personal value only as
its commitment, so a person's rename shows the name its form sends
where evolve sets it. A graft's form shows its result by the evolve of
each slice its write changes, applied to the part of the record that
slice's page shows, never a second copy: the kit's extension
(`extend(collection, added)`) carries a graft's own `intends` beside
its owner's, over the graft's own data on the record, and a write is
predicted on one part, the first whose page predicts it. The finance
grafts' forms are built so: invoice-project's charge, expense-project's
filing, account-membership-transaction's repayment and
account-membership-payslip-transaction's spread by the graft's own
evolve; invoice-transaction's void and returns-transaction's
distribution, each the extended feat's own command, which the graft's
handler wraps with its posting, by that feat's page and evolve, the
entry the posting makes, numbered by the server, showing once it
settles. A spread's instalment, which the server works out and the log
keeps only as its commitment, shows once it settles too. The
governance grafts' forms are built so as well: document-membership's
reading and meeting-membership's marks, a member's own and those the
minutes' keeper records, the quorum counted again with them, by the
graft's own evolve; motion-returns' approval, returns' own command, by
returns' page and evolve, the parts it fixes, which the server works
out, showing once it settles. The work grafts' are built so too:
membership-project's project members, a project's lead and the rest,
picked in its People property's popover, by the graft's own evolve, the
property and the popover showing them at once. A block that posts a write by
its own script, not by a form, as the popover's picks are, posts it
through the record as a form does (the kit's `useIntend`), so a write
its page predicts shows at once there too. project-task's filing of a
task is a property, which the kit shows at once. A create predicts nothing: the record
it makes no page shows before it stands, as long as the server numbers
it ([commands](#commands)), so employment's, file's, import's and report's
forms, core field's Define, meeting's agenda item,
invoice-transaction's payment, expense-file's claim and receipt,
account-membership-transaction's payment in and draw, document-meeting's
minutes begun, a document the server makes, meeting-motion's tabling,
an agenda item, and a motion proposed on a circle's or a mandate's
page or by employment-membership-motion's or membership-motion's
forms, an admission, a membership's fate, an
application or a seat, and project-task's new task, project-timesheet's
time, membership-project's share and employment-project-timesheet's
week, each a create, show once they settle, as a New form does. A stance is a create too, a vote its receipt numbers, whose
tally the database counts (`motion.passes`), so it shows once it
settles. A write whose element holds
the value it sets, a drawer's property, a custom field's value among
them, or a setting, as a circle's features, terms, roles and rules
and the coop's particulars on membership-motion's settings pages are,
shows it at once through the kit and needs no `intends`. A form on a
record's page marks its create `creates`, which the kit sends behind
the record's predicted writes without asking the page, and `ui-check`
refuses any other form a slice draws there whose write no page
predicts: neither the page's own `intends`, nor that of the extension
drawing it, nor, where it posts the page owner's own command, the
owner page's, naming the slice, the form and the evolve to predict it
by, in every slice.

Under 100 ms a write looks instant, and a pending state that flashes
for a moment reads as a fault; past 400 ms a still element looks
stuck. The thresholds are the kit's, in its `models/intent.ts`, so
every slice keeps the same pace. The rule is inspired by
[immediate intent](https://romshark.github.io/ux-immediate-intent/);
in cella's terms, the log has the last word, so the screen may run
ahead of it but never hides what it decides.

### The client's api

The client's api is what the shell mounts and other slices reach:
views and plugs.

- **Views** follow core's specs, card, collection, page and dashboard,
  so the shell mounts and renders every feat's views the same way. Each
  spec is a constructor in `@cella/org-ui` (`models/view.ts`) that
  returns a typed handle: `collection('<name>', view)`, the rows a feat
  owns, its columns, its New form and its look; `page(collection,
  page)`, one of its items; `card(collection, fields)`, the fields a
  row shows as a board's or a gallery's card; and `dashboard(collection,
  views)`, the views over its rows offered as tabs before the viewer's
  own. A page, a card and a dashboard name their collection by its
  handle, never by a string. A slice's `client/api/views` exports its
  handles as `views`, and the registry mounts them by spec
  (`mounted`), into the same `App` the shell renders, refusing a
  page, a card or a dashboard of a collection the slice does not
  declare, a collection declared twice and a second page, card or
  dashboard of one. No spec holds a collection of another's that a
  slice extends: a slice extends one by its handle, `extend(collection,
  added)`, imported from its owner's `./bindings`, never by its name,
  and exports its extensions as a list beside its views, `extensions`,
  which the registry mounts with them, refusing a second extension of
  one collection, as timesheet's extension of core's people; and so are
  its settings pages, `settings`, as core person's Account. Every
  feat's views are declared so; a feat that owns no collection, as
  membership and employment, exports no handle and its extensions
  beside. A graft owns no collection and exports only what it extends,
  `mounted(<name>, [], extensions)`, an `App` holding no collections;
  only `mounted` builds an `App`'s collections and what it extends,
  and `cella check feats` refuses a client app that builds either by
  hand. A feat whose collections others extend or list declares their
  handles in its bindings layer, `client/api/collections.ts`, inside
  the app layer, so its `./bindings` exports them and its views, and
  its parts, as `meeting/circles`, import them; a column names the
  collection its value's record is of by its handle's name, `record:
  projects.name`, never a string.
- **Plugs** are what the feat offers, typed in core's types and its
  own, never naming a peer. A feat may plug straight into core's
  sockets; a plugin or a graft ties it to another feat's. A plug for a
  socket it never names is an offer, `offer(component, label)` in
  `@cella/org-ui` (`models/plugins.ts`), which its `./bindings` exports
  and a plugin or a graft ties to the host's socket, `plug(socket,
  offer)`, as timesheet offers `hoursFor` and `timesheet-employment`
  ties it to employment's `panels`. A core feat's offer is every
  feat's to draw where its records need it, as core is every feat's to
  reach: blob offers its attachments block, `attachments`, and field its
  form defining a field, `define`, each drawn by the feat's own component
  as its `offer`.
- **Private**: another slice imports a view only as a typed handle for
  the shell to render, a component only as a plug, and a socket as
  itself; components and hooks stay private. `cella check feats`
  refuses an import of any other export of a feat's bindings, naming
  the plug or handle to import instead ([III.
  Layering](#iii-layering)).

```ts
// expense/client/api/views/index.ts, in outline
const expenses = collection<Expense>('expenses', { title: 'Expenses', columns, create: Capture })
const expensePage = page<Expense>(expenses, { eyebrow: 'Expense', actions: Status, tabs })
const expenseCard = card(expenses, ['member', 'total', 'day'])
export const views: ViewHandle[] = [expenses, expensePage, expenseCard]

// expense/client/api/plugs/index.ts
// A Claims tab on core's person page, listing that person's claims.
export const plugs = [plug(personTabs, ClaimsTab, { label: 'Claims' })]
```

### The shell, in layers

The shell serves the api as calls, builds each call's ports from the
slice's drivers on a notary transaction, and fits plugs into sockets.
It is core's code, and no slice's layer.

```ts
// core/shells/web/index.ts, in outline
for (const [name, call] of Object.entries(api)) serve(`/call/${name}`, call)
const answer = await notary.transaction(tx => call(input, ports(tx, today())))
for (const p of plugs) sockets.get(p.socket)?.push(p.component)
```

## Plugins

Feats name no peers. Each declares **sockets**, what it accepts, and
**plugs**, what it offers. A plugin goes from an **owner** feat to a
**host**: it binds the owner's plugs into the host's sockets, writes
only through the owner's api, and holds no memory. Once it must
remember, it becomes a [graft](#grafts). Every tie is a folder,
`plugins/<owner>-<host>/`, so `ls plugins/ grafts/` is the integration
map. The checks that hold a plugin are under
[Grafting](#ii-grafting), each labelled; every plugin below is
*proposed* but `timesheet-employment`, the first built, and `plugins/`
and the registry that runs a plugin are built: the checks refuse what would give one memory
([graft or plugin](#graft-or-plugin)), and the shell's registry wires
its effects and plugs as the shell loads ([how a plugin
acts](#how-a-plugin-acts)).

`task-event`, from task to event, imports only its two generated
barrels. The client barrel holds the event's `agendaActions` socket
and task's `quickCreate` plug; the server barrel, the event's `agreed`
domain event and task's `create` command. The event's commands and
handlers are out of its reach, and the shell's registry wires the tie
as the shell loads.

| | plugin | graft |
|---|---|---|
| Holds | adapters, snippets, and effects that call its owner's api | its own schema, commands, rules and state, and all a plugin holds |
| Cannot hold | SQL, commands, handlers or state | another slice's rows, or a way into its handlers |
| Named | owner-host, the owner first, since it has a direction | by its feats, in alphabetical order |
| Built | only when all its feats are installed | only when all its feats are installed |
| In the network | a thin, muted dashed arrow, owner to host | a line, or a shape for three or more |
| Grows | into a graft once it must remember, in its own commit | — |

### First plugins

| Plugin | Owner → host | Moment | Socket | Plug |
|---|---|---|---|---|
| `task-event` | task → event | an action item during an event; it calls task's create, the task keeping the event as a core Ref | event `agendaActions` | task `quickCreate` |
| `motion-event` | motion → event | put it to a vote, beside the `event-motion` graft, which holds decisions and quorum | event `agendaActions` | motion `propose` |
| `timesheet-task` | timesheet → task | log time from a task, the entry keeping the task as a Ref | task `recordActions` | timesheet `logTime` |
| `expense-file` | expense → file | claim a receipt as an expense, held by the `expense-file` graft | file `fileActions` | expense `claimFrom` |
| `bill-file` | bill → file | record a supplier's PDF as a bill | file `fileActions` | bill `recordFrom` |
| `timesheet-employment` | timesheet → employment | a worker's months on their employment's Work tab, built: it took the `employment-timesheet` graft's view | employment `panels`, `{ person, data }` | timesheet `hoursFor` |
| `task-doc` | task → doc | `/task` in a doc | doc `slashCommands` | task `quickCreate` |

`expense-file`'s tie is held by the graft of that name, which keeps
data: a graft does all a plugin does. `motion-event` is a plugin beside
the `event-motion` graft. `timesheet-employment` sits beside the
`employment-timesheet` graft: the graft's view moved into timesheet,
which serves a person's months itself, drawn by the `hoursFor` plug,
and the graft keeps only its guard, that a worker logs time within
their employment, a rule a plugin cannot hold.

A feat that stores a generic core Ref, like "about", "against" or
"from", makes a plugin possible without a link table: core's reference
index keeps every Ref and its backlinks, and gives every record a
"Linked from" panel.

### Posting

The books are posted to by grafts, never by plugins:
`bill-transaction`, `expense-transaction`, `invoice-transaction` and
`payslip-transaction` each call transaction's `record` in the writer's
transaction, so only transaction writes journal lines, and
`capital-transaction` and `surplus-transaction` post the same way
beside the members' subscriptions and the year's distribution they
hold. A posting is a graft because the notary holds what it posts,
which a plugin, holding no SQL, rules or state, cannot.

| | |
|---|---|
| Its guards | An approval or a payment is refused without its posting, dated on the event's day, with lines exactly the event's, so a writer posts no free entry. |
| Its binding | Each op the graft guards binds the entry's end, which `flows.json` derives from what those guards read, so a posting asks its writer's power over the books as over the record. |
| Its link | The graft's link table ties each entry to what it posted, read where both ends read, an end its reader cannot read shown as Restricted, and published as the graft's analytical contract. |
| Requirement edge | A plugin along a requirement edge runs in its host's transaction ([when a plugin acts](#when-a-plugin-acts)), and a posting stays a graft all the same: as a plugin, the check that an entry is its event's lines would leave the notary. |

### How a plugin acts

The registry `cella registry` writes from the coop's `app.toml` lists
the plugins beside the slices, each side's in the registry beside its
slices' (`plugins`): a plugin's tie, the `tie` its `./app` exports, and
its effects, the `plugin` its `./api` exports, written only where the
coop installs both its feats. The shell's registry wires them as the
shell loads: `wire` in `@cella/org-db` for the server
sides, `plugging` in `@cella/org-ui` for the client sides. A host
declares the domain events others may hook, the ops of its own writes,
in its slice's `public`; only those can be hooked.

| | |
|---|---|
| Server | A plugin is its effects, each `on(event, run)`: one of its host's public domain events, the op of one of its host's public writes, by its handle in the plugin's server barrel, `events`, never by the op as a string, and what to do once an entry of it has settled. The shell hears every entry a write settles, the decision's and each effect's in its transaction, however deep an effect it is, and once that transaction has committed runs each effect hooked to one of them, given the entry, its op and its request, and `call`: the decision's is the one its writer signed, but an in-transaction effect's own is never separately signed. A plugin along a requirement edge runs its effects in that transaction instead, as each entry settles ([when a plugin acts](#when-a-plugin-acts)). |
| Client | A plugin is its plugs, each `plug(socket, offer)`: a socket its host declares in its `./models` with `socket(feat, name)` from `@cella/org-ui/models`, and the plug the owner offers to fill it, `offer(component, label)` in the owner's `./bindings`, whose component stays the owner's. The root puts every plug in Svelte context, keyed by its socket, an import and never a string, each knowing its owner, and the host's component reads a socket's plugs with `usePlugins(socket)`, each drawn with the props the socket names. |
| Data | The owner serves it and the socket passes it. The owner extends the collection the host's page draws with its own read and actions, its slice and its app each declaring the extension, as any feat extends a collection, so only the owner reads its schema; a socket on a record's page passes `{ person, data }`, the record and the owner's own part of it, which the page hands each of its blocks as `parts`, read as `parts(plug.owner)`. The plugin holds only the plug: `timesheet-employment`'s `hoursFor` draws the months timesheet serves on core's people in employment's `panels`. |
| Never | A plugin reacts to the host's domain events, not its data. It never calls the host's commands, so every write it makes lands in the owner's slice. |

### When a plugin acts

| | |
|---|---|
| Transaction | An effect's `call` runs one of the owner's published writes, named by the owner's published api and never given as a function: every action of its own op that its collections, the collections it extends or its settings pages serve, the writes its pages make, with no separate list. Each is a write of its own, in a later transaction than the write that triggered it, signed by the acting person's device through the same run as any write, so its guards judge it as any decision and it needs no `cella.follows`. The host's write has committed before any effect runs, so an effect refused or failing never touches it. |
| Along a requirement edge | A plugin whose owner its host's `feat.toml` requires, or which requires its host, is listed by the registry `cella registry` writes, `along`, and its effects run in the transaction of the write they hook, as the shell's reactions do (`carry` in `@cella/org-db`): each call is an effect of that entry, unsigned, its authority the entry it cites, which the notary appends by `cella.follow` under a `cella.follows` row `cella migrate` registers for the plugin, letting each of the owner's public ops follow each of the host's, and judges by the call's guards as any write's. A carried call runs only an owner's published write whose op is public, the ops those rows name; one of a write its owner publishes but does not declare public fails unrun, saying to declare it public or run the plugin after the write commits. The write stands only with each call settled: one refused, or failed, as a call of a write its owner does not publish or does not declare public, refuses the write, or forgoes it where it is itself an effect, as an effect a `cella.follows` row requires does. That it stands only with them is the shell's to hold, since whether a write calls one at all, as an event of no amount posts nothing, is the effect's. An effect that throws fails the write whole. |
| Caused by | The write's request names the entry it follows as `$cause`, which the device signs, and its payload names it too, at its top level; the notary refuses a payload whose `$cause` is not the signed request's. The log keeps only the request's digest, but the payload's `$cause` stays in the entry's form under its hash, so a page can say "created from the 25 Nov assembly". Only the registry sets it: a request carrying a `$cause` itself is refused before it is signed, and a payload that does before it is logged, as is an effect's that names one. |
| As whom | The acting person, with their powers. A plugin gains no authority of its own. An effect's calls take turns, however it makes them, since the person's device signs one write at a time. |
| Refused or failed | What the effects did is the host's outcome's `after`, which the outcome a page shows lists beneath it, each with its reason; an effect that throws is a failed outcome under its hook's event. Neither is retried. |
| Replay | Effects never run again. The effect's write is its own log entry, and folds like any other. |
| Loops | What an effect's own write settles is hooked in turn, its effects' among them where the write was then refused, three causes deep at most: a call past that fails, saying so, and writes nothing. A cycle among plugins' subscriptions is refused as the shell loads: an effect calls only its owner's published writes, so each effect leads to those hooking the ops of its owner's writes, and a path of them back to where it began is refused, naming each plugin, the event it hooks and the write it calls. The depth of three causes stays for what no plugin declares, the effects a write settles in its own transaction. |

Effects are eventually consistent, but along a requirement edge. A pair
that needs both writes in one transaction is a graft, unless a
requirement joins it and its tie holds no memory, when a plugin along
that edge holds it.

### Rules

| | |
|---|---|
| Peer-agnostic | A feat's sockets and plugs name only core's types and its own: `feat-check` refuses a socket declared under another feat's name, and a file of a feat's models declaring a socket, or of its `./bindings`, that imports another feat's, a graft's or a plugin's package, naming the file and what would fix it. |
| Embeds | Not plugins: core's editor has one generic embed socket, typed on a core Ref, so file, every feat's card, and later sheet and deck plug straight in ([embeds](#embeds)). |
| Joints only | Only plugins and grafts name two feats: `feat-check` refuses a feat's TypeScript naming another feat by its op or by its schema in a query, by the file, the line and the feat, saying to move it into the plugin or graft joining them ([I. Sealing](#i-sealing)). |
| Direction | A plugin goes from an owner to a host. Both directions between two feats may exist, as two plugins, each owned and kept by its side. |
| Barrels only | Of its owner and host it imports only its two generated barrels, `@cella/plugin/<owner>-<host>/client` (the owner's plugs, its `./bindings`, and the host's sockets, each `socket(…)` its `./models` exports) and `/server` (the owner's api, its slice as `owner`, and the host's public domain events, its ops in `public.json`, as `events`, each a handle, `domainEvent(op)` in `@cella/org-db`, by its noun and verb, as `events.itemAgree`), and depends on no feat and no graft. `cella registry` writes them per build, from the coop's `app.toml`, into core's `registry/` as the package `@cella/plugin`, for each plugin whose two feats it installs; `cella check registry` refuses a barrel it no longer makes, and `feat-check` any other import in `plugins/`. Only plugins depend on the barrels, and only the barrels re-export another package of the tree. |
| Owner's writes | It writes only through the owner's published writes, as the acting person. |
| Host's sockets | It binds only into the host's sockets, and hooks only the host's public domain events. |
| Public | Only domain events and commands declared public can be hooked, guarded on or imported, and only they are fingerprinted ([Evolution](#v-evolution)). A host declares the ops of its public writes in its slice's `public`; `cella check public` refuses an op another slice guards on, runs or reacts to that its feat leaves out, and a public request that lost or changed a member. What the shells expose is a separate flag, served. |
| No memory | `sql-check` refuses SQL in `plugins/`, `feat-check` commands, handlers or state there, and `writes` any write its TypeScript makes. |
| Promotion | A plugin that must remember becomes a graft, in its own commit: Lakos's escalation, made checkable as far as the no-memory checks refuse the plugin that remembers; the commit is review's. |

### In code

The shapes the registry takes, as its tests write them, with a
meeting and a task; `plugins/timesheet-employment` is the one built,
a client side alone. `cella registry` reads each plug from the
syntax of every source of the plugin's package, a script of any kind
or a component's script, never running it: every call of core's `plug`,
however the plugin binds it (its own name, an alias, `ui.plug` off
the kit's namespace, a name a `const` gives either or destructures off
the namespace), with a type argument or without, and every plug
written by hand, an object with a `socket`. Any other use of `plug`
or of the kit's namespace, one it cannot follow (passed as a value,
exported, read by a computed key), is refused, saying where. It reads the plug's socket as the plugin imports it from its
client barrel, by name or off the barrel's namespace, a socket taken
from anywhere else refused, and matches it against the sockets the host's models export
(`socketsOf`), each named once in a plugin; a plug into a socket its
host lacks fails the build before it is written
([IV. Composition](#iv-composition)).

```ts
// the host's models: a socket on its page, with the props each plug is drawn with
import { socket } from '@cella/org-ui/models'

export const agendaActions = socket<{ item: string }>('meeting', 'agendaActions')
```

```ts
// the host's slice declares the ops others may hook
const slice: Slice = { name: 'meeting', public: ['meeting:item:agree'], collections: { … } }
```

```ts
// plugins/task-meeting/ts: task's component in the meeting's socket, and on
// an agreed item, task's published create, as the acting person
import { plug, type Tie } from '@cella/org-ui/models'
import { on, type Plugin } from '@cella/org-db'
import { agendaActions, quickCreate } from '@cella/plugin/task-meeting/client'
import { events, owner } from '@cella/plugin/task-meeting/server'

export const tie: Tie = { name: 'task-meeting', plugs: [plug(agendaActions, quickCreate)] }

export const plugin: Plugin = {
  name: 'task-meeting',
  effects: [on(events.itemAgree, async (e, call) => {
    await call(owner.collections.tasks.actions.create, { title: 'Send the minutes' })
  })],
}
```

### Attachments

Core's `blob` feat stores bytes once, and gives every record an
attachments socket, as core gives every record fields
([blob](../../apps/org/core/feats/blob/index.md)). A blob holds an
upload's name, type, size and bytes, of a retention class and about a
subject, in a table split by class so erasure finds it; previews,
quotas and scanning are later. A file is the Drive's, office's feat: a
record pointing at a blob, with a folder and sharing to come. File
plugs "Save to Drive" and "Attach from Drive" into the attachments
socket.

An attachment ties a blob to any record by its Ref. A feat whose
records take attachments declares an attachments socket in its models,
`attachments(kind, power, class)`: the kind its records are named by,
which of its own powers covers attaching to them, and the retention
class its attachments ride on; its SQL plugs the same socket by
`blob.lets_attach`, with a function of its own finding a record's
owning circle and the person it concerns. Blob's own command,
`blob:attachment:attach`, attaches, and is allowed to whoever holds
that power in the host record's circle, the circle the record's Ref
resolves to: its label declares the check `host`, and circle-person's
guard on every socket's command judges the power the host names over
that circle, as `empowered` judges a command's own, a power held as a
right reaching only a record of the actor's own
([sockets](../../apps/org/core/notary/index.md#sockets)). The host
writes no attach command, guard or fold of its own. Employment's socket
names `hire-worker`, so whoever hires keeps a worker's employment
records, of class payroll; membership's names `file-record`, every
person's right over their own record, so a member files their own
records, of class profile. Motion's names `propose`, so whoever may put a
motion in its circle attaches to it, of class profile about its
proposer; and its proposal attaches the file an option carries in its
own write, by blob's published `attaching`, the option naming the
attachment. Detaching is not built. Attachments are
read behind the record's own read, as a Ref is: a function that runs as
its owner serves them only after the record's collection has read the
record as the viewer, so one rule decides both, with no read power of
their own.

- *enforced* (`feat-check`): **No graft only links a record to a
  file.** A graft joining `file` whose every op attaches and whose SQL
  makes no function but its guards and folds is refused: a record's
  files are its attachments.
- *enforced* (`feat-check`): **An attachments socket names one of its
  own feat's powers**, and its SQL plugs the same socket: a socket
  naming another feat's power, or none, or one its SQL does not plug,
  and a plug its models declare as no socket, are refused
  (`tools/attachments.mjs`).

### Custom fields

A field socket is a socket too: a record accepts extra fields of core's
types, text, number, money, date and Ref. Core's `field` feat is the
field store and the field engine
([field](../../apps/org/core/feats/field/index.md)). A feat whose
records want custom fields declares a field socket in its models,
`fields(kind, types, power)`, the kind its records are named by, the
types they accept, and which of its own powers covers setting a value on
them; task's is the first, naming `edit-task`. Defining a field is a
core admin power: whoever holds `arrange-features` over a circle defines
a field on a kind of its records, core's command `field:field:define`.
Field's own command, `field:value:fill`, sets and clears a value, and is
allowed to whoever holds the socket's power in the host record's circle,
the circle the record's Ref resolves to; the host writes no fill
command, guard or fold of its own. Fields
and their values are read behind the record's own read, as attachments
are: a function that runs as its owner serves them, and judges the
record's own read itself, whatever its caller names: it finds the
record's circle now by its feat's holder and serves its fields only
where the reader reads that feat's records there, by the test their own
row-level policy takes, so one rule decides both.

Core's field engine draws every field the same way: on a record's page,
each a property under the record's own, drawn and edited by its type;
and in a collection. Every collection whose kind a field socket plugs
takes the fields defined on that kind in the circles it reads, each a
field of the collection by its type, text, number, money and date,
under the field's id: the View panel's Fields offers it, a table draws
it as a column once a view shows it, and a saved view keeps it by that
id. The shell asks field for the fields of the collection's kind and
for the values of the rows a page's read returned, and field serves
each only where the reader reads its record, so a record the reader
cannot read lends no field and no value, whoever asks. A custom field
filters, groups and orders as any field of its type: + Filter offers a
date and one holding a handful of values, but a sum, Group by a text
field of few values and a date by its month, and Order by any of them, a
sum by its amount. Each is kept, ordered and paged in SQL with the rows,
its condition in the address as any field's, and a row with no value
falls under None: the collection's read merges each value over a row its
own select returned as the viewer, so a row the viewer cannot read is in
no group and no count.
Analytics read them through field's analytical contract, `field.values`:
each field's value on a record, with the field's id, name and type, the
record's Ref, kind and id, the feat keeping it and its circle now, which
the analytics shell joins to that feat's own views by the record's id. A
report reads a value only where its reader reads the record it is on,
judged by the read of the record's own feat, never by the circle alone
([analytical contracts](#analytical-contracts)), and never by the circle
kept with the value at its fill: a record that moves circle takes its
values with it ([permission propagation](#permission-propagation)).
Every part of the engine is built but field plugs.

| | |
|---|---|
| User-defined | Made by people, kept in core's field store. |
| Field plug | Values a slice keeps in its own schema, keyed by the record's Ref; *accepted*, none yet. |

- *enforced* (`feat-check`): **A field socket names only core's field
  types**, as a list of words: a socket naming another type, or its
  types other than as words, is refused, and **names one of its own
  feat's powers**, one its SQL registers, as an attachments socket does.

## Grafts

A graft is a slice that joins specific feats and owns the data of
their relationship. It exists only while all of them are installed.
The checks that hold it are under [Grafting](#ii-grafting), each
labelled; where grafts sit in today's tree is [where a graft
sits](#where-a-graft-sits).

| | feat | graft | plugin |
|---|---|---|---|
| Is | a domain | a heavy joint | a light joint |
| Holds | its records | its relationship's schema, commands, rules and state | no memory |
| Direction | — | none: it joins its feats as equals | from an owner to a host |
| Named | by its record | by its feats, in alphabetical order | owner-host |
| Exists | once installed | only while all its feats are installed | only while all its feats are installed |

### Graft or plugin

Ask what you would delete it with: if removing the relationship
removes data, it is a graft.

| | |
|---|---|
| Data | A link, a total or a status that belongs to the pair: a graft. |
| Atomic writes | Two feats that must change together in one write: a graft, but where a requirement joins them and the tie holds no memory: a plugin along that edge runs in its host's transaction, and its refusal refuses the host's write ([when a plugin acts](#when-a-plugin-acts)). |
| Shows or reacts | Binding a plug into a socket, or calling the owner's api on a domain event: a plugin. |
| Promotion | A plugin that must remember becomes a graft, in its own commit: Lakos's escalation, made checkable as far as the no-memory checks refuse the plugin that remembers; the commit is review's. |

A plugin sits in `plugins/<owner>-<host>/` beside `grafts/`, at the
lowest node holding both its feats, as a graft does: with every feat
flat in its app's `feats/`, that is the app's `plugins/`. Its name is
its two feats, owner first, so both directions between two feats may
exist as two plugins, each kept by its owner's side; where a plugin
would share a graft's name, the graft holds the tie. Its packages, `ts/`
and `rs/`, depend only on its app's core, and on no feat and no graft;
of its owner and host it imports only its two generated barrels, which
core's `registry/` holds ([rules](#rules)), and only a shell depends on
it. It owns no schema, so it is no slice. No feat declares it: it
binds into what the host offers, and the host never names it, so `cella
check pruned`, which type-checks each feat on core alone, leaves every
plugin out with the grafts.

It holds no memory, and the checks refuse what would give it one:
`sql-check` refuses SQL anywhere in `plugins/`; `feat-check` refuses a
command declared there, by a `models/commands.ts` or an import of the
labels (its commands), a `handlers/` layer (its handlers), and a
`drivers/` layer, a `models/status.ts` or module-level mutable state
(its state); and `writes` refuses any write its TypeScript makes, as it
does the shell's.

### Anatomy

A graft has the layers of any slice ([where code
lives](#where-code-lives)), and imports only what it joins.

| | |
|---|---|
| Its feats | Their public models, commands, domain events, sockets and plugs. |
| Smaller grafts | Those joining a proper subset of its feats, never one of equal or higher order. |
| Core | Its libs, its feats and its grafts. |
| Its schema | Holds the junction. No foreign key crosses a feat: both sides are kept by id. |

`expense-file` claims an expense from a receipt in one write, a command
of its own, so it is a graft, and a graft does all a plugin does. Its
client's api fills expense's Receipts socket and shows an expense's
card through a typed handle the shell renders. On the server it
imports expense's model and calls its public api, never its handlers
or its driver. A graft's own decide step is run by the feat's handler,
calling it through a socket ([open](#open), decided by default).

```ts
// grafts/expense-file/client/api/plugs/receipts.ts
// Receipts.svelte shows the files; its hook renders an expense's card through the shell.
export const plugs = [plug(receipts, Receipts)]
```

### Permission propagation

A graft's permissions come from the records it links, by **permission
propagation**. A link grants nothing of its own: who may read it and
who may make it follow from the records at its ends, each judged by its
own feat's row-level policies and powers, in its own circle.

In its canonical terms, the rule is information flow's. A record's
label is who may read it; a link's label is the join of its records'
labels, so its readers are the intersection of theirs, and a row
reached two ways reads where either way does: readers intersect along
a path and unite across paths (Denning, the lattice model of secure
information flow, 1976; Myers and Liskov, the decentralized label model, 1997; the
security semiring of Green, Karvounarakis and Tannen, provenance
semirings, 2007, and of Foster, Green and Tannen, annotated XML, 2008).
A command's power is its integrity dual (Biba, 1977): reading a link
needs read access on every end, and making one needs power over every
circle it binds.

Readability is per record, power per circle. A record reads, by
default, where its circle's mandates let it, and a policy widens or
narrows that record by record: open books opens a circle's accounts to
its members
([open books](../../apps/org/core/feats/circle/index.md#open-books)),
a graft's reach, `cella.reach`, opens the rows it names to whoever it
names, and a personal record reads to its own person alone
([reading](#reading)). Power is never a record's: a command's is held
over a circle, by a mandate on a role seated in it ([commands](#commands)).

| | |
|---|---|
| A query | Needs read access on every end it shows. A link reads where every end reads; it shows to whoever reads one of its ends, an end they cannot read as Restricted, by its role alone, as a Ref resolves ([references](#references)). A graft's query reads its link through core's `circle.linked`, the link's rows any end of which its reader reads, and each end through its feat's published query, as its reader; a count over a link counts what its list shows ([reading](../../apps/org/core/feats/circle/index.md#reading)). |
| A command | Needs power over every circle it changes or binds: the circle of each record it writes and of each record its link binds, each by the power its feat names. A command on a record that exists is judged over the circle that record sits in, read from the record itself by the owning resolver its slice registers for the op (`circle_person.register_owning`), which `cella check flows` holds every op with a power registers but those `tools/owned.mjs` lists, never over a circle its payload names: a payload naming another circle, however it was signed, is judged over the record's own circle all the same and refused where the actor holds no power there, naming that circle. Only a command making a record is judged over the circle its payload names, where the record will sit, and one whose record is a circle, or is keyed by the circle it names, as a member's month of time is, over that circle; an op its feat registers the root's by design (`circle.rootward`) is judged over the root, whatever circle its payload names. A graft registers each end its command binds with the power that end's feat names, and the kind of record there (`circle_person.register_binding`); core's guard on every command judges the actor's power over each circle in turn and refuses at the first they lack, naming it and what would fix it ([who may act](../../apps/org/core/grafts/circle-person/index.md#who-may-act)). It loads what it decides on as its reader, outside the write's transaction, and a record its reader cannot read is refused as a missing one is, in the same words, so a refusal never tells that a record exists ([handlers](#handlers)). An end is bound too under a mandate scoped `held`, on a role whose tenure is held for that very record: the project member role's mandate lets a member held for project A file onto A, and onto no other project of A's circle ([seats](../../apps/org/core/feats/circle/index.md#seats)). |
| A move | A link binding a record that moves to another circle stands. Nothing is copied or moved with it: each read of it is judged again as its reader, against the circle the record holds now. |
| Its reads | A graft's SQL, in its migrations and in what its server TypeScript sends, its drivers and its api alike, reads a feat it joins only through that feat's published queries, the views the feat declares among its calls in its server api and the functions it publishes as queries, each reading as its reader ([queries in SQL](#queries-in-sql)), never its tables. A function of the feat's a graft calls is a read of its tables where it reads one, itself or through the feat's functions it calls, past its published queries, unless the feat publishes it: one that writes the feat's tables itself is its published write, which a graft calls as [writes stay home](#writes-stay-home) says, while one that reads them and calls a write of the feat's still reads them, and one that reads none of them is no read; a name with several overloads is a read where any of them reads and writes none, since which one a call resolves to is Postgres's; and SQL a function runs by `EXECUTE` is read as the literal it is, while SQL it builds at run time, which no check reads, is a read of the feat's tables. A relation its TypeScript names by a template's span reads as the string its file binds that span's value to by `const`, in the nearest scope naming it, a choice of strings as each of them and an object literal's property as its string, and a function it calls so is read the same way; a relation or a function it builds at run time from anything else, which no check reads, is refused, but in a schema no feat it joins owns. So a graft's query reads each end as its reader does. |
| Its guards | A guard that must judge the whole, past what any reader reads, reads the feat's guard query: an unfiltered view the feat publishes beside its published queries, which its migration grants to `cella_guards` alone. |

What a command binds is derived, never declared: a link binds an end
where a guard on its op reads it. An op's ends are the feats whose
relations its guards read, each guard's body followed through the
functions it calls by a qualified name, every overload of each, and
through the views it reads, but the op's own slice and the circles and
the people, which every guard reads to judge authority and no graft
joins, and, of an op a motion carries out, the motion feat. An op
`motion.register_cite` lists is one a motion carries out, and its
guards read that motion, by `motion.carried`, `motion.mandated` and
`motion.operated` and by the guards of the graft citing it, as its
authority, as the grafts' unpowered ops below read theirs: the motion is
what lets the op, and no record it binds, so those reads are passed
over in its ends, and each other end its guards read it registers as
any op does. A feat's op is no exception: admitting a member, seating
a role or installing a feat by the assembly's motion binds no end of
that motion's circle. A feat's op a motion carries out that holds no
power of its own reads that motion as its whole authority, as the
grafts' unpowered ops do, and is listed apart with them, with why:
subscribing a member's capital on the motion admitting them,
withdrawing it and freezing their account on the motion excluding them,
and approving and distributing a year's returns and employing their
parts on the motion approving the distribution. An op the close
carries out, of a kind in `motion.carries` that `cella.follows` lets
follow `motion:motion:close`, settles only as an effect of the cited
motion's own close: `motion.carried` reads `cella.cause()` and refuses
a write whose cause is not that close, and carries each of the
motion's actions once, refusing one more of an op than the motion holds
actions it carries out, naming the entry that carried the last, so the
motion's authority is spent where it is decided and never replayed
([guards](../../apps/org/feats/motion/index.md#guards)). An op no motion carries out that reads a motion,
as putting one does, binds it. A bare name reaches only the catalog: a
slice makes a function only in its own schema and sets no search path but the catalog's, as
`sql-check` holds. A guard on an op is one registered on it as a
literal row, or one motion's register functions attach to it: a guard
registered by `motion.register_ask_guard` is on `motion:motion:propose`
and every op `motion.register_put` lists, and one registered by
`motion.register_cite_guard` on every op `motion.register_cite` lists,
whichever came first. Core's guard on every command reads each end a
graft registers its op binds through the function it registers
(`circle_person.register_binding`), so that function is a guard on the
op too, and what it reads the op binds. `cella flows` writes the ends
to `apps/org/flows.json`: each op a guard binds an end of, each end it
binds and the guards that read it.
The ends a command binds, which the command row judges power over, are
`flows.json`'s, so a guard that comes to read another end binds it.
`cella check flows` (`tools/flows.mjs --check`), run by `cella check`,
refuses a `flows.json` that differs from what the guards read, naming
the op and the end it gained or lost, or the guards that read it now.
It refuses too an op whose registered ends differ from those it binds.
Each registration counts for its own end alone: the feat its payload
member names, where it names one its graft joins, or else the one such
feat its function reads. An end registered by a function that reads no
record of a feat its graft joins, by one that reads no record of the
feat its member names, or by one whose member names no feat while it
reads two, is one the op registers and does not bind, so a function
registered for the expense that reads the project too registers the
expense and not the project. An op a graft guards, a feat's as the
graft's own, registers a power for or registers an end of, whose guards
read any feat a graft guarding it joins that it registers no end of,
binds an end it does not register: expense-file's guard on expense's
capture reads the receipt's file, so a capture carrying a receipt
registers the file by `upload-file`, as an attach does. The feats' ops
a graft guards that register no end yet are listed in
`tools/guarded.mjs`, a list that only shrinks: the check refuses one
listed that registers an end, that a graft registers a power for, or
that no graft guards, and one that is a graft's own op, so no graft
command goes unregistered silently. The grafts' ops that hold no power
of their own, and the feats' ops a motion carries out that hold none,
are listed apart there, `unpowered`, each with why: core's
guard on the power attaches only to an op with a power
(`circle_person.empowered`), so an end one registered would never be
judged, and its authority is the motion it carries out, the vote a
motion's procedure gives, or the log's first entry, each judged by its
own guards, the motion they read being that authority and no record it
binds. They are the support mandate's grant and end, which a motion
carries out, the founding, and account's and returns' ops a motion carries out. The
check refuses one listed apart that is a feat's op no motion carries
out, that holds a power, that registers an end, or that no graft
guards. Its record's own feat is no exception: the op
registers it as an end too, by the power the op asks over its record,
read from the record and not only from its payload, so the check
need not tell which feat is the record's own, and a graft cannot leave
the end that matters unregistered by registering the other in its place,
as an expense-project op registering the expense and not the project
would. Only the membership and employment feats may go unregistered,
where its graft declares the op names a member
(`circle_person.register_unbound`): a member and a worker are a
person's standing in the coop, and a person is no end, so a timesheet
entry read against its member's roster row and its worker's employment
binds neither. Each graft whose guards on the op read one declares it,
and one graft's declaration never stands for another's, so a graft
naming no member cannot leave a membership or an employment another
reads unjudged. Each refusal names the op and the end.

A query is *enforced* where a graft's query reads its link through
`circle.linked` (`cella test slice project-task`): project-task's
`tasks` and `count` show a project's reader a task they cannot read as
a Restricted row and count it, and the work grafts' reads, contact-invoice,
contact-project, expense-file, expense-project, invoice-project,
membership-project, membership-task and project-timesheet, show a
reader of either end the other as Restricted, each held by its slice
test (`cella test slice <graft>`), and so do the governance grafts'
reads, document-meeting, document-membership, meeting-membership and
meeting-motion, each held by its slice test too; membership-motion's
link has one end, its motion, so its table already reads to whoever
reads that end. The posting grafts' reads, bill-transaction,
expense-transaction, invoice-transaction, payslip-transaction and
returns-transaction, show a reader of the record an entry posts who
cannot read the books that entry as Restricted, with no id, day,
account or amount, and from the entry's side each extends a journal
entry's page with what it posts, so a reader of the books who cannot
read the bill, the claim, the invoice, the payslip or the return an
entry posts reads it there as Restricted, with no id, title, party or
amount, each held by its slice test, a reader of each end alone and
of both. `circle.linked` reads a link to a
reader of any end, and only a link (`cella test slice project-task`;
`cella test e2e denial`, which reads every link through it as a reader
in no circle and finds no row). Every link table has a generated denial
case, which no graft opts into or out of (`cella test e2e denial`): on
a row of it, a reader of exactly one end reads no row of the table, sees
the link through `circle.linked` and its other end, which shows them
no row, only as Restricted, and a reader of every end reads it whole
([tests](#tests)). Whom the shell offers as a record's
reader, whom a mention of it may name, is whom row-level security lets
read it, held by conformance's `unread` over generated seats
([conformance](#conformance)). No tool yet refuses a graft's query
over a link that reads its table; each graft's slice test holds its
own. A move is *enforced*: no command moves a record a link names to
another circle, each record's circle set as it is made, and a link
table keeps no copy of an end's circle, which `sql-check` (`links`)
refuses, so a read judges the circle its end holds now (`cella test
slice project-task`: a task moved to another circle, written as a fold
would write it, stays filed under its project, Restricted to a reader
of its old circle alone and whole to a reader of its new one, and
`circle.linked` reads its filing to the new circle's reader and no
longer to the old's). Each link table's generated denial case moves the
records it names as a fold would write them, and the link stands, the
table and `circle.linked` read again against the circle each record
holds now (`cella test e2e denial`). A command that comes to move such
a record moves only the record, and its links stand.
A command's binding is *enforced*, by `cella check flows`. A command is
*enforced* for every op that registers the ends it binds
(`circle_person.empowered` at run time; `cella test slice` of each
graft that registers one): project-task's filing, and task's creation
where it names a project, whose actor holds `edit-task` over its task's
circle and not `manage-project` over its project's, are refused, naming
the project's circle; so is contact-project's link whose actor holds
`manage-project` over its project's circle and not `edit-contact` over
its contact's, naming the contact's circle; and so are expense-project's
rebill and invoice-project's link whose actor holds `charge-project`
neither over the project's circle nor by a mandate scoped `held` on a
tenure held for that project, naming the project's circle, so a
project member files onto their own project and no other of its circle,
and finance, holding it over the coop, onto any; so is contact-invoice's
link whose actor holds `issue-invoice` over its invoice's circle and not
`edit-contact` over its contact's, naming the contact's circle.
expense-file's attach, and
expense's capture carrying a receipt, bind the receipt they store by
`upload-file`, every person's right, over the file's circle, and
account-transaction's carry binds each account it
opens in the chart by `carry-books`, the power the chart reads by, over
the account's circle: a payload member naming a list binds each record
it names, in its order, and an empty list binds none. The ends it
judges are those each graft registers
(`circle_person.register_binding`), and `cella check flows` holds them
`flows.json`'s: an op that registers an end it does not bind, or binds
one it does not register, its record's own among them, a feat's op a
graft guards as a graft's own, is refused, naming the op and the end,
but the feats' ops `tools/guarded.mjs` lists, a list that only
shrinks, and the grafts' ops it lists apart as holding no power of their
own, each with why. A member is
no end, as a person is: a graft's op naming a member of the coop judges
no power over the member's circle, only the power its own record's feat
names, over the record's own circle. Placing members on a project and sharing
its budget, membership-project's `membership-project:project:place` and
`membership-project:project:share`, and assigning a task,
membership-task's `membership-task:task:assign`, bind no record past
their own but a member, so each registers no end, and its graft
declares so, each payload member naming a member
(`circle_person.register_unbound`). So do marking a text read,
document-membership's `document-membership:version:read`, marking and
recording attendance, meeting-membership's
`meeting-membership:attendance:mark` and
`meeting-membership:attendance:record`, and opening a candidacy,
employment-membership's `employment-membership:candidacy:open`: each
writes a record of its own, the reading, the mark or the candidacy, in
the circle of the version, the meeting or the contract it is of, judged
there by the op's own power, `mark-read`, `mark-attendance`,
`keep-minutes` or `apply-membership`, and its other end is the member
or the worker it is for. `sql-check` (`bindings`) refuses every graft's
op with a power that registers no end and is not declared to bind only
a member, with no exception. That a declared member names a member of
the coop no tool sees. A command's load as its reader is built in core's write
path and every slice's handlers, feats', core feats' and grafts' alike.
A graft's reads and its guards' are *enforced*: `sql-check`
(`joined`) refuses every relation a graft's SQL names of a feat it
joins, in a view, a policy or a function's body, that is neither a
query the feat declares in its server api (`view: '<feat>.<view>'`) nor
its guard query, naming the queries the feat declares, its contract's
views among them, and its guard query where it has one, with no
exception. A guard query is
a view in the feat's own schema commented `'guard query: <what it
reads>'`; it reads as its owner, past every row-level policy, one
made `WITH (security_invoker = true)` refused, so a graft reads it only
in the body of a function it registers as a guard;
a guard query `cella_guards` is granted no SELECT on, by its name or by a
schema's all made after it, or one revoked since, is refused, and so is
a grant of it to any other role. Transaction's and account's are the
first: `transaction.journal_entries`, `transaction.journal_lines` and
`account.whole_chart`, which the posting grafts' guards read to judge an
entry's lines, the cash accounts and the legal reserve. Elsewhere a
guard reading a published query runs as `cella_guards`, which every
feat's row-level policies let read the whole, as motion's grafts' guards
read motion's queries, so a guard query is needed only where a published
query keeps fewer rows than its tables' policies. A graft whose write
must wait on a feat's row, as an attendance mark waits on its meeting's
hold, locks it through a function the feat publishes, reading as its
reader and returning the row as its published query shows it, since
Postgres locks a row through a view only for a role that may update the
view, which no graft is granted. A graft's analytical contract reads as
its owner, and Postgres reads a reader's query nested in a view as
whoever reads the outer view, there `cella_analytics`, so a contract's
view reads a feat it joins through the feat's own contract, whose views
are among the queries the feat declares and `cella_analytics` reads,
and never its tables, which `joined` refuses there as anywhere: as
account-transaction's `movements` sums `transaction.postings` by
`account.held` ([analytical contracts](#analytical-contracts)). A
graft's contributions read the feat's contributions, each person's part
of what it lets out, which only the port reads, as project-timesheet's
read `timesheet.entries_contributions`. A page shows a graft's total of
members' figures through the port as its reader, as a project's page
shows `expense_project.spent` and `project_timesheet.burn`, never through
a view that reads as its owner, and so does a total of no one's figures,
as `invoice_project.invoiced`, which every reader reads whole. What a
reader reads by right, not as a total, as a worker's share of the
surplus before an approval, a graft releases through a `SECURITY
DEFINER` function declared shared that filters ([reading](#reading)),
reading the feat's published query as its owner, as payslip-returns'
`work_shares` reads `returns.drafted`. No graft reads a table of a feat
it joins, and no list excepts one ([layers and state](#layers-and-state)).
A core graft names the tables of the core feats it joins to
put them under the circles' row-level policies ([core
grafts](#core-grafts)), and the rule is a graft's of feats.

#### Link tables

A graft's table is one of three kinds, and its migration says which. A
**link table**, whose rows link records of the feats it joins and are
no records of their own, as `contact_project.commission` links a
project to the contact it is for, names no circle and declares its
ends instead, commented `'link: <column> = <schema>.<table>.<key>,
…'`: each end a column of its row, and the table and key of the record
it names in a feat the graft joins. It takes core's policy ends:
`circle.scoped` makes the policy `ends` as the comment is made, an AND
of one `EXISTS` per end, each reading the end's table as its reader,
under that end's own row-level policies, so a row reads where every end
reads, and an end left null reads where the others do. A write's
transaction reads the whole, and so does the guards role. A **record of
its own**, whose rows are records the graft keeps, as a ballot or a
capital line, names its owning circle as a feat's does, under core's
policy `circle` or a policy of its own, and is commented `'record:
why'`. A **registry** names none and is commented `'registry: why'`
([ownership](#ownership)).

*Enforced*: `sql-check` (`links`) refuses a graft's table that is none
of the three, a link table that names a circle or keeps a copy of one, a
column of any name keyed into `circle.circle`, made with the table or
added after, one that carries a reading policy of its own, an end that names no column of its row or no
table of a feat the graft joins, and a link declared in a feat's or a
core's SQL; and `circle.scoped` refuses, as the comment is made, a link
declared on a table that names a circle or keeps a copy of one. No link table keeps its
circle, and none is excepted: every graft's table is a link reading
where its ends read, a record of its own or a registry.

### Order

Grafts compose upward: pairs, triples and the quad, each using only
what sits below it among its own feats.

| | |
|---|---|
| Pairs, triples, the quad | How many feats a graft joins, its order. Prefer pairs, and use more only when a concept needs them all. |
| Migrations | In tree order: core, then feats, then grafts from pairs up ([migrations](#migrations)). |
| One joint per pair | Where a plugin and a graft would share a name, the graft holds the tie, as `expense-file` does. |

### Grafts in the system

Grafts carry the analytics joins, and the joins that must hold data or
change atomically.

| | |
|---|---|
| Bridges | A graft's junction is the bridge a dashboard crosses to reach another feat's dimension, named by its role, like "charged to" ([analytical contracts](#analytical-contracts)). |
| Posting | `bill-transaction`, `expense-transaction`, `invoice-transaction` and `payslip-transaction` post to the books as grafts, their guards, binding and link the notary's to hold ([posting](#posting)); `capital-transaction` is a graft too, holding members' subscriptions, draws and repayment schedules, and so is `surplus-transaction`, holding the year's distribution and the legal reserve. |
| Held ties | `expense-file` holds its "claim as expense" tie, with its one-write claim from a receipt. `event-motion` keeps decisions at an event and its quorum, while `motion-event`, a plugin, puts an item to a vote. |

### A worked example

`expense-project` files an expense under a project, to bill it on to
the project's client. The last filing wins. Its junction, `rebill`,
holds an expense and its project, both by id; its view, `spent`, says
what each project spent.

```sql
-- grafts/expense-project/server/drivers/pg/schema.sql
CREATE TABLE expense_project.rebill (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  expense text PRIMARY KEY, -- by id, with no foreign key into expense
  project text NOT NULL     -- nor into project
);
```

```ts
// grafts/expense-project/shared/models/rebill.ts
// File an expense under a project. The last filing wins.
export const rebill = command('rebill',
  v.object({ expense: v.string(), project: v.string() }))

// grafts/expense-project/client/api/plugs/index.ts
// The project an expense is filed under, on the expense's page.
export const plugs = [plug(panels, Project)]
```

## Shells

A shell is core's. It builds one interface from the contracts slices
declare: commands and queries in the server's api, views and plugs in
the client's api, and models with their sockets. So a new transport
touches one shell. Each coop's shells are compiled from its `app.toml`:
building is installing ([Composition](#iv-composition)). There are
seven, web, rest, graphql, cli, mcp, docs and analytics, and one
pipeline, [operations](#operations), changes which slices they compose.
Today the web shell, the cli shell, the MCP shell and the analytics
shell run, each a package in its place, `core/shells/<shell>/` ([the
analytics shell](#the-analytics-shell)); what follows is the target, *proposed* but where a clause is labelled under
the axioms.

### Web

The app members use in the browser: a SvelteKit app whose routes and
server calls are generated. It turns each slice's views into routes,
matches its plugs to sockets in a registry, turns its commands and
queries into remote functions, and runs its models in the browser for
optimistic updates.

| | |
|---|---|
| No hand-written routes | Views mount on core's four specs: card, collection, page and dashboard. `ui-check` refuses a route's own `load`. |
| Typed plugs | Each plug meets its socket at build, matched by type. `cella registry` refuses a plugin's plug whose socket its host's models do not export, a socket one plugin plugs twice, and two feats offering one embed kind, before the type check runs ([IV. Composition](#iv-composition)). |
| Optimistic updates | Decide and evolve from `shared/models` run in the browser, so the screen moves at once. The notary confirms or refuses. |
| No SQL | The shell writes none. |

```ts
// expense/client/hooks/ClaimState.svelte.ts
// Decide runs here first, so the screen moves at once.
const outcome = decide(input, this.state)
if (Array.isArray(outcome)) {
  this.state = outcome.reduce(evolve, this.state)
}
// The remote function the shell generated; the notary has the last word.
const answer = await submit(input)
```

```
core/shells/web/        built per coop
├── index.ts            serves the calls, wires the ports, fits the plugs
├── routes/             generated: one per view, mounted by spec
├── remote.ts           generated: a remote function per call
└── registry.ts         generated: each plug matched to its socket
expense/client/api/     the views and plugs it mounts
```

#### Embeds

Core's block editor ([the body](../../apps/org/core/libs/body/index.md#embeds))
has **one embed socket, typed on a core Ref**: an `embed` block holds a
Ref, its kind the collection's name and its id the record's, `motions`
and `m-2026-011`, and nothing else, so nothing needs a plugin. A feat
offers its records to the socket by one plug, its collection page's
`embed`: the word its records are offered by and, where it draws more
than core's card, a block drawing one record from its collection's own
read of one item. The file feat plugs a preview, its kind, type and size
and opening its bytes; the motion feat its card, the meeting feat core's
card; a feat offers its card by declaring a plug with no block. A
sheet's live table and a deck's slide plug in the same way once those
feats exist.

The web shell resolves each embed's Ref as the reader, through the
collection's read, as Linked from does ([references](#references)): a
record the reader reads draws by its plug, one they do not as
Restricted, never by its title, and a kind no plug offers, its feat
retired or pruned, as unavailable, by its Ref alone
([Evolution](#v-evolution)). The slash menu offers each plug once, and
its picker the records the collection's index names. Only a body whose
owner stores its embeds as Refs offers them, the document's draft
today; a record's Notes offer none until its feat stores them, so the
index misses no stored embed.

The document stores its draft's embeds as its Refs in the role
`embeds`, "embeds it", every edit and generation restating them whole
in its turn on the document, so core's reference index knows where each
record is embedded and its Linked from says so; no backlink table of
its own.

- *enforced* (`ui-check`, `ui.test.mjs`): **No graft joins the editor
  to what it embeds.** A plug is a feat's own, on its own collection's
  page; a graft's page offers none, and `ui-check` refuses an `embed`
  in a graft's or a root's extension of a page. A graft joining a
  document to another feat is for data the two share beyond display,
  as a motion adopting a version.

```ts
// motion's app, its collection's page: its card offered to every body that embeds
page: { eyebrow: 'Motion', embed: { label: 'Motion', block: Card }, … }
```

### Rest

HTTP for other software: one path per call, described by OpenAPI. Each
query is a `GET` path and each command a `POST`, both described in
`openapi.json` from their shapes. The web shell serves both under
`/api/` as the session's person: every query a slice serves at `GET
/api/<slice>/<query>`, its argument the query string, validated by the
query's schema, and every command at `POST /api/<feat>/<verb>`
([remote functions](#remote-functions)).

| | |
|---|---|
| Refusals | Calls are plural: 200 when anything applied, 422 when nothing did, each refusal with its rule's reason and fix. |
| Retries | Every command takes an idempotency key, so a retry never writes twice. |
| No versions | Public contracts only expand ([Evolution](#v-evolution)), so there is no `/v2`. A fingerprint replaces it. |
| Sessions | No token is issued: a client with no page opens a session as a browser does, its device signing the server's challenge (`/session`), and what it may do is its holder's powers and mandates on the verdict date, read by the notary; every write is signed by the holder's key. |

```
POST /expense/submit
Idempotency-Key: 7f3c2a
[{ "expense": "e1" }, { "expense": "e2" }]

422
{
  "applied": [],
  "refused": [
    { "item": 0, "reason": "the call is atomic and item 1 was refused", "fix": "Fix item 1, or call without it." },
    { "item": 1, "reason": "no receipt attached", "fix": "Attach a receipt first." }
  ]
}
```

Submit is atomic, so e2's refusal leaves e1 unapplied too, and the
answer is 422, each item refused by its place: e2 with its own reason
and fix, e1 with the call's; a call declared `atomic: false` would
apply e1 and answer 200 with the same shape ([plural
calls](#plural-calls)).

A command's post carries its idempotency key as the `Idempotency-Key`
header, a text the client picks. A post repeating a key its person
posted, while the shell keeps it, starts no run: it is answered what
the first is answered now, the signature its run waits on or its
outcome, so the log holds one entry however often a client retries.
The same key with another body, or at another path, is refused 422
naming the key, and a post with none runs each time. The key is its
person's and never enters the log; the web shell keeps it beside the
relay's runs, for a day
([over HTTP](../../apps/org/core/shells/web/index.md#over-http)).

A command's post with `?dry` is a dry run: its handler loads, decides
and writes its state, rolled back before the notary's submit, so
nothing is signed or logged, and it is answered at once with the
outcome the real call would have, 200 or 422, each refused item by its
place with its reason and fix, beside `dry`, which names each guard of
the notary's it did not run, `unjudged` ([user
commands](#user-commands)). It takes no proof and no idempotency key,
since it writes nothing.

The web shell describes every call it serves at `GET
/api/openapi.json`, an OpenAPI 3.1 document it generates from the slice
registry as it starts, so no path is written by hand: each collection
and its item, each query a slice serves and each command. A query's
parameters and a command's body are the JSON Schema its Standard Schema
declares beside its `validate` (`jsonSchema`, the Standard JSON
Schema's), so no shape is written twice. A command's body is its
fields by name and the record it is on, or, where it is plural, its
`items` and `atomic`, or a run's proof, with the form that runs it
named among those that do; its answers are what to sign, 202, its
outcome, 200, and 422 where nothing applied, each refusal by its place
with its reason and fix. A body or an argument the description takes
is one the shell takes, and one it refuses the shell refuses, a 400
naming what is wrong; a character is a code point to both, as JSON
Schema counts it, so an emoji is one. A command's body names its own
fields: each action declares its form's fields as data beside its
reader (`FormFields` in `@cella/org-db`), each by its name and its kind,
a text, a list of texts, a file, or one of core's field types, number,
money, date and ref, whether it is required, for a choice the values
it takes, and for money the currency it is typed in, `base` or the
field that carries it ([money](#money)), and the description writes
them into the command's body schema, each a text or a list of texts
with its kind as `x-cella-kind` and money's currency as
`x-cella-currency`, so they are written once. A file, which a page's form
uploads, is named in the body's description and left out of it, since
a body posted as JSON carries none. A name `<family>.*` declares a
family, every field named `<family>.<name>`, where the names are known
only as the form is read, as a motion's arguments, `arg.<name>`, are
its kind's: the description writes it as a pattern of names, its
declared name as `x-cella-field`, and the cli takes a flag for each of
its names. The form the reader is handed reads
no field its action does not declare, and the shell refuses a body
naming one, a 400 naming it. Forms whose actions declare alike are
described by one body, and each that declares otherwise by its own;
every action of every slice declares its fields, which `tools/forms.mjs`
holds ([enforcement](enforcement.md)). A value its form cannot read, as a status no task takes, is
refused, a 400 naming it, before anything is signed; what the command
refuses of what it read is its 422. Each command names the power it needs, `x-cella-power`, as
its op registers it in `cella.power`, read once at the description's
first read, so a client shows a command only to a person who holds it
([user commands](#user-commands)). The document's version is its
fingerprint, a hash of what it describes, so a call's shape or its
power changing changes it, and every answer of a call under `/api/`
names it in its `cella-description` header, so a client that keeps the
description reads it again only when it changed.

```
core/shells/web/        serves it under /api/
├── src/routes/api/     /api/<slice>/<call>, from the slice registry
├── src/lib/server/openapi.ts   openapi.json, from the Standard Schema shapes
└── src/lib/server/session.ts   a session opened by a device's signed challenge
expense/server/api/     the calls it serves
```

### GraphQL

One typed graph, for clients that choose their own fields. Models
become types, queries fields and commands mutations. Feats connect only
where a graft links them.

| | |
|---|---|
| Edges are grafts | A field crosses feats only where a graft declares the link. Without the graft, the field does not exist. |
| As the reader | Resolvers run in the reader's role, so row-level security holds. They batch, to avoid N+1. |
| Subscriptions | An open question: from domain events, later. |

```graphql
# a query across one graft
expense(id: "e1") {
  total
  chargedTo { name }  # only when expense and project are both installed
}
```

```
core/shells/graphql/            built per coop
├── schema.graphql              generated: types from models, fields from queries
└── resolvers.ts                generated: batched, read as the reader
expense-project/server/api/     the link that adds chargedTo
```

### CLI

One `cella` for everyone: the slices' calls beside admin commands. Each
command and query is a subcommand, each field of its shape a flag. What
you see depends only on your powers in this coop and on your build.

| | |
|---|---|
| Dry runs | `--dry-run` runs decide without the append, so nothing is written: decide is pure. Rest offers the same ([user commands](#user-commands)). |
| One tool | User, admin and developer commands in one `cella`. Your powers in this coop, as a member, an admin or under a support mandate, decide what you see. Developer commands, like check, test and db reset, exist only in a developer build. |
| Signed | Each command is signed with the person's key. |
| Plural | Repeat a flag to act on several items. It prints what applied and what was refused. |

```
$ cella expense submit --expense e1 --expense e2 --dry-run
applied: e1
refused: e2: no receipt attached
  fix: Attach a receipt first.
dry run: nothing was signed or logged; unjudged: expense.submits
```

```
core/shells/cli/        one binary for every coop
├── src/scope.rs        the scopes this terminal knows, and the description each served
├── src/device.rs       the person's key in the OS keystore, enrolled and revoked
└── src/call.rs         cella <slice> <call>: signed in, posted, signed, printed
core/libs/guards/       builds the message a device signs, as the notary checks it
expense/server/api/     the calls it runs
```

#### User commands

*Accepted* and built: how a slice's calls become user commands, `cella
<slice> <call>`, signed by a person's device key. Each fork below laid
out its ways with what each costs and
recommended one, and the operator took every recommendation on 18 Dec
2026 ("yes, sounds elegant"); each is said as it is built.

**Where the commands come from.** The fork was two ways. *At build*:
`cella registry` writes each installed call, its kind, its schema and
its command's label into the crate, and the binary builds its
subcommands from them. A command is then only as current as the
binary, and a binary is one coop's: a member of two coops whose builds
differ needs two, and the open question of per-coop builds for a native
client ([open](#open)) lands on every member's terminal. *At run
time*, which is built: the binary reads the scope's own description,
`GET /api/openapi.json`, signed in ([rest](#rest)), keeps it in the
user's cache directory, `cella/<address>.openapi.json` under
`XDG_CACHE_HOME`, else `~/.cache`, by its fingerprint, `info.version`,
and finds each call in it, reading it again only when a call answers
with another fingerprint, which every answer of a call names in its
`cella-description` header, or names a call the kept one lacks. One
binary serves every coop, showing what that coop installed, and the
shape is the one the e2e already holds the shell to (`openapi`), so no
second generator is written. For a host's build it changes nothing:
`cella-org` keeps the admin commands alone, and the user commands'
code, a client of the scope's server, is in every build and shows
nothing until a person's key is on the machine. One cost came with
either way: two slices' names are commands already, `analytics` and `import`:
a word after `cella` that is no built-in command names a slice, and
one that is, followed by a word that is none of that command's
subcommands, names its slice's call, so a slice whose name is a
built-in command's hangs its calls under it, beside the built-in
subcommands; a test of the command tree (`tests/help.rs`) holds that
no installed call takes a built-in subcommand's name. `import` has no
subcommands but a kind and a file, so a developer build, where it is
the fixture importer, hides the import slice's two calls, `record` and
`save`, which a host's build, without it, reaches as any other.

**How it reaches a scope.** A terminal knows one scope or several, each
by its person's address and its server's URL, `cella scope add
ana@lanterne.coop https://lanterne.coop`, kept in the user's config
directory, `cella/scopes.json` under `XDG_CONFIG_HOME`, else
`~/.config`; the first added is the default, `cella scope use` makes
another so, `cella scope list` lists them with each one's enrolled key,
and `--scope` names another for one run. Adding one asks its server
which scope it serves, `GET /session`, and refuses an address of
another scope, or a URL that is not HTTPS but on the machine's own
loopback. A person in two coops holds an address, and a key, in each,
since a device key is enrolled in one scope's keyring. Every call goes
over HTTPS to the scope's server, as a client with no page does ([keys
and addresses](trust.md#keys-and-addresses)): a run opens a session by
signing the server's challenge ([a session's
opening](signatures.md#a-sessions-opening)) and keeps its cookie in
memory alone, so no bearer secret is left on disk, at the cost of one
more round trip a run. The scope's address the session's opening names
is the one the run checks every message it signs against.

**How a person's key comes to the terminal.** `cella device enrol
--label <label>` makes a fresh Ed25519 key held as the operator picked
for an agent's on 16 Dec 2026: its seed in the operating system's
keystore under the service `cella` and the person's address, never a
file, the server never holding it. It is enrolled by the person's
current key, as trust rules, by the pairing a new browser's sign-in
offers ([person](../../apps/org/core/feats/person/index.md#devices)):
the terminal prints the link to the person's Account settings holding
the new key's public half and its label,
`/settings/account?enrol=<key>&label=<label>`, and the key's pairing
code; the person opens the link in a browser where they are signed in,
types the code the terminal shows, which that page derives from the key
again and never takes from the link, and Enrol signs
`person:device:enrol` with that browser's device. The terminal waits,
signing the server's challenge every two seconds, until a session
opens, which it does once the keyring holds its key, for ten minutes
unless `--wait` says otherwise. A key made and not yet enrolled stays
in the keystore, so `cella device enrol` run again prints the same link.
It is revoked by `person:device:revoke`, signed by another of the
person's devices, since a device never revokes itself
([person](../../apps/org/core/feats/person/index.md#commands)): `cella
device revoke` prints the link to Account settings, where the person
revokes it, waits until its key opens no session, and only then takes
the key from the keystore and the scope's line; a key no session opens
by already, revoked from elsewhere or never enrolled, it takes at once.
When the terminal is lost, any other of the person's devices revokes
it. Revocation is ordered and the keyring read under the log's head
lock, so the next write that key signs is refused, and every session it
opened ends. The fork was where the key lives. *An Ed25519 seed in the
OS keystore*, the Secret Service, the macOS Keychain or Windows'
credential store: the notary verifies it as it verifies a browser's,
and the cella process signs with it; a process of the person's own
session can read it out on Linux, as a browser's IndexedDB key is the
browser's to guard. *A key bound to hardware*, a TPM, the Secure
Enclave or a FIDO2 key, which no process can read out: most hold P-256
and not Ed25519, so the notary verifies a second algorithm, a signed type
of its own in [signatures](signatures.md#a-devices-algorithm), with every
device's line naming its algorithm. **Built: the OS keystore**, as the agent's key ([agents](#agents))
shares this seam: `cella mcp` and the user commands hold a key the same
way. The notary verifies P-256, and a key held in hardware follows
where the operator asks for it.

**How a call is signed and sent.** `cella expense submit --expense e1`
posts to `POST /api/expense/submit` with an `Idempotency-Key` the run
draws once, so a retry after a dropped answer writes once. The answer
is what to sign, 202, the request made plain and the op, scope, actor
and device; the terminal refuses to sign an op other than the one its
address names, `expense:…:submit`, since one address names one
permission, or for another actor, device or scope than its own, builds
the message with `cella_guards::sign`, the builder the notary checks it
with, draws its own salt and nonce, signs with its key and posts the
proof back to the same address. A plugin's effect after the write, a
write of another op the same run asks for, it does not sign either: it
says the call was signed and decided and leaves the effect to a page.
`-v` prints each request it signed. The outcome prints as the plural call answers it ([plural
calls](#plural-calls)). The record flag is the slice's own name, its
value the record's id: once, the call's record, `id`; repeated,
`--expense e1 --expense e2`, one item each, the other flags shared by
all; and `--items <file>` reads items that differ from a JSON file, a
list of `{ "id", "fields" }` as rest takes them, the shared flags
filling what an item leaves out. A command's other flags are its
declared fields, read from its body in the description ([rest](#rest)):
`cella <slice> <call> --help` lists each with its kind, whether a call
must give it and a choice's values, a list of texts its flag repeated
once for each, and a flag the command does not declare is a usage
error, exit 2, naming those it takes, before anything is signed; the
MCP shell's `calls` names them as the description does. No command's
flags are free, since every slice's forms declare their fields; only a
scope whose server was built before they did describes none, and the
cli then takes `--<field> <value>`, each a text and a repeated one a
list, as its help says, the server's 400 naming a field its form cannot
read before anything is signed. A few flags are the terminal's and
never a field: `--scope <address>`, `--dry-run`, `--items`, `--form
<collection>.<write>`, which names the form that runs it where several
do, `--atomic true|false`, where its label leaves that to its caller,
and `--all`. A query is a call too, `cella membership powers`, a `GET`
whose flags are its argument, printed as the JSON it answers.

**How a dry run decides without the append.** A dry run signs nothing:
a signature is a write the server could append later, its nonce unspent
while no receipt holds it, so a dry run that signed would hand a taken
server a command to replay. Of two ways, *signed, then rolled back*, as
`cella import --dry-run` makes each action and rolls it back, judges by
every guard, but its proof outlives the run; *unsigned* is built. The
shell takes a command's post with `?dry`, a name coined here, and runs
its handler as the real call would: its load as its reader, before any
transaction, then its decide and its state, in a transaction
`cella.rehearse` opens as the session's device, which reads as its
reader, since only a signed write reads the whole
([reading](#reading)), then rolls it back before `cella.submit`, which
settles no rehearsal, so nothing is signed or appended and the notary
judges nothing (`dry` in `@cella/org-db`'s `Deps`). It
answers what would apply and what would be refused, each refused item
by its place with its reason and fix, 200 or 422 as the real call
would, and names each guard the notary registers for the op,
`unjudged`. The handler's decide judges the rules most of them compile
from ([rules, enforced twice](#rules-enforced-twice)), and a slice's
trigger refusing a row as the state is written refuses the dry run as
it would the real call, since a trigger judges the row by what it
carries and what its writer reads, never by reading back what the write
itself wrote, which its reader may not read: the journal's period check
judges an entry by the date on its own row
([account-transaction](../../apps/org/grafts/account-transaction/index.md));
but a guard that is SQL alone (`sqlOnly`), or
one on an op whose handler decides nothing, runs only at the submit a
dry run never reaches, so a dry 200 is no promise. The reactions that
follow an entry, and the plugins' effects after it, are not run.

**What a person sees, and what a refusal prints.** The description
lists every served call, whatever its reader may do, and names each
command's power, `x-cella-power`, the one its op registers in
`cella.power` ([rest](#rest)); a command whose op registers none, as a
stance or a socket's `host`, names none. The powers a person's Powers
tab lists are served as a query, membership's `powers`, `GET
/api/membership/powers`, the reader's own: each mandate their seats give
them and each right they hold, on the verdict date. So `cella
<slice>`, and `cella <slice> --help`, lists the slice's queries and
shows a command only where the person holds its power over some circle,
or by a right, or where it names none; `--all` lists the rest, each
marked with the power it needs. A scope that serves no powers, its
membership pruned, shows every command. Showing is a convenience: the
notary judges every call, and a command not shown is still sent. A
refusal prints each refused item by its record, or by its place where
it names none, its reason and its fix, as the plural call answers it:

```
$ cella expense approve --expense e1 --expense e2
applied: none
refused: e1: the call is atomic and item 1 was refused
  fix: Fix item 1, or call without it.
refused: e2: no receipt attached
  fix: Attach a receipt first.
```

A call of one prints `applied:` with its op and entry, or `refused:`
with the reason; a dry run says last that nothing was signed or logged
and names each guard it left unjudged. It exits 0 where everything
applied, 1 where anything was refused or the sign-in was, and 2 on a
usage error or a 400, which prints what is wrong before anything is
signed.

**The increments**, each a lane's day, in order:

1. Built: the description names each command's power, and the person's
   powers are served as a query; `cella test e2e openapi` holds both.
2. Built: a dry run, a command's post with `?dry`, decides without the
   notary and signs nothing; `cella test e2e dry` holds that it writes
   no entry and answers as the real call's refusal would.
3. Built: `cella scope add|list|use` and `cella device enrol|revoke`,
   the key in the OS keystore; `cella test e2e terminal` enrols a
   terminal's key from a signed-in browser and revokes it from there.
4. Built: `cella <slice> <call>` from the scope's description, signed
   in, posted, signed by `cella_guards::sign` and printed, plural by a
   repeated record flag or `--items`; `cella test e2e commands` holds
   that a member submits expenses from the terminal, a refusal prints
   its reason and fix, a dry run writes nothing and a command beyond
   their powers is not shown.
5. Built: every slice's forms declare their fields as data, so the
   help lists each command's flags and the description names them;
   `cella test e2e openapi` holds that expense's capture is described by
   its fields and `cella test e2e commands` that its help lists them and
   an undeclared flag exits 2 before anything is signed, and
   `tools/forms.mjs` refuses an action of any slice declaring none.

### MCP

Tools for agents: the served commands and queries as three broad MCP
tools, `calls`, `call` and `ask`, read from the coop's own description
of its calls, `openapi.json`, so one shell serves every coop, each agent
acting as itself ([agents](#agents),
[the MCP shell](../../apps/org/core/shells/mcp/index.md)).

| | |
|---|---|
| Why MCP | It fits cella's case: remote agents, authentication per agent, and the coop in control. A local agent with a shell can use `cella`. Both are generated from the same calls. |
| Lean | Few broad tools: plural calls and paginated results keep the surface small. |
| As itself | Each agent signs in and signs every write with its own key, and the notary checks its operator and its agent's mandate ([every agent has an operator](#every-agent-has-an-operator)). |
| Transport | stdio: `cella mcp` runs beside the agent and holds its key, as MCP has a stdio server take its credentials from its environment. The operating system's keystore keeps the key, the Secret Service on Linux, never a plain file, across the shell's restarts and the machine's, and the shell signs with it unextractable in its own process; any program running as the person can read it out of the keystore, so it is not non-exportable, which only hardware makes a key, and the notary verifies hardware's P-256, though no shell keeps a key there yet ([signatures](signatures.md#a-devices-algorithm)). Its operator enrols it once (`circle-person:device:enrol`) and revokes it (`circle-person:device:unenrol`); the server holds no agent's key. B follows when a hosted client needs it: an OAuth 2.1 resource server whose token names only the agent and the coop, bound to the agent's key, every write still carrying that key's signature ([how an agent authenticates](26-12-07-mcp-auth.md#the-pick)). |

```json
{
  "name": "call",
  "description": "Makes a command as this agent, signed by its own key: POST /api/<feat>/<verb>. …",
  "inputSchema": { "type": "object", "properties": { "feat": { "type": "string" }, "verb": { "type": "string" }, "items": { "type": "array" } }, "required": ["feat", "verb"] }
}
```

```
core/shells/mcp/        one for every coop, run beside the agent
├── src/main.ts         the entry: its server and agent, the key, the loop
├── src/tools.ts        calls, call and ask
├── src/sessions.ts     each agent's session, opened by its key; its mandate renewed before it ends, read by the notary at each verdict
└── src/keystore.ts     the key, kept by the OS keystore, behind a seam that signs and never exports
expense/server/api/     the calls it serves
```

### Docs

The reference for what this coop installed, and nothing else: a site
with a page per slice for people, and `llms.txt` with a text file per
slice for agents, built from everything an installed slice declares.

| | |
|---|---|
| Per coop | Built from this coop's `app.toml`, so it documents only what is installed. |
| The slice's words | Each slice's `index.md` heads its page. |

```
# This coop's cella
- [expense](/docs/expense.txt): commands submit; queries mine; events submitted
```

```
core/shells/docs/       built per coop
├── site/               generated: a page per installed slice
└── llms.txt            generated: one text file per slice, for agents
expense/index.md        the slice's own words, at the top of its page
```

### Analytics

Dashboards over the facts slices publish. Every collection offers one,
and Reports, office's, holds dashboards over any facts. Each
collection's fact query becomes a fact and a dimension, each graft's
bridge query a named join, and each dashboard view a dashboard. How the
analytics shell runs today is [the analytics
shell](#the-analytics-shell); what slices publish to it, [analytical
contracts](#analytical-contracts).

#### A snowflake per fact

A fact, core's dimensions, and the other feats its bridges reach.
Expense's is the expense fact at the centre, core's time, circle and
person around it, and project reached through two named bridges. Two
paths that reach project can disagree, so they stay two dimensions,
each named by its bridge.

| | |
|---|---|
| Engine | DuckDB's Postgres scanner reads the published views as the reader, so row-level security holds. Caches never hold personal data. |
| Joins in bridges | Joins across feats live only in graft bridges. Installing a graft adds dimensions. |
| Named paths | Each bridge names its role. The shell refuses a second unnamed path. |
| Declared splits | A many-to-many bridge declares how a measure splits, or the shell does not sum across it. |

```ts
// expense/server/api/queries/fact.ts
import * as v from 'valibot'
import { query } from '@cella/core/db'

// The expense fact's shape: one row per expense, its measures and its keys.
export const fact = query('expense:fact', v.array(v.object({
  expense: v.string(),                   // the grain
  total: v.number(),                     // a measure
  person: v.string(), circle: v.string(), // keys to core's dimensions
  day: v.string(),
})), { fact: { grain: 'expense', measures: ['total'] } })
```

```ts
// expense-project/server/api/queries/bridge.ts
import * as v from 'valibot'
import { query } from '@cella/core/db'
import { fact } from '@cella/org-expense/queries'
import { project } from '@cella/org-project/queries'

// Its two ends are imports, never names: the build checks both.
export const bridge = query('expense-project:bridge', v.array(v.object({
  expense: v.string(), project: v.string(), weight: v.number(),
})), { bridge: { from: fact, to: project, role: 'charged to' } })
```

```
expense/
├── client/api/views/dashboard/     the default dashboard, on core's spec
└── server/api/queries/fact.ts      grain, measures and keys
expense-project/
└── server/api/queries/bridge.ts    the junction, named "charged to"
core/shells/analytics/              DuckDB over the published views
```

### Operations

Every change to a coop's composition runs one pipeline, on the coop's
own server: plan, check, build, rehearse, switch and verify. Every step
is logged, and a failure before the switch changes nothing; on a
failure, verify rolls back to the previous generation and its snapshot.

#### Who may run it

| | |
|---|---|
| A motion | Installing or retiring a feat, say. |
| A technical admin | Holding a scoped mandate granted once by motion: install and upgrade, say, but not retire. |
| An upgrade policy | Adopted once by motion: security fixes at once, minor releases weekly, major ones by motion. |

The log records which authority each run used. Each is granted once by
motion and revocable by motion, so no one votes on every detail.

| | |
|---|---|
| Security fixes | A signed release arrives, and the coop's server rebuilds its own composition through the same pipeline, as its upgrade policy allows. |
| Support access | A support mandate, granted by motion: a named outside person at a support organisation holds one role in one circle, the role's mandates and their scopes and no more, so a role holding `read` alone is read-only diagnostics and one holding an admin's powers admin, until a day at most 30 days on; a later motion ends it sooner, and one granting it again renews it. It is no seat, so it gives no vote. Its holder signs every write with their own device key, as anyone does, and every write is an entry naming them. No backdoor, no shared credentials ([support mandates](../../apps/org/core/grafts/circle-person/index.md#support-mandates)). |
| One cella | The pipeline is `cella install`, `cella upgrade` and `cella retire`, beside the slices' calls in the same tool. |

## Locales

Jurisdiction, language and formats vary apart, so each has its own
owner. Of this, the money is built: an amount in its currency's minor
units, a document's currency, one parser and no float path, its
allocation and its rounding by a named mode; and so is the jurisdiction
record; the rest is not yet, and each rule below carries its label.
The detail lives in the
27 Nov streams, *Money carries its currency, and no amount passes
through a float*, *A coop's jurisdiction sets its base currency, fiscal
year, rounding and account codes through its pack* and *A person reads
cella in their own language and formats, and legal documents in the
jurisdiction's*; this section says only how they fit the axioms.

### Three axes

| Axis | Whose | Decides |
|---|---|---|
| Jurisdiction | what it governs: the incorporation, each tax registration, each employment | legal form, statutory funds, chart of accounts, VAT and its rounding, fiscal year, statutory reports, payslip rules, base currency, the language of legal documents |
| Language | a person, then the org | the shell's words |
| Formats | a person, from their language | how dates and numbers are shown and typed |

| | |
|---|---|
| Attached | A jurisdiction attaches to what it governs, so a second VAT registration or an employment abroad is a row, not a rewrite. |
| Federated | Several legal entities are several scopes, meeting by federation. |
| A hierarchy | A jurisdiction is a country, then a state or province, then a locality. |

### The jurisdiction record

A coop has one jurisdiction record, its incorporation's, in core:
`cella.jurisdiction`, one row in the notary's schema beside the
currencies. Sealing places it there, since a feat's SQL reads only its
own schema, `cella.*`, circles and people, and every feat's document
defaults to the record's base currency ([I. Sealing](#i-sealing)).

| | |
|---|---|
| Country | ISO 3166-1 alpha-2, `FR`. |
| State or province | Optional, its ISO 3166-2 code within the country, `US-CA` or `CA-QC`. |
| Locality | Optional, by the name its law gives it, within the state or province where there is one. |
| Base currency | A code `cella.currency` holds; `cella.base()` reads it, and refuses where no record is written. |
| Fiscal year | The month and day it starts, every year; `cella.fiscal_year(day)` is the year a day falls in. |
| Rounding | The mode its money rounds by to a minor unit, `cella.rounding()` ([money](#money)). |

The record is a build input, as the catalogue is: `cella registry` makes
it from the build's `app.toml`, its `[jurisdiction]`, into
`core/notary/jurisdiction.json`, and the same base currency into the
libraries' `base`; `cella migrate` writes it into the database as soon as
core makes its table, before any feat's migration. No command writes it
and no entry carries it, so a fold's database holds the one its build
names. A database keeps the record it was made with, written in the run
that makes its table, before any write could read it: a coop changes it
by a rebuild, and `cella migrate` refuses a build naming another. Lanterne's is France, the euro and a
calendar year. A fixture coop may name its own record in its own
`app.toml`, installing the build's feats: `cella db reset --seed` migrates
its database under that file (`cella migrate --app`), so Telar's holds
Spain, the euro and a calendar year, and the ledger's data for Spain
([Telar](../../apps/org/fixtures/telar/index.md)), Arbor's the
United States, its state California, `US-CA`, and its locality Oakland,
the dollar and a calendar year, and the ledger's data for the country
with California's level merged over it
([Arbor](../../apps/org/fixtures/arbor/index.md)), and Kiln's the UK,
by its ISO 3166-1 code `GB`, the pound sterling and a calendar year, and
the ledger's data for the UK ([Kiln](../../apps/org/fixtures/kiln/index.md)).

- *enforced* (`cella check registry`, `cella migrate`): a build names its
  jurisdiction, with a country and any state or province in ISO 3166's
  form (which codes ISO assigned, no check reads), a base currency the
  notary holds and a fiscal year every year starts; a database keeps the
  one it was made with.

### Priority markets

The EEA (the EU with Norway, Iceland and Liechtenstein), the UK, the US
and Canada come first:

| | |
|---|---|
| Indirect tax | The EEA's VAT, e-invoicing to EN 16931 over Peppol; the UK's VAT with Making Tax Digital, filed through HMRC's API by a port and a driver; US sales tax by destination, its rates filled by a rate service's driver, no rate tables shipped, California's by its tax agency's free service through `invoice`'s `Rates` port ([sales tax](../../apps/org/feats/invoice/index.md#sales-tax)); Canada's GST or HST with PST or QST. |
| Currency | EUR, NOK, CHF, ISK (no decimals, the test of the exponent table), GBP, USD and CAD. |
| Languages | English and French first, then Spanish; French is Quebec's requirement. |
| Peppol | One network covers the EEA, the UK's public sector and Canada. |
| Coop law | National in the EEA, societies registered with the FCA under the 2014 act in the UK, state law with Subchapter T in the US, federal and provincial acts in Canada. No open standard models it, so it stays cella's. |

### Jurisdictions in the feats

Core keeps the shared primitives; each feat owns its jurisdiction data
and rules, keyed by jurisdiction, as each slice owns its messages. No
pack folder holds a country.

| | |
|---|---|
| Core | The jurisdiction record, its hierarchy, the currencies with their exponents, the rounding modes, and the VAT lib (`core/libs/vat`), which holds each country's VAT rates, France's, Spain's and the UK's, and the United States' none. |
| Each feat | Its models declare the shape, `models/jurisdiction.ts`, and each jurisdiction fills it, `models/jurisdictions/<code>.ts`: `transaction`'s `fr.ts` holds the codes its account roles post to and its `es.ts`, `us.ts` and `gb.ts` Spain's, the United States' and the UK's, the UK's with the codes its VAT return sums and its accounts gather, `account`'s `fr.ts` the TMO art. 14's ceiling on the capital's interest is drawn from, each half-year's rate citing its notice, and its `us.ts`, at its `US-CA` level, the ceiling California's law sets outright, `invoice`'s the seller's particulars an invoice carries in each country and, in its `us.ts` at its `US-CA` level, the rate service a sale's tax is read from at its destination, `payslip/…/fr.ts` the contributions ([on disk](#on-disk)). |
| A pack | `fr` is a registry view of what each installed feat holds for France, `cella registry --view FR`, not a folder. |
| Ledger exports | SAF-T or FEC, and XBRL, live in the ledger's feats, keyed by jurisdiction: the UK's accounts in iXBRL are `transaction`'s, drawn from the codes its `gb.ts` names ([accounts](../../apps/org/feats/transaction/index.md#accounts)). |
| A national feature | Spain's Verifactu is a feat, its own records and their chain, tied to `invoice` by a `verifactu-invoice` plugin. Verifactu requires invoice, so the plugin runs in the invoice's transaction ([plugins](#plugins)). |

A feat's data for a jurisdiction is plain data, its file holding its
shape's type import and one default export of literals, so the build
reads it as it reads `app.toml`, never running it, and refuses anything
else: `cella registry` reads each installed slice's file for the
coop's country into `core/notary/jurisdiction-data.json`, and `cella
migrate` writes it into core's `cella.jurisdiction_data`, one row per
slice, in every run, so a database holds the data of the build that
last migrated it. A slice's SQL reads its own row through
`cella.jurisdiction_data(slice)`, and its TypeScript reads it from its
SQL, never from the file, so the two never disagree.

A feat that holds a file for any country keeps jurisdiction data, and
serves only the countries it holds a file for: a build installing it
for a coop whose country it holds no file for is refused, and so is an
install of it by motion, which reads the countries `cella migrate`
wrote beside it in the catalogue. A feat holding no file serves every
country ([IV. Composition](#iv-composition)).

A file holds one country's data, keyed by level, as the jurisdiction
record's hierarchy is: the country by its ISO 3166-1 code, `FR` or
`US`, whole, in the shape the feat declares; a state or province by
its ISO 3166-2 code, `US-CA` or `CA-QC`, and a locality by the name
its law gives it after its state's or its country's code and a slash,
`US-CA/San Francisco`, each holding only what it sets apart from the
level above (`Levels`, in `@cella/org-models`). The registry reads the
levels the coop's record names and merges them, the most specific level
that sets a value winning, objects merged key by key and any other value
replaced whole: a US state's sales tax, a Canadian province's tax and
language. A key naming another country, or a level the file sets twice,
is refused.

The registry's view of a jurisdiction, `cella registry --view <code>`,
lists what each installed slice holds for it, its levels each as its
file writes them: `FR` is France's pack, a view and
never a folder. It reads the files as the build does and writes
nothing.

- *enforced* (`cella registry`): a level is the country's or under it,
  set once in its file, and the build holds the levels the record names,
  merged.

#### Account roles

A posting names an account role, never a code: `bank`, `supplier`,
`customer`, `sales` and the others an entry posts to. The ledger's
feats map each role to its code in their jurisdiction's chart, in their
own data: `transaction` the roles an entry posts to, read by
`transaction.code(role)`, and `account` the accounts its chart keeps
for members' capital, read by `account.code(role)`, for every graft that
keeps or reads a capital account. France's are the plan comptable général's
codes Lanterne has always posted to: `bank` is `512`, `supplier`
`401`. Spain's are the Plan General de Contabilidad's (Real Decreto
1514/2007): `bank` is `572`, `supplier` `400`, and the members'
capital sits under the capital social, `100`. No law sets the United
States' chart, so its data holds a small business's customary
four-digit codes: `bank` is `1010`, `supplier` `2000`, `sales` `4000`,
what the VAT roles mean there sales tax payable, `2200`, and
receivable, `1250`, the work share the members' patronage dividends
payable, `2300`, and their capital under `3100`, in the equity's `31`;
no state's or locality's code differs from the country's. The UK
prescribes no chart, so its codes are a four-digit nominal ledger of
cella's own: `bank` is `1200`, `supplier` `2100`, and the members'
withdrawable shares sit under share capital, `3000`. A role the data leaves out is refused by name, never guessed.
An entry keeps the codes it posted, and a write that opens an account
under a role's code keeps that code in its payload, so a fold rebuilds
what was written, whatever the build's data maps today.

- *enforced* (`cella check registry`, `cella migrate`): a database holds
  the data of its build, `jurisdiction-data.json` what the registry
  makes of the installed slices' files.
- *convention*: a slice's SQL reads only its own data, and a posting
  names a role, never a code.

### Shaken at install

Building is installing ([Composition](#iv-composition)), so a coop's
build carries only what it uses.

| | |
|---|---|
| Jurisdictions | The coop's jurisdiction record is a build input, in `app.toml` beside its feats, and the build holds only those jurisdictions' data. Lanterne's names France ([the jurisdiction record](#the-jurisdiction-record)), and the registry reads only France's files; Telar's, its fixture's own, names Spain, and its database holds only Spain's data; Arbor's names the United States, California and Oakland, and its database holds the country's data with California's merged over it; Kiln's names the UK, and its database holds only the UK's. A feat that keeps jurisdiction data and holds none for the coop's country is refused, by the build and by an install by motion alike. |
| Languages | A person chooses from the set the coop offers, so messages are shaken to that set and loaded on demand. |
| Formats | Never shaken: `Intl` has them all. |

- *enforced* (`cella check registry`; `circle.installs`): a build and
  an install by motion are refused where the coop's country lacks data
  in a feat that keeps jurisdiction data, a file per country in its
  `models/jurisdictions/`; a feat that keeps none passes in every
  country ([IV. Composition](#iv-composition)).
- *proposed* (the registry): an install is refused where an offered
  language lacks messages in an installed feat.

### Compliance

*proposed*, until the operator rules it: an org complies with a set of
rulebooks, a word the design coins, each a jurisdiction, a legal form
within one or a standard a third party publishes, nested where one
refines another; each contributes dated mandates, constraints and
values, a jurisdiction's data being one kind; its jurisdiction and its
legal form follow from registration, and a standard is adopted and
dropped by motion. The design, its forks and art. 14's ceiling as its
worked example are
[26-12-27-compliance](26-12-27-compliance.md), its reviewable page
[26-12-27-compliance.html](26-12-27-compliance.html) beside it.

### The interest cap

The ceiling on interest paid on members' shares is drawn from the TMO,
the account feat's French data, each half-year's rate as the minister
published it with its notice, a year added each January or February;
the rate is the statutes' choice within it. A rule refuses a rate
above the ceiling ([rules, enforced twice](#rules-enforced-twice)):

```ts
// account/shared/models/rules.ts
export const withinCeiling = rule({
  on: setInterest,
  // In France, TMO plus 2 points (art. 14), the TMO kept current in France's data.
  when: (s, fr) => s.rate.lte(fr.tmo.plus(2)),
  refuse: { reason: 'above the legal ceiling', fix: 'Choose a rate at or below the ceiling.' },
})
```

`fr`, the jurisdiction's data, is a proxy as `s` is, so the rule names
no free variable ([rules, enforced twice](#rules-enforced-twice)).

- *accepted* (no tool yet): the ceiling is the jurisdiction's data, the
  rate the statutes'. The TMO is held and the ceiling drawn from it,
  `account.ceiling`, shown beside the rate on a distribution's page;
  no rule reads it yet.

### Money

Currency belongs to the document, and an amount alone has no unit.

| | |
|---|---|
| Currency | On each document row and payload, the org's base by default ([decided by default, 29 Nov](../update/26-11-29-a-cella-document-carries-its-currency-not-every-value-decided-by-default-and-the-money-stream-waits-for-the-architecture-pilot.md)). |
| Minor units | `cella.amount` holds integers, its exponent from `cella.currency`: 0 for JPY, 2 for EUR, 3 for KWD. The notary holds the table from 0.14.0, and `cella.minor` unwraps an amount. |
| Rounding | `cella.round(x, mode)`, a named mode, `half-away-from-zero`, `half-even`, `toward-zero` or `away-from-zero`; the coop's is its jurisdiction record's, `cella.rounding()`, half away from zero unless it names another, and every rounding of money to a minor unit names it, in SQL and in TypeScript (`round` in `@cella/org-db`), never an implicit `round()`. VAT rounds per line; per rate or per document, as a jurisdiction may say, is not built. |
| Float paths | One string parser into minor units, refusing extra decimals: `@cella/org-db`'s money, `minor` for a typed amount, `decimal` for a typed rate or quantity, `whole` for an amount SQL gives. An importer refuses a row, never rounds it. No float reads, never `parseFloat`, `Number` or a unary plus over a decimal, and formatting by `Intl` over a decimal string. |
| Allocation | Largest remainder with a fixed tie-break, so parts always sum to the whole: `cella.allocate`, built today in `core/libs/guards`, ties to the earlier part. |

- *enforced* (`sql-check`, `feat-check`): every document row and payload
  carries one currency ([I. Sealing](#i-sealing)). A row's is its table's
  `currency char(3) NOT NULL`, or, where the table carries none, that of
  the one document its foreign keys reach, followed table to table, as an
  invoice's lines and payments reach the invoice: a `cella.amount` on a
  table that carries none and reaches none is refused, and so is one on a
  table whose keys reach two documents' currencies, which its amounts
  could name either of. A payload's is its `currency`, the document's.
  A command's request carries it: `feat-check` reads every command's
  request as `cella check public` reads a public one, by the TypeScript
  type its handler takes, and refuses one holding a member its op's fold
  gives a `cella.amount` column and no `currency` member, naming the op,
  the member and the file. The fold registered for its op reads it
  wherever it gives a `cella.amount` column a value from its entry, and
  `sql-check` holds that what it reads is the entry's own, `currency`
  read from the payload the fold is given, and that it binds: written
  into the `currency` column of the row its amount goes onto, where its
  table carries one, or compared with the reached document's `currency`
  in a refusal, where it reaches one. A fold that writes an amount and
  reads no `currency` from its entry is refused, and so is one whose only
  `currency` is read from another object than its entry, or read from its
  entry and neither written onto the row nor compared with the
  document's, and an upsert whose update gives the row its amount and
  keeps its currency, which sets `currency = excluded.currency` there
  too. Each names the file, the line and what would fix it. A
  column a fold sets only to NULL, a personal figure whose commitment its
  entry keeps, takes no amount from it, and an amount written by a
  function the fold calls is that function's, which no tool follows.
- *enforced* (`feat-check`, `tools/floats.mjs`): no float path: no
  amount parsed or read through a JavaScript number. In a slice's
  TypeScript and Svelte, outside its `_tests/`, the check refuses every
  `parseFloat`, and a `Number` or a unary plus over a value the slice
  types as money: a column its SQL, or that of a feat it joins, types
  `cella.amount` or `numeric`, a view's column of `kind: 'money'` and a
  form's field of `type: 'money'`, read as a property, a string key
  (`r['t.burn']` reads `burn`) or a form's `get('price')`. It names the
  file, the line and the parser to use; `@cella/org-db`'s money is the
  parser, no slice, and is not read. A count, an id or a year read by
  `Number` passes, and so does a name built at run time, which no tool
  sees.

### Language

Paraglide JS 2 compiles each message to a typed function. A slice keeps
its own messages, so a feat still imports no other, and the shell
gathers them into one project, prefixed by slice. None of
it is in the tree yet.

| | |
|---|---|
| Text | Titles, captions and labels take a branded `Text`, which only a message returns, so a literal fails the type check. |
| Legal documents | Render in their jurisdiction's language and formats, not the reader's. |
| A person | Holds their language and formats; the org's language is the default. |

- *proposed* (`cella check strings`, no tool yet): a text node or a
  literal label is refused, and so is a key missing in an enabled
  language.

### Standards

The ledger stays cella's own. Standards live only at the edges, each
in its layer ([where code lives](#where-code-lives)):

| | |
|---|---|
| Codecs | `shared/models/codecs/`: a pure mapping of a domain document to and from a standard, as invoice to and from GOBL or UBL, declared by the feat that owns the document. A heavy library, as GOBL is, is a core lib, so its churn before 1.0 stays inside one codec. |
| Importers | `server/api/importers/`, fed by core's import engine; a UBL importer is one more. |
| Exports | `server/api/queries/`: a query the shells serve in a format, a collection's `formats`, `GET /api/invoices/<id>?format=ubl` ([invoice's](../../apps/org/feats/invoice/index.md#exports)). |
| Delivery | A port of the feat that delivers, and a driver per network or agency beside `drivers/pg/`: Peppol through `invoice`'s `AccessPoint`, its driver a test access point until cella runs its own ([delivery](../../apps/org/feats/invoice/index.md#delivery), [drivers](#drivers)), and HMRC's Making Tax Digital API through `transaction`'s `Filing`, `server/drivers/mtd/`. |
| No standard | Coop law, payroll and filing calendars, which stay cella's to model. |

I/O with something outside cella is a driver, pure translation is a
codec, and how data gets in or out is the api.

- *proposed* (no tool yet): a codec is pure, I/O with the outside is
  a driver, and the ledger never stores a standard's shape.

## How others do it

The inspirations, and where cella differs. Each names a product only
for the idea cella took or left; none is the model. How other business
software joins two apps:

| | installs as | joins two apps by | extends another by | depends on | who writes |
|---|---|---|---|---|---|
| Odoo | addon, `depends` | a link module, `auto_install` once its dependencies are | in place: `_inherit` and `super()` | any module | the ORM: any module, any model |
| Tryton | module, `depends` | `Pool.register(…, depends=…)` | in place, through `PoolMeta` | any module | the ORM |
| ERPNext | app, `required_apps` | Link fields and `doc_events` | custom fields and events | any module | the document API |
| Business Central | extension, `app.json` | table and page extensions, and events | additive, and events; the base is closed | any module | AL records |
| cella | feat | grafts with their own data, built in once their feats are installed | only its own data | nothing: requirements only | commands, through the notary |

Inspired by Odoo's link modules: a graft joins two feats as a link
module joins two apps, and a category groups feats as an app category
does. Its practice bears out three choices: link modules work at
scale; people belong in core, since it keeps every person and company
in one table; and invoicing ships with the books. Beyond business
software:

| | |
|---|---|
| A modular monolith | Modules seal their internals and talk through events or APIs, inspired by Spring Modulith; a module there can still depend on another's API, and a feat cannot. |
| Database per service | Each service owns its data, and work across services runs as a chain of steps or events; cella's feats do so in one process, not over a network. |
| Extension points | Inspired by Eclipse: a plugin declares an extension point and others contribute extensions, cella's sockets and plugs. |
| Escalation | A mutual dependency moves up into a component that depends on both (Lakos, *Large-Scale C++ Software Design*, 1996): a graft. Its sibling, demotion, pushes shared code down into a common base: core. |

Where cella differs:

- Feats are sealed. Upgrades hurt where modules extend in place:
  OpenUpgrade exists to migrate customized Odoo databases, and Business
  Central moved to extensions that only add and subscribe.
- Feats never import each other, only require each other at install.
  No system we know works this way: this is the bet.
- Membership is a feat, not core: who a member is is core's person,
  and the authority a coop gives is core's circles, their roles and
  tenures; a membership names a core person as a feat's row names a
  circle ([people are core](#people-are-core)).

Sources: Odoo's [module manifest](https://www.odoo.com/documentation/18.0/developer/reference/backend/module.html),
Tryton's [pool](https://docs.tryton.org/7.6/server/ref/pool.html),
Frappe's [hooks](https://docs.frappe.io/framework/user/en/python-api/hooks),
Business Central's [AL extensions](https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-dev-overview),
[Spring Modulith](https://spring.io/projects/spring-modulith),
[database per service](https://microservices.io/patterns/data/database-per-service.html)
and [OpenUpgrade](https://github.com/OCA/OpenUpgrade).

## How we get there

### Migration

The design numbers 44 steps. Each ships on its own with `cella check`
passing, and schemas, migrations and names stay as they are. Grouped,
with where each stands:

| Steps | What moves | Where it stands |
|---|---|---|
| 1–2 | Faces with filing; the people split from membership | the split on main: the people are core's person, and membership stays a feat of the app whose rows name them ([people are core](#people-are-core)) |
| 3–5 | Core gains `core/feats/` and `core/grafts/`; feats flatten to `feats/<feat>/`; `feat.toml` gains category and requirements | on main |
| 6–8 | Activation; install by motion; building is installing, each coop's shell built from its `app.toml` | on main: install by motion, and the shell built from `app.toml` by `cella registry`; not yet: each coop built on its own server ([Composition](#iv-composition)) |
| 9, 20 | Core's embed socket; the reference index | both on main ([embeds](#embeds), [references](#references)); sheet and deck, with their plugs, not yet |
| 10–15, 19, 27–28 | Plugins and their generated barrels, the registry's effects, custom fields, public contracts, attachments, posting | on main: the registry wiring a plugin's effects and plugs, and the checks that keep `plugins/` memoryless ([how a plugin acts](#how-a-plugin-acts)), and public contracts' fingerprints (`cella check public`); attachments, core's blob and its socket ([attachments](#attachments)), and custom fields, core's field store and engine and task's socket ([custom fields](#custom-fields)); and the first plugin, `timesheet-employment`, with its generated barrels, `@cella/plugin/<owner>-<host>`, which `cella registry` writes ([plugins](#plugins)), and a plugin along a requirement edge running in its host's transaction ([when a plugin acts](#when-a-plugin-acts)); posting stays with the grafts ([posting](#posting)) |
| 16–18, 30 | The rule builder, the SQL compiler, conformance, lifecycles | on main: the builder and its SQL compiler, the conformance suite and `cella test conformance`, and every slice's guards from rules ([guards from rules](#guards-from-rules)), and lifecycles: every status a command moves declared as one, bill's, expense's, membership's and meeting's, its SQL held to it by conformance ([lifecycles](#lifecycles)) |
| 21–22 | Plural calls; domain event versions | on main: the notary logs a call of several items as one entry, signed once, every slice's calls take and return arrays, core's feats and grafts, feats and grafts, and the web shell's transports answer them ([plural calls](#plural-calls)); and every domain event carries a version, frozen once written and stamped on its entry ([domain events over time](#domain-events-over-time)) |
| 23–26, 29 | The pipeline, upgrade policy, support mandates, one `cella`, a scaffold | on main: one `cella`, developer commands in a developer build alone ([the cli shell](#the-cli-shell)), and support mandates, granted and ended by motion ([who may run it](#who-may-run-it)); not yet: the pipeline, upgrade policy and a scaffold ([operations](#operations)) |
| 31–34 | Agents, human-only commands, the mcp shell, the agent feat | on main: an agent as a core person of kind `agent`, with its operator, bounded by it and named in its entries; human-only commands as the coop's rules, adopted by motion, which the notary holds against an agent ([human-only commands](#human-only-commands)); the agent's mandate, which its operator grants and revokes and the agent renews by its own key ([every agent has an operator](#every-agent-has-an-operator)); the agent's device, which its operator enrols and revokes by a signed write; the write that brings an agent in, `circle-person:agent:add`, by whoever would answer for its operator ([bringing an agent in](../../apps/org/core/grafts/circle-person/index.md#bringing-an-agent-in)); and the mcp shell over stdio, `cella mcp`, signing by the agent's own key, which the operating system's keystore keeps, its scenario bringing its agent in by that write and folding row for row ([MCP](#mcp)); not yet: a template a new coop adopts them from, and the agent feat ([agents](#agents)) |
| 35 | Meeting becomes event, in office, its grafts renamed | not yet: `meeting` and its grafts keep today's names |
| 36–44 | Currency, jurisdictions, i18n, language and formats, Spain, foreign currencies, several jurisdictions, standards, shaken at install | not yet, in the order of [locales](#locales); foreign currencies and several jurisdictions later |
| later | Rules a coop adopts by motion written in CEL, sharing the builder's evaluator, compiler and conformance | *proposed* |

### Layers and state

A second track beside the steps. One feat goes end to end first,
expense, gated by replay equality: the new evolve over the existing log
must match the database. Then feat by feat.

| Step | What moves | Gate |
|---|---|---|
| L1. Layers | a feat's code into `client/`, `server/` and `shared/` | `feat-check` on layers |
| L2. Ports and drivers | every SQL call behind a port, in `server/drivers/pg` | the feat's tests pass |
| L3. Rules | today's SQL guards into `rules.ts`, compiled back to the same SQL | conformance |
| L4. Evolve | today's SQL folds into evolve in `shared/models` | replay equality |
| L5. Plural calls | every command and query takes and returns arrays | calls take and return arrays |
| L6. Shells | the shells generate each transport from the api, and hand-written routes go | `ui-check` refuses a route's own load |
| L7. Read path | a graft's reads of the feats it joins move to their published queries, and its guards' to their guard queries ([permission propagation](#permission-propagation)) | `sql-check` refuses a graft's read of a joined feat's table |

L1 to L3 are done for expense: its package is laid out ([laid
out](#laid-out)), its SQL behind its ports ([ports and drivers, laid
out](#ports-and-drivers-laid-out)), and its guards written as rules
([the builder, built](#the-builder-built)). L4 is done for its live
write: its handlers load, decide, evolve and append
([handlers](#handlers)), and replay equality holds that evolve equal to
its folds in every e2e scenario folded and its slice test ([replay
equality](#replay-equality)); task's, project's, timesheet's, bill's,
invoice's, payslip's, account's, file's, import's, transaction's,
motion's, contact's, employment's, report's, document's,
membership's and meeting's evolves make their live writes too, their handlers loading,
evolving and appending as expense's do, and so do core's field's, blob's
and person's, the first of core's feats to, and returns' evolve makes its
terms' adoption and its distributions' drafts, approvals and
distributions, its handlers loading, evolving and appending as
account's and payslip's do, and circle's evolve makes every write of
circle's, from a circle's creation to its saved views, its handlers
loading, evolving and appending as expense's do; and
core's policy's evolve is held so too, its register made from the
adoptions and ends a passed motion's write carries, since policy
registers no command of its own; and expense-file's, expense-project's
and expense-transaction's evolves, the first of the grafts', and
bill-transaction's, invoice-transaction's, payslip-transaction's,
returns-transaction's, account-transaction's,
account-membership-transaction's, account-membership-payslip-transaction's
and account-membership-returns-transaction's make their live writes too, their handlers loading, evolving and appending as
expense's do, and so does core's circle-policy's, the first of core's
grafts', its mandates and copies made from the adoptions and ends a
motion's write carries; and so do the work grafts', project-task's,
project-timesheet's, payslip-timesheet's, membership-task's,
contact-invoice's, contact-project's, invoice-project's and
membership-project's; and so does membership-motion's, the first of
the governance grafts', what each change a motion carries out
replaced, and document-membership's and employment-membership's, the
readings and candidacies they make, while document-motion's and
motion-returns' are held equal to the views they publish; and so do
meeting's grafts', document-meeting's, meeting-membership's and
meeting-motion's, the minutes, marks and tablings they make, so that
every slice makes its live write by evolve. L4 is done once `cella fold` calls a slice's evolve, a later
change whose design is *proposed* ([evolve as the replay's
engine](#evolve-as-the-replays-engine)); until then the folds stay the
replay's engine. L5 is done for it, as for every slice: its commands
and queries take and return arrays, each command declaring `atomic`
([plural calls](#plural-calls)), which `cella check feats` holds. L6 is
begun for it: the web shell serves its commands and queries from its
api through the routes every slice's are served by, with no route of
its own, and its transports answer a plural call ([plural
calls](#plural-calls)); and the cli shell runs them as user commands,
`cella <slice> <call>` from the scope's description ([user
commands](#user-commands)). L1
to L3 are done for bill too: its package is
laid out ([laid out](#laid-out)), its SQL behind its ports ([ports and
drivers, laid out](#ports-and-drivers-laid-out)), and its guards written
as rules its conformance test holds equal to the SQL ([the builder,
built](#the-builder-built)). They are done for task, invoice,
timesheet, membership, payslip, contact, account, document, employment,
import, file, project, motion, report, returns, transaction and meeting
too, each held the same way: every feat's code sits in its layers at its
own folder, its SQL in its pg driver. L7 is held by
`sql-check` and done for every graft, employment-project-timesheet,
membership-payslip, motion's six, account-motion, document-motion,
employment-membership-motion, membership-motion and
motion-returns, the document and meeting grafts, document-meeting,
document-membership, meeting-membership and meeting-motion, project's
and task's, contact-project, expense-invoice-project-timesheet,
membership-project, membership-task and project-task, the timesheet
and payslip grafts, employment-payslip, employment-timesheet,
membership-timesheet and payslip-timesheet, the posting grafts
bill-transaction, expense-transaction, invoice-transaction,
payslip-transaction and returns-transaction, the pairs account-returns,
contact-invoice, expense-file and expense-membership, the membership
pairs account-membership, account-membership-returns and
employment-membership, account-transaction, the capital triples
account-membership-transaction and
account-membership-returns-transaction, whose analytical contracts read
the journal and the chart through transaction's and account's, and the
capital quad account-membership-payslip-transaction, and expense-project
and project-timesheet, whose shared totals are counted views of their
contracts read through the port, which read no table of a feat they
join, only what it publishes; invoice-project, whose `invoiced` is a
view of its contract reading invoice's; and payslip-returns and
returns-timesheet, whose shares before an approval are releases by
right, functions that read returns' published query as their owner and
filter. No graft reads a table of a feat it joins, and `sql-check`
refuses one that does, with no list of exceptions
([permission propagation](#permission-propagation)).

#### Replay equality

Expense's model, `shared/models/expense.ts`, reads each settled entry
of its actions as a domain event (`event`): a claim captured, submitted,
approved, refused or reimbursed. As its folds read the entry, a claim's
day is the one its payload names and every later event's the entry's
date, a decision's decider is the entry's actor, and a claim's label and
receipt are the commitments the log keeps. `evolve`
applies an event to the expense before it, a claim to none, and refuses,
as the fold does, a claim whose figures do not make its total; it
refuses too an event on an expense that is not there, which the fold
would pass over. `replay` evolves a log's entries in order from the
rows its founding carried. An expense's body is the body's to fold
([personal bodies](../../apps/org/core/libs/body/index.md#personal-bodies)),
and evolve leaves it out.

Replay equality is the gate. `evolved` (`_e2e/fold.ts`) replays a
scenario's log as a fold reads it (expense's `logged`): a call's entry
item by item, in the call's order, each applied item an event of its
own under the entry's number, date and actor, and a refused one none.
It compares each expense, row for row, with
`expense.expense` in the database `cella fold` made of it: every column
but the body, a personal one as the fold writes it, `redacted` where a
commitment stands and null where none does; and every commitment the
fold applied, by its field, subject and entry, but those an erasure
took. It replays bills, memberships and invoices too, each by its own
evolve from the rows the founding carried, and compares each bill with
`bill.bill`, each membership with `membership.member` and each invoice
with `invoice.invoice`, every column but a bill's and an invoice's body
and a membership's and an invoice's circle, an invoice's name and address billed and reason
as the fold writes them and their commitments as the fold applied
them, and a
member's shares, those `returns:part:employ` credits among them (its
fold calls `membership.fold_credit`), which membership's evolve applies
as `credited`, handed by account-membership-returns-transaction's own
key. It replays meetings too, by meeting's evolve from the meetings and
agenda items the founding carried, and compares each meeting with
`meeting.meeting`, every column but its body, and each item of its
agenda with `meeting.item`, its presenter as the fold writes it and its
commitment as the fold applied it, an erasure taking it from both. It
replays expense's
grafts too, each by its own evolve from the rows the founding carried:
the receipts expense-file attached, by a claim carrying one and by an
attach, comparing each with `expense_file.receipt`; the filings
expense-project made, the last of an expense's winning, comparing each
with `expense_project.rebill`; and the entries expense-transaction
linked to an expense's approval and reimbursement, comparing each with
`expense_transaction.posting`; and the entries bill-transaction linked
to a bill's approval and payment, invoice-transaction to an invoice's
issue, payments and void, payslip-transaction to a run's accrual and
payment and returns-transaction to a distribution, comparing each with
`bill_transaction.posting`, `invoice_transaction.posting`,
`payslip_transaction.posting` and `returns_transaction.distribution`;
and a member's capital account-membership-transaction made, by a
subscription, a payment in from the bank, a draw, a repayment and a
withdrawal, comparing each with
`account_membership_transaction.subscription`, `paid` where it came
from the bank, `draw`, `repayment` and `withdrawal`, a payment in's or a
draw's amount and a subscription's cancelled part by the commitments the
fold applied, a payment withheld from pay left out as
account-membership-payslip-transaction's to evolve; and the carries
account-transaction made, each entry carried over in the journal on its
date and each account it opened in the chart, of its class's kind; and
the plans and withholdings account-membership-payslip-transaction made,
by a spread and a run's payment, comparing each with
`account_membership_payslip_transaction.plan`, `withheld` and
`account_membership_transaction.paid` where it came through pay, an
instalment and what a month withheld and paid in by the commitments the
fold applied; and the credits account-membership-returns-transaction
made, by employing a part of the work share, comparing each with
`account_membership_returns_transaction.credit`, its shares and amount
by the commitments the fold applied;
every column but each one's circle. It
replays the work grafts too, each by its own evolve from the rows the
founding carried: the tasks project-task filed, by a filing and by a
task made in a project, comparing each with `project_task.filing`; the
entries project-timesheet booked to a project as they were logged,
comparing each with `project_timesheet.booking`; and the tasks
membership-task assigned, a task taken from its assignee leaving none,
comparing each with `membership_task.assignment`; every column but each
one's circle; and the minutes payslip-timesheet timed each payslip by,
from the payslips the founding carried and each run's preparation,
comparing their commitments with those the fold applied to
`payslip.payslip.minutes`, an erasure of a member's payroll taking them
from both; and the links of contacts, invoices, projects and members,
each by its own evolve from the rows the founding carried: the
invoices contact-invoice billed to a contact, comparing each with
`contact_invoice.billing`; the projects contact-project linked to the
contact each is for, comparing each with `contact_project.commission`;
the invoices invoice-project charged to a project, comparing each with
`invoice_project.charge`; and the budget shares and project
members membership-project granted and placed, comparing them with
`membership_project.share` and the running tenures of its project lead
and project member roles held for each project; every column but each
share's circle.
 It replays membership-motion too,
from the rows the founding carried: what
the first change of a motion's to each circle's or role's group, item
or feature replaced, comparing each with `membership_motion.replaced`,
every column but its circle, the motion's ([membership-motion's
evolve](../../apps/org/grafts/membership-motion/index.md#evolve)). It
replays the other governance grafts too, each from the rows the
founding carried: the readings document-membership marked, comparing
each with `document_membership.reading`, and the candidacies
employment-membership opened, comparing each with
`employment_membership.candidacy`, every column but each one's circle;
and the actions to adopt a version and to approve a distribution each
proposal carries, comparing them with `document_motion.adoption` and
`motion_returns.approval` by each motion's and record's count, since
the views name no action's place. It replays meeting's grafts too,
each from the rows the founding carried: the minutes document-meeting
kept, by the minute whose entry carries their creation, comparing each
with `document_meeting.minutes`; the marks meeting-membership made, by
a mark and a record, the last winning, comparing each with
`meeting_membership.attendance`; and the motions meeting-motion tabled,
by an add naming one, comparing each with `meeting_motion.tabled`;
every column but each one's circle. It
replays core's circle-policy too, from the mandates and copies the
founding carried and each adoption and end a motion's write carries,
handed each policy's terms from the action of the motion that carried
it: the mandates a policy granted, comparing each with `circle.mandate`
where a policy granted it, every column but its parent, cap and
currency; and its rights, open books' values, publications,
particulars and settings, comparing each with `circle.right`,
`circle.disclosure`, `circle.publication`, `circle.particulars` and
`circle.setting_value` by its policy and its days, every value the
register types left out ([circle-policy's
evolve](../../apps/org/core/grafts/circle-policy/index.md#evolve)). It replays tasks
too, from the rows the founding carried, and compares each with
`task.task`, every column but its body and its circle, its title as the
fold writes it and its commitment as the fold applied it. It replays
timesheets too, from the rows the founding carried, and compares each
entry with `timesheet.entry`, every column but its body, its minutes as
the fold writes them and their commitments as the fold applied them,
and each month with `timesheet.period`. It replays
payslip runs too, from the runs and payslips the founding carried, and
compares each with `payslip.run`, every column but its circle, and
its payslips with `payslip.payslip`, every column but a payslip's
circle, body and minutes, its figures as the fold writes them and their commitments as
the fold applied them; and contacts,
comparing each with `contact.contact`, every column but its body and
its circle, its name, email, phone and address as the fold writes them
and every commitment the fold applied to them, a value replaced too;
and documents, from the rows the founding carried and the creations a
meeting's minutes carry, comparing each table of `document.*` with what
evolve holds, every column but a version's canonical form, hash and
plain text, which the database computes from its snapshot, and every
commitment the fold applied to a comment's text; and projects, from
the projects and milestones the founding carried, comparing each with
`project.project`, every column but its body, its budget in minor
units, and its milestones with `project.milestone`; and workers, comparing
each with `employment.worker`, every column but its circle, its name as
the fold writes it and its commitment as the fold applied it; and
motions, from the rows the founding carried and the motions
membership's applications put, comparing `motion.motion`,
`motion.action`, `motion.vote` and `motion.message` with what evolve
holds, every column but a message's mentions and links, which the table
generates, and every commitment the fold applied to a title, a text, a
message or a stance, leaving out the roll, those counted and the
procedures, which core's seats, the counts and the policy register fix; and the
chart, the periods and the terms, the accounts a graft's write opens
through account's folds among them, comparing each with
`account.account`, `account.period` and `account.terms`, every column
but each one's body and circle and the values terms copy from their
rule, a capital account's label as the fold writes it and its
commitment as the fold applied it; and the terms, distributions,
shares and parts of a surplus, comparing each with `returns.terms`,
`returns.distribution`, `returns.share` and `returns.part`, every
column but each one's body and circle, the values terms copy from
their rule and a distribution's basis, which they make, and a part's
quantity and amount as the fold writes them and their commitments as
the fold applied them; and the journal, from the entries, lines and counter the founding carried and the postings a graft's writes carry, comparing `transaction.entry`, `transaction.line` and `transaction.journal` with what evolve holds, every column but an entry's receipt, which its fold reads from the log, body and circle, and every commitment the fold applied to a person's figure; and the files, from the files the founding carried and the stores an attaching graft's writes carry, comparing each with `file.file`, every column but its hash, which the database computes from its bytes, its circle and its body, its bytes by their md5, a personal file's name and bytes as the fold writes them and their commitments as the fold applied them; and the runs of each import, from the runs the founding carried and each import recorded, comparing each with `import.run`, every column but its body and circle, its lines at every depth; and the members' own reports, from the reports the founding carried and each save, comparing each with `report.report`, every column but its body and circle, its definition as JSON whose keys the fold orders; and core's fields and their fills, from the rows the founding carried and each define and fill, comparing `field.field` and `field.value` with what evolve holds, every column, a fill's value as JSON whose keys the fold orders; and core's blobs and attachments, from the rows the founding carried, each attach and each store a host's write hands `blob.fold_storing`, comparing `blob.blob` and `blob.attachment` with what evolve holds, every column but a blob's hash, its bytes by their md5, a personal blob's name and bytes as the fold writes them and their commitments as the fold applied them; and core's people and their devices, from the rows the founding carried, each profile, enrolment and revocation, and the person a feat's write enters and the first device it enrols, which its entry hands person's folds and person's evolve reads by person's own keys, comparing `person.person` and `person.device` with what evolve holds, every column but each one's circle, which circle-person's default sets, a personal value as the fold writes it and its commitments as the fold applied them, an erasure taking them from both; and core's circles, from the circles, roles, seats, layout, features, installs and views the founding carried, the members an admission seats and each show, hide, enable, icon, install, retire and save, comparing `circle.circle`, `circle.role`, `circle.member`, `circle.tenure`, `circle.feature_group`, `circle.feature`, `circle.known`, `circle.shown`, `circle.hidden`, `circle.enabled_feature`, `circle.installed_feat` and `circle.view` with what evolve holds, a view's spec as JSON whose keys the fold orders ([circle's folds](../../apps/org/core/feats/circle/index.md#folds)); and core's policy register, from the policies, wordings and values the founding carried and each adoption and end a passed motion's write hands the register, which policy's evolve reads by policy's own keys, an adoption's terms from the action of the motion that carried it, comparing `policy.policy`, `policy.wording` and `policy.value` with what evolve holds, every column, a hash as hex and a value as JSON. `cella test e2e`
runs it after it folds each scenario (`_e2e/replayed.ts`), so every
scenario folded fails where its log evolves to other expenses, bills,
circles, roles, seats, layouts, features, installs, views, memberships, tasks, invoices, timesheets, payslip runs, contacts, documents, projects, workers, motions, accounts, distributions, journal entries, files, imports, reports, fields, fills, blobs, attachments, people, devices, policies, receipts, rebills, postings, mandates, copies, a finance graft's links from an entry to what it posted, a member's capital, the carries, a plan of instalments, what a run withheld, a part's credit, filings, bookings, assignments, timed minutes, billings, commissions, charges, budget shares or project members than it folds to, naming each difference; the
fold and finance scenarios call it too, the year asserting it evolves
expenses, and expense's slice test folds a fixture log by the SQL folds
and replays it by evolve, and compares the two the same way.

Expense's evolve makes its live write: its handlers load, decide, evolve
and append ([handlers](#handlers)), and its guards judge what the append
leaves. Its SQL folds stay the replay's engine: `cella fold` runs them,
and no production replay runs evolve yet. Replay equality holds the two
equal over every scenario's log, the log its live writes made, so a
write evolve made folds back to the state it wrote. In the browser the
same evolve predicts what an expense's form will leave ([immediate
intent](#immediate-intent)), which the server's settled entry replaces.
Task's evolve makes its live write the same way, its create, move,
completion and change, and project's its creation, milestones,
completions, budget, archive and icon, and timesheet's its log,
correction, submission and approval, and account's its periods, terms,
freezes and the accounts a graft opens, and file's its upload and a
graft's store, and import's its record of a run, and transaction's its
post, payment, correction and every graft's posting, and motion's its
proposal, stance, message, close, adoption and end, and contact's its
add, update, archive and erasure, and employment's its hire, and
report's its save, and core's field's its define and fill, and core's blob's its store and attach, and core's person's its profile, erasure, enrolment and revocation and the person and first device a feat's write enters and enrols, and circle's every write, a circle's creation,
amendment and icon, its layout's arrangement, a circle's rows of it
and its features, the coop's installs and retirements, a view's save,
a role's making and amending and a seat's adding and removal, a
person's or a role's, the seat a graft makes inside an admission among
them, and expense-file's its receipts attached, expense-project's its
filings and expense-transaction's the postings it links, the first of
the grafts to, and bill-transaction's, invoice-transaction's,
payslip-transaction's and returns-transaction's the postings they link,
account-membership-transaction's a member's subscription, payments in,
draws, repayments and withdrawal, account-transaction's its carries,
account-membership-payslip-transaction's a member's plan, and
account-membership-returns-transaction's the credits it employs, and the work grafts': project-task's its filings,
project-timesheet's its bookings, payslip-timesheet's a run's minutes
and membership-task's its assignments, and the grafts linking contacts,
invoices, projects and members: contact-invoice's, contact-project's and
invoice-project's their links, and membership-project's its project
members and budget shares; and membership-motion's what each change a motion
carries out replaced, and its founding, and document-membership's its
readings and employment-membership's its candidacies, and so do
document's, membership's and meeting's, and meeting's grafts' the
minutes, marks and tablings they make.

Once `cella fold` calls each slice's evolve, as [evolve as the replay's
engine](#evolve-as-the-replays-engine) proposes, a slice's folds retire
with its move, and replay equality is the compare every scenario
already runs: the live database against its fold, both made by the
slice's evolve, through the handler's append and the replay's put.

#### Evolve as the replay's engine

*proposed*: how `cella fold` applies each entry by its slices' evolves
in place of their SQL folds, the part of L4 left once every live write
evolves. It is not ruled, and nothing is built on it until the operator
rules it; its build changes are planned then. Where it forks it lays
out the ways and recommends one, and the operator picks.

**What the folds do today.** `cella fold` of Lanterne's year, the `fold`
scenario's log, measured on the box on 17 Dec 2026 under the other
lanes' load, a load average of 14 to 28 on its sixteen cores: 371
entries, the founding and the year's plural calls, making the 55 280
records replay equality counts. Its fold loop, every write folded by
`cella.fold_log` and every checkpoint hashed, took 3.2 seconds, the 115
entries a second `cella fold` reports, each entry a call of many items,
far heavier than the scale tier's, and a checkpoint 20.0 ms; the whole
command took 5.4 seconds, the fold's database made and migrated, the log
copied into it and verified once folded. The fold's sessions peaked at
276.1 MB beside the shared buffers, the peak one write of many items
reaches, and `cella fold` itself at 7.2 MB. The same log replayed by
every slice's evolve in memory, read, evolved and compared with the fold
row for row, took 2.6 seconds (`replayed.ts`), less than the fold loop's
writes alone, so evolve itself costs little beside them. The bound the engine keeps is the scale tier's at
about ten million entries ([tests](#tests)): at least 1 300 entries a
second, its sessions' peak at the end within 64 MB of their peak a
tenth of the way, the engine's own process held the same, and a
re-fold from the latest checkpoint within thirty seconds.

**What an evolve needs.** Every evolve is a pure function of the state
before and one event, in one of two shapes: of a record, as expense's,
bill's and task's, `evolve(s | null, e)`; or of the slice, as the
journal's, circle's, file's and every graft's, `evolve(before, e)` over
what the event touches. The live write already loads only that part
through its slice's port, as transaction's load reads the entry a
correction names and the journal's counter, evolves it and appends the
difference ([handlers](#handlers)). The replay needs the same three, its
event read from the entry (`event`, then `upcast`) rather than made by
decide.

**Where it runs.** Three ways:

1. **A process beside the database**, recommended. A Node process that
   `cella fold` starts once and keeps for the whole fold reads the
   copied log a write at a time and applies each applied item, in
   `cella.folds_of`'s order, by each owner's SQL fold where the owner
   still has one, and otherwise by its evolve: it reads the event,
   upcasts it, loads what it touches through the slice's replay port, a
   name this design coins, evolves it and puts the difference back
   through the same port. A slice's replay port is two calls in its pg
   driver beside its live ones, exported by its `./api` as `against` is
   today: `load`, the live load's query keyed by the events' records,
   and `put`, the live append's write of evolve's difference, each
   personal value written as its commitment by `cella.commits` rather
   than by the vault. Both are plural, so a call's items load in one
   round trip and write in one ([plural calls](#plural-calls)). The
   process names every slice, so a shell composes it: the registry
   writes its table of ops, owners and replay ports from `app.toml`, as
   it writes the web shell's, and the hooks `evolved` wires by hand
   today, a graft's `holding`, `posted` or `crediting`, are that
   table's; a hook reading another slice's state, as the register reads
   the action of the motion that adopted a policy, reads it from the
   fold's database by that slice's published query, written by the
   entries before. It costs a round trip for each owner's load and put
   of a call, which today's fold, in the database, makes none of; one
   process more whose memory is measured; and a replay port in each of
   the 53 slices that evolve. It runs evolve as the live write and the
   browser run it, the same code in the same runtime.
2. **Evolve compiled to SQL**, as rules are ([guards from
   rules](#guards-from-rules)). Each evolve is written as data in the
   builder and compiled to a fold for each op, the TypeScript one
   interpreted from the same data, and the fold stays in the database at
   today's speed. It costs a builder that builds state, with maps, lists
   and loops, which the builder was made never to have; the 53 evolves,
   91 to 536 lines of TypeScript each and about 12 500 in all, rewritten
   as data; and the SQL folds generated, so conformance holds the compiler
   for them as it holds it for guards. Months, not days.
3. **Evolve inside Postgres**, by PL/V8: each slice's `shared/models`,
   which reads no database, clock or randomness, bundled into one
   module loaded into the fold's database, and a fold for each slice,
   registered by `cella.lets_fold` as any fold, that loads through SPI,
   calls evolve and writes. `cella.fold_log`, its transactions,
   checkpoints and versions stay as they are, at close to today's
   speed. It costs PL/V8, which the nixpkgs cella pins has removed, as
   it depended on an insecure NodeJS 20, so cella would build and keep
   it itself, for the dev cluster and every host that folds; a V8 heap
   in every fold session beside the shared buffers; each slice's load
   and write written a second time, in SPI, beside its pg driver; and
   bundled code run by the notary's superuser inside the database,
   which [trust](trust.md) would then have to say.

The first is recommended: it keeps one evolve in one runtime, as [one
evolve, four places](#one-evolve-four-places) asks, its load and write
the live write's own, and it costs a port a slice rather than a
language or a runtime. Its risk is its speed, which its first two
increments measure before any slice depends on it.

**As which role, in which transaction.** As today: the process connects
to the fold's database as the superuser, its session under
`cella.unbound` and `synchronous_commit=off`, and folds one write per
transaction. It opens it, sets `cella.clock` to the entry's date and
`cella.folding` on, applies the founding's carried rows by
`cella.fold_carried` and `cella.rehash` where the entry is the first,
each applied item by its owners, then the entry's erasures by
`cella.fold_erasures`, moves `cella.fold_head` and commits; a write that
fails leaves the head at the last write folded whole. Every load and put
runs on that one connection, never a pool's, since the kept hashes'
terms are its session's: as it opens, before its first write, it calls
`cella.kept_session()`, which makes the temporary table
`pg_temp.cella_kept_delta` the triggers `cella.keep_hashes` made append
each row's terms to, and at the end of each request the CLI sends, in
the transaction of the request's last write and before it commits, it
calls `cella.kept_flush()`, which adds those terms to `cella.table_hash`,
as `cella.fold_log` calls the two at the start and end of each call
today. A write committed before its request's last keeps its terms in
the session, unflushed, until the request ends, as a `cella.fold_log`
call's do. What is no
slice's stays the notary's SQL: the carry, the erasures, `cella.commits`
and the kept hashes. A slice's put writes its own schema, and another's
only through that slice's put, as a fold calls another slice's published
fold today. No guard runs: the guards judged each write as it was made,
and the replay rebuilds what was signed.

**What `cella fold` keeps.**

- **Memory, bounded.** The process holds one write's items and the
  records they touch, never the state, which stays in the database; its
  peak is measured beside the sessions'.
- **Checkpoints, `--every` and `--to`.** The CLI keeps its loop: it asks
  the process, by a line on its standard input, to fold through each
  write's end, in place of `CALL cella.fold_log(end)`, and the process
  answers with its peak and its session's only once the request's last
  write, its flush with it, has committed. A put fires the triggers
  `cella.keep_hashes` made, as a fold's write does, and the request's
  flush has added every term they kept to `cella.table_hash` by the time
  the CLI hears the answer, so the checkpoint it writes then is read from
  the kept hashes alone, as now, and is never stale.
- **`--from`.** The CLI resumes only where the fold's head stands at a
  checkpoint, and checks first, by `cella.keep_hashes` and the kept hash
  alone, that the kept hashes hash to that checkpoint's state, as now;
  the checkpoint was written after its request's flush, so they do. The
  process it then starts is a new session: it calls
  `cella.kept_session()` before its first write, as any start does, and
  folds from the entry after `cella.fold_head`, as `cella.fold_log`
  does. A request that fails, or a process that dies, drops with its
  session the terms of the writes it committed since its last flush,
  and the head stands past the last checkpoint, so `--from` refuses to
  resume there, as it refuses a `cella.fold_log` call that failed
  midway today, and the fold starts again from the first entry or the
  checkpoint before it is folded into a fresh database.
- **Fold versions by `since`.** For a slice that replays by evolve, an
  entry's version is its own: `$v` names the version of each event its
  op made, `upcast` brings it to the latest, and an engine whose
  `versions` lack one an entry names refuses it, naming the entry and
  the event, as a tree lacking a fold version does today. A change of
  what an event does is a new version with its upcaster, never a
  changed evolve under an old one, and conformance's `replays` holds it
  over a fixture log at every version ([domain events over
  time](#domain-events-over-time)). `cella.fold`'s `since` stays for
  the SQL folds while any are left.
- **`--compare`.** Unchanged: it reads the two databases, not the
  engine, once the last request's flush has committed, so the kept hash
  it reads is the folded state's.

**What becomes of the folds.** Three ways:

1. **They retire slice by slice**, recommended: a slice moved onto the
   engine deletes its folds and their `cella.lets_fold` in the same
   change. Replay equality becomes the compare every e2e scenario
   already runs, the live database against its fold, both made by the
   slice's evolve through two writes, the handler's append and the
   replay's put; `evolved`'s comparison of a slice goes with its folds,
   and its slice test still replays a fixture log by evolve.
2. **They stay as replay equality's second side.** Every change to what
   an event does is written twice, in TypeScript and in SQL, for as
   long as cella lives, and the SQL is never what a replay runs.
3. **They stay only for slices with no evolve.** This is the first way's
   meanwhile, never its end: the engine runs both, so each slice moves
   on its own day.

The rule cella's `AGENTS.md` holds under Ownership, that every command
has "a label, a permission, a power and a fold", which `powers`
enforces, then reads "and an evolve" once the last fold goes: `powers`
refuses an op writing a slice's schema that no owner of the replay table
reads, as it refuses an action with no fold today. Until the operator
rules this design, the rule stands as it is.

**The increments**, each a lane's day, in order:

1. The engine with no slice on it: the process, its line on standard
   input, `cella fold` driving it, every owner folded by its SQL fold
   through it. The e2e and the scale tier pass unchanged, and the scale
   tier says what the process costs over `cella.fold_log`.
2. The replay port, and expense on it: expense's `load` and `put`, its
   folds and their `cella.lets_fold` gone, the engine refusing an entry
   at a version its build lacks. The `fold` scenario, expense's slice
   test and the scale tier's floor hold; where the floor does not, the
   lane says so and builds no further.
3. The registry writes the replay table from `app.toml`, the hooks with
   it, and `powers` reads it beside `cella.fold`.
4. The feats evolving a record: bill, invoice, payslip, timesheet, task
   and project.
5. Membership, contact, employment, report, import, file and document.
6. Transaction, account, returns and motion.
7. Core's circle, person, blob, field and policy.
8. The finance grafts, from expense-file to
   account-membership-returns-transaction.
9. The work grafts and those linking contacts, invoices, projects and
   members.
10. The governance grafts and core's circle-policy.
11. Meeting and its grafts, document-meeting, meeting-membership and
    meeting-motion.
12. `cella.fold_log`, `cella.fold` and `cella.lets_fold` retire, and
    the rule reads "an evolve".

### Today to target

Inside a slice, today's folders map to the layers; [on disk](#on-disk)
maps the paths above a slice.

| Today, under `core/ts/src/` | Target |
|---|---|
| `models/` | `shared/models`, with rules, sockets and the command declarations |
| `models/commands.ts` | commands declared in `shared/models`, with public, served and atomic |
| `api/` | `server/api`: commands, queries and importers, plural; plugs and view handles move to `client/api` |
| `app/`, `components/` | `client/api/views`, mounted by spec, and `client/components` |
| `handlers/`, `drivers/`, `hooks/` | `server/handlers`, `server/drivers/pg`, `client/hooks` |
| `server/drivers/pg`, its SQL | its guards compiled from rules and its folds now evolve |
| `feat.toml` | kept: a feat's category and requirements, as `app.toml` lists the feats |

### Checks without a tool

The checks labelled *no tool yet* above, and what could hold each:

| Check | Could be held by |
|---|---|
| Each pipeline run records the authority it used, beyond install by motion, which `circle.installs` already holds ([IV. Composition](#iv-composition)) | the notary |
| Saved work degrades | `cella test`, an end-to-end retirement |
| The Ref guideline, core admission, a plugin's promotion in its own commit | review only, by design |

## Open

Unplanned, and answered by no clause yet:

- **Declaring calls and keys for other modules**: how a slice marks the
  calls and keys other modules may use, how they are versioned with the
  module, and how the checker knows which module owns what.
- **Upgrades**: after launch migrations are append-only; how a module
  version declares what it migrates, and what a coop sees before its
  policy applies it.
- **Listing and vetting**: where modules are listed, and how a coop
  vets one before its motion.
- **Per-coop builds**: shells generated from each coop's modules mean
  a build per coop, which a signed native client has to accommodate.
- **Manifests**: whether an app's `app.toml` and a feat's `feat.toml`
  later become one `node.toml`.
- **Admission and shares**: admitting a member requires shares, so one
  command spans membership and capital, a graft joining them; an
  admission motion carries shares; an employment candidacy pledges
  shares.
- **Requirements**: which there are besides no invoicing without the
  books.
- **Bundles**: whether a category stays the install bundle, or bundles
  become separate lists.
- **Retiring a graft**: whether a coop can retire a graft whose feats
  are installed, as Odoo lets a link module be uninstalled on its own.
- **Policy**: whether it stays a core feat, or leaves core.
- **Names**: whether large grafts are named by their feats or by what
  they do, and whether a schema keeps its feat's name or gains its
  category as a prefix.
- **VAT**: whether `vat`, used only by bill and invoice, stays a core
  lib or becomes a feat.
- **Capital's grafts and account**: capital-surplus-transaction reads
  account-transaction and account-surplus, which only a graft joining
  account may do; keeping account means an account-capital pair, which
  names each member's capital account in the books, and account in
  capital's four larger grafts.
- **Bridges**: how a bridge declares a split weight, a weight column
  per link or a count-once flag; and how it is declared at all, since
  `cella registry` matches every plug before a build and names a
  bridge only once a slice declares one.
- **Saved dashboard views**: whether they are commands through the
  notary.
- **Circle templates**: a bundle a circle adopts, holding sheet schemas,
  views of standard feats and reports, and core's, since circles are.
- **Verifactu**: built for the pilot, with Spain, or after it; asked
  again until 2 Dec ([the question](../update/26-12-01-verifactu-for-the-pilot-is-still-not-decided-by-default-and-is-asked-again-until-2-dec.md)).
- **UI languages**: which come first. The markets put English and
  French first, then Spanish; for the Spanish fixture the locale study
  recommends English and Spanish, then Catalan and French.

Decided since, by default, and reversible until built:

- **State**: two writes are kept from clashing by a version check on
  append, the load unlocked; queries read SQL views through the
  drivers; a graft's decide is run by the feat's handler, calling it
  through a socket; row-level security, never TypeScript, decides who
  reads a row ([1 Dec](../update/26-12-01-expense-s-state-questions-are-settled-by-today-s-answers-and-its-second-stream-builds-once-the-first-lands.md)).
- **Currency** sits on the document, not in every value
  ([money](#money)).
- **Fixtures**: Lanterne stays French, and a second fixture coop proves
  Spain's data
  ([28 Nov](../update/26-11-28-lanterne-stays-french-and-a-second-fixture-coop-proves-spain-s-data.md)),
  under Spain's state law of cooperatives, Ley 27/1999
  ([29 Nov](../update/26-11-29-the-spanish-fixture-coop-is-under-spain-s-state-law-of-cooperatives.md)).

## The tree

The tree as it is today and as the checks read it; [on
disk](#on-disk) maps each path the axioms move.

```mermaid
flowchart BT
  core["apps/org/core: commands, circle, person, crypto, log, keystore, …"]
  membership["feats/membership"]
  motion["feats/motion"]
  graft["grafts/membership-motion"]
  root["apps/org/core/shells/web: the shell"]
  membership --> core
  motion --> core
  graft --> membership
  graft --> motion
  root --> graft
  root --> membership
  root --> motion
```

An app is a directory with an `app.toml`, its manifest, which names the
app, the rung it arrives at, the coop it installs for and its
jurisdiction, the feats it installs and the grafts joining them
([IV. Composition](#iv-composition)); a feat is a directory with a
`feat.toml` ([feat flags](#feat-flags)). Each is a node, and the checks,
`cella migrate`, the CLI and the devshell find an app by its `app.toml`
and a feat by its `feat.toml`, the repository's root by
`apps/org/app.toml` beside its `Cargo.toml`; `cella check feats`
refuses a `feat.toml` at an app's root. A node holds:

- `core/` — what the feat is, and the libraries its children and grafts
  build on, one package each (`core/libs/<lib>/ts`, `core/libs/<lib>/rs`). The app's
  core is its shared layer, of two kinds. Its **libraries** own no schema:
  `commands` (labels, permissions, outcomes), `crypto`, `log`, `keystore`,
  `guards` (the pure guard primitives), `body` (a record's free-form
  content as a Loro tree of blocks, and the block editor,
  [body](../../apps/org/core/libs/body/index.md)), `notary` (the `cella`
  Postgres extension over them), `db` (a command's transaction), `sign` (a device's
  signature on a command), `vat` (a document's lines, their amounts and
  VAT, which invoices and bills share), `pdf`, `ui` (the shell's tokens
  and components) and later `auth`. Its **core feats**, in its
  `feats/` (`core/feats/<feat>/`), each own a
  schema, as a feat does, and use only core's libraries and the notary:
  `circle` (the circles, their roles, tenures, seats and
  mandates, [circles are core](#circles-are-core)), `person` (the people,
  their devices, the keyring and the inbox, [people are
  core](#people-are-core)), `policy` (the register of the policies
  circles adopt by motion, [policies](#policies)) and `analytics` (the
  port reports are read through). Core feats that use one another are
  joined by **core grafts**, in `core/grafts/` ([core
  grafts](#core-grafts)). A leaf feat's core is all of it, so its
  folders are its layers: every feat holds its package at its own
  folder, its `package.json` beside its `feat.toml`, its code in
  `shared/`, `server/` and `client/`, its `_tests/` beside them and its
  SQL in its pg driver, `server/drivers/pg/`, with no `core/`; and so
  does every graft, core feat and core graft, at its own folder, with no
  `ts/` and no `sql/` ([laid out](#laid-out)).
- `feats/` — on an app, its feats, flat, each a node of the same shape
  that holds no `feats/` of its own.
- `grafts/` — the joins between the feats below it, at any depth, that no
  child of it holds all of ([where a graft sits](#where-a-graft-sits)).
- `plugins/` — on an app, the ties between two of its feats that hold no
  memory, placed as a graft is ([graft or plugin](#graft-or-plugin)).
- `core/shells/` — the node's root, which assembles it: its shells, one
  package each. Only a node that links its feats into a binary or a shell
  has one. Org's `core/shells/cli` is `cella`, the CLI that is the
  repository's one entry point for every development and production task
  ([the CLI](../../apps/org/core/shells/cli/index.md)); its
  `core/shells/web` is the web shell.

Every package is an ordinary package in its ecosystem: a library's or a
plugin's crate in `rs/` or npm package in `ts/`, one to a directory, and a
shell or a slice a crate or an npm package at its own directory. The
workspaces find them by glob (`apps/**/ts`, `apps/**/rs`,
`apps/**/feats/*` and `apps/**/grafts/*` for the slices, core's among
them, `apps/*/core/shells/*` for the shells,
`packages/*` for the brand, `apps/site` for the site and `apps/docs` for
the docs shell), so cargo, pnpm
and editors work unchanged.

Four packages stand outside the tree. The brand, `packages/brand`
(`@cella/brand`), is the house style the app, the docs shell and the site
all wear ([its doc](../../packages/brand/index.md)). It holds no feat,
writes no SQL and imports no framework; its tokens, fonts, mark and
wordmark are generated by `cella brand` from its `house.json` and
committed. The site, `apps/site` (`@cella/site`), is the landing site,
an Astro site that wears the brand ([its doc](../../apps/site/index.md));
it holds no feat and writes no SQL either, and depends only on the brand
and the diagrams ([their doc](../../packages/diagrams/index.md)) among the
repository's packages. The diagrams depend only on the brand. The docs
shell, `apps/docs` (`@cella/docs`), is cella's docs for the people who
use it, a Starlight site that wears the brand ([its
doc](../../apps/docs/index.md)); it holds no feat, writes no SQL, and
depends on the brand alone among the repository's packages.

## Feats

A feat is a collection of things and is named for the collection it holds:
`person`, `motion`, `invoice`. `account` holds the chart of accounts,
members' capital accounts, reserves and funds, and their periods and
balances; `transaction` holds the journal's entries, a collection in its own
right. A federation-facing name more specific than these may come later.

Every feat sits flat in its app's `feats/`, `apps/org/feats/<feat>/`,
and none nests in another: a feat imports only core, so it inherits no
other feat's code, and what two feats share is either core's or a
graft's. `cella check feats` refuses a feat inside another's `feats/`
and a feat's package depending on another feat's. A person is who someone is, their name,
their contact details and their devices, and is core ([people are
core](#people-are-core)); a membership and an employment are what they
may hold, each with its own days, `membership` and `employment` feats of
the app that each read the core person and neither knows the other, and
a person's roles are derived: a member is a person who holds a
membership, a worker one who holds an employment. An agent is a later
feat of the same shape. A contact, an organisation or a
person the coop deals with, is not one: most contacts are organisations,
so `contact` is a top-level feat of its own, and a person among them is
no person of the coop. What everything grafts onto belongs in the
parent's core, not in a feat.

A feat's name is unique in its app, at any depth, since it names its
schema and the grafts that join it; `cella check feats` refuses a second
one.

### Circles are core

Circles, roles, tenures and mandates are core, as groups are in standard
RBAC: every feat builds on them, so none is a feat of `feats/`.
`apps/org/core/feats/circle` is a core feat of org's core, with SQL, a shell
slice and commands of its own: the circles and their roles, the grantees, mandates and rights, and
the members of each circle and the tenures of each role, with the seats
read from them. Its tables are in the `circle` schema, which every feat's
and graft's SQL may reference as it references `cella.*`; its commands,
`circle:circle:create`, `circle:seat:add` and `circle:seat:remove` among them, are
named for it and declared in its `models/commands.ts` as a feat's are,
and any slice may guard them. It knows no feat, nor the people: who may
use a power, `circle_person.may`, and the authority every read asks
read the seats and the people both, so they are core's graft
`circle-person`'s, which joins them ([who may
act](../../apps/org/core/grafts/circle-person/index.md#who-may-act)).
Whether a seat counts on a day is core's too, asking what each kind of
person registers bars one: membership, that the assembly's seats are
its active members'. So no feat outside core holds the authority, and
removing one changes no other slice's authorization.
A feat that reads circles reads core, as the motion feat reads a
motion's circle and the meeting feat a meeting's, and a graft that
joined the circles to a feat dissolved into that feat or into the graft
of the feats it joined: no feat's graft joins `circle`. What joins the
circles to another core feat is a core graft, as `circle-policy` joins
them to the register ([core grafts](#core-grafts)).

Circles know no policy. A mandate, a right, open books' disclosure
values, the publication and the coop's particulars are each copied from a policy as it is
adopted, and the circles keep them in their own tables by the policy's
id; what reads the policy is the core graft joining the circles to the
register, `circle-policy` ([core grafts](#core-grafts)).

### People are core

People are core as circles are: every feat comes to name them, as a
comment's author, a mention, a task's assignee or an expense's claimant,
so none holds them. `apps/org/core/feats/person` is a core feat of org's core
with SQL, a shell slice and commands of its own: the people, their
devices and the keyring that checks every signature, the rights
registry, and the inbox, what waits on the acting person. Its tables are
in the `person` schema, which every feat's and graft's SQL may reference
as it references `circle.*`, a foreign key into `person.person` among
them; its commands are named for it and declared in its
`models/commands.ts`. It knows no feat: membership, employment and contact are
feats of the app whose rows name a core person, as a feat's rows name a
circle, and membership and employment each register the right their
people hold
([person](../../apps/org/core/feats/person/index.md)). No graft joins
`person`, and `cella check feats` refuses one that does
(`tools/_tests/tree.test.mjs`); what joins the people to the circles
is core's graft `circle-person` ([core grafts](#core-grafts)).

The notary is not a feat but a layer under every feat: the `cella`
Postgres extension, a package of org's core (`apps/org/core/notary/rs`),
which every feat's SQL calls and every write passes through. It holds no
collection and has no writes of its own. Moving a scope's notary is moving
its database to another host, which arrives at rung 6
([ratchet](ratchet.md)).

### Core grafts

A core feat, in its core's `feats/`, uses only its core's libraries,
the notary among them, and its ancestors' cores, never another core feat
nor a core graft: core feats sit side by side, as a node's feats do, and what joins two of them is a **core graft**, in its core's
`grafts/` (`apps/org/core/grafts/<graft>/sql`, `…/ts`). It is named by
the core feats it joins, hyphenated in alphabetical order, and owns the
schema named for it, as any graft does. It reads, in code and in SQL,
the core feats it joins and its core's libraries; it writes only its own
schema, and changes a core feat by calling that feat's published write.
Since it is core, every feat and graft below may build on it as on
core's feats. A core library builds on no core feat, so none routes one
core feat to another. Core feats are not ordered among themselves, since
none reads another: core migrates the notary first, then its core feats
in any order, then its grafts, lowest order first
([migrations](#migrations)).

`cella check feats` holds a core to it, the core feats' packages, SQL and
slices alike. A core feat is a package in its core's `feats/`, its SQL
beside it, and a core library one in `core/libs/<lib>/`, the notary, in
`core/notary/`, among them with its SQL. `tools/feat-check.mjs` refuses
a package under a node's `core/` outside its `feats/`, `grafts/`,
`libs/`, `notary/`, `registry/` and `shells/`, a core feat's package
or a core library's depending on a core feat's or a core graft's, a core
library's depending on a feat of its app, a core graft's depending on
a core feat it does not join, and a core feat's or a core graft's
package that is not laid out ([laid out](#laid-out)) (`tools/_tests/tree.test.mjs`);
`tools/sql-check.mjs` refuses a core feat's SQL that names another core
feat's schema, whatever its package depends on, and a core graft's that
names a core feat it does not join (`tools/_tests/core.test.mjs`); and
the shell's registry refuses, as the shell loads, a core feat's slice
extending another core feat's collections, which only a core graft
joining both may (`apps/org/core/shells/web/src/lib/server/slices.ts`).

Org's core holds two. `circle-policy`
([its doc](../../apps/org/core/grafts/circle-policy/index.md)), joining
the circles to the register. It reads a policy's values from the
register and issues them by the circles' writes as the policy is
adopted (`circle.issue`, `circle.give`, `circle.disclose`,
`circle.publish`) and as it ends or is replaced (`circle.withdraw`), and
folds them; judges a policy's values sound for its kind
(`circle_policy.mandate_flaw` and the rest); holds the guards the motion
feat attaches to a policy's adoption and end (`circle_policy.grants`,
`circle_policy.revokes`, `circle_policy.sovereign`); puts the register's
tables under the circles' row-level policies, which the register,
knowing no circle, cannot; quotes a policy's wording to whoever may read
it (`circle_policy.says`); and gives a mandate's page its policy's
sentence and the motion that adopted it. And `circle-person`
([its doc](../../apps/org/core/grafts/circle-person/index.md)), joining
the circles to the people: it binds each person's and each device's
`circle` to its owning circle, a foreign key into `circle.circle` and
the assembly by default, and puts the people's tables under the
circles' row-level policies, which the people, knowing no circle,
cannot. And it holds **who may act**: whether a seat counts on a day
(`circle_person.counts`, asking what each kind of person registers by
`circle_person.register_standing`), the mandates a person holds by
their seats and the rights they hold as a person (`circle_person.holds`,
`circle_person.rights`), the authority every read asks
(`circle_person.may`, `circle_person.covered`, registered in
`cella.authority`), and the guard on every op with a power
(`circle_person.empowered`). A core graft joining the circles alters a
table of a core feat it joins only so, and `tools/sql-check.mjs`
refuses any other alteration (`tools/_tests/core.test.mjs`).

### References

A **Ref** is a typed pointer to a record of any feat: its kind, the
collection it is a row of, and its id, written `<kind>/<id>` as the
record's address is, `tasks/t-3`. A feat that stores a generic Ref, a
record that is "about", "against" or "from" another, needs no link
table and no graft to the feat it points at, so a plugin can build on
it. **Core keeps a reference index**, one row per stored Ref, from, to,
role and the entry that stored it (`cella.ref`), beside the notary in
org's core SQL ([the notary](../../apps/org/core/notary/index.md#references)).
It is written by the log, never by a handler: an entry whose logged
payload, or an applied item of its call ([plural calls](#plural-calls)),
carries `refs`, a list of `{ "from": "<kind>/<id>", "role":
"<role>", "to": ["<kind>/<id>", …] }`, each the whole set of that
record's Refs in that role, replaces the index's rows for each record
and role it names as the entry is appended, keeping the entry that first
stored a Ref that stays, so a command stores its Refs by saying them in
its payload, and an empty `to` drops them; a call's items restate
theirs one by one, in the call's order, and a refused item none. The index is no state table:
the log alone makes it, so a fold, copying the log into a fresh
database, makes it again, entry for entry.

A record carried in by the founding enters the index with the founding:
its entry states, as its `refs`, the Refs of the records it carries in,
read from the rows it carries (`cella.carried_refs`), so the records
they point at show it in their Linked from from the start, as the motion
Lanterne's rate card embeds does. A slice declaring a role says how a
carried record's Refs in it are read from those rows, by a function
declared IMMUTABLE in its own schema (`cella.lets_ref`'s `carried`), reading what
its row keeps, as a document keeps its draft's embeds. The log's trigger
runs it as its superuser owner, so it is `LANGUAGE sql` with a `BEGIN
ATOMIC` body, its references bound as it is created: its own body runs
no dynamic SQL and what it calls is fixed when it is made, and
`cella.lets_ref` refuses any
other. The founding stores
Refs in a role declared by a slice whose rows it carries, only those
its rows hold as that slice reads them, and a fold, copying its entry,
makes them again.

- *enforced* (the index at run time; `cella test e2e refs`): **Refs are
  declared.** A slice declares each kind of record it keeps
  (`cella.lets_refer(kind, owner)`) and each role a record of a kind
  stores Refs in, with the words the record they point at shows it by
  (`cella.lets_ref(kind, role, label, owner[, carried])`), from its migration; an
  entry storing a Ref from a record whose kind and role no slice
  declares, or to a kind none keeps, is refused, naming the Ref and the
  declaration that would allow it, and the write with it. **A slice
  stores only its own Refs**: a kind or a role is declared once, by one
  slice, another's declaration refused and `sql-check` holding the
  owner a migration names to itself; and an entry storing a Ref in a
  role is refused unless a slice whose write the entry carries declared
  it, the op's own or one registering its fold, as a graft extending
  the op does, or one of them joins the slice that did, as a graft
  running a feat's published write in its own, or, for the founding,
  a slice whose rows it carries, and then only the Refs those rows hold
  as that slice reads them (`cella.carried_refs`), which the index
  derives again from the rows the founding carries.
- *enforced* (`cella test e2e refs`): **A Ref resolves as the viewer.**
  The app reads the index only through `cella.linking(kind, id)`, the
  Refs to one record, and the web shell resolves each through its
  collection's own read of one item, as the reader: a record they read
  shows by its title and links to its page, and one they do not shows
  as restricted, by its role alone, never its id, its kind or its
  title.

Every record's overview ends its panels with **Linked from**, the
records whose Refs point at it, each by its collection's icon and
title and, quiet, what it is to this one, its role's words; a list
longer than seven shows its first five. A record nothing links to shows
no Linked from ([panels](../../apps/org/core/libs/ui/index.md#panels)).

A graft's link resolves as a Ref does
([permission propagation](#permission-propagation)): it shows to whoever reads one of its
ends, and an end they cannot read shows as Restricted, by its role
alone, never its id, its kind or its title. Core reads it so, as
`cella.linking` reads the index, through `circle.linked`, which reads by a function that runs as its
owner, whose owner reads each end under that end's own row-level
policies as the reader
([reading](../../apps/org/core/feats/circle/index.md#reading)); a project's
tasks and the work, governance and posting grafts' reads read their
links through it. A link whose record moves to another circle
stands, and each read of it is judged again as its reader
(*enforced*: `circle.linked`, `circle_person.empowered`).

## What may depend on what

| A package in | may depend on |
|---|---|
| a core library | the other libraries of its core; its ancestors' cores; never a feat, a core feat or a core graft |
| a core feat | its core's libraries, the notary among them; its ancestors' cores; never another core feat nor a core graft ([core grafts](#core-grafts)) |
| a core graft | its core's libraries; the core feats it joins; its ancestors' cores |
| a feat's core | the other packages of its own core; its app's core, its libraries, core feats and core grafts, and so org's circles and people; never another feat |
| a graft | the cores of the feats it joins and of their ancestors, its node's among them; the grafts of its app that join a proper subset of its feats, found by name ([graft order](#graft-order)) |
| a node's root, its shells in `core/shells/` | its own and its ancestors' cores, the cores and roots of the feats below it, the grafts at or below it; a shell, the other shells of its node, as the cli shell starts the analytics shell |
| the brand, `packages/brand` | no package of the repository; and any package may depend on it |
| the diagrams, `packages/diagrams` | the brand alone; and only the site depends on them |
| the site, `apps/site` | the brand and the diagrams; and no package depends on it |
| the docs shell, `apps/docs` | the brand alone; and no package depends on it |

Nothing is ambient: no global module, no library outside the tree but the
brand, which depends on nothing in it, and the diagrams, which depend on
the brand alone; no re-export that reaches around it, which
`cella check feats` refuses ([III. Layering](#iii-layering)). Third-party crates and npm packages are the only other dependencies
from outside. When two apps need the same library, the
repository's root becomes the top node and the library moves into its core.

Architecture rules are enforced by tooling wherever a tool can see them.
`tools/feat-check.mjs` (`cella check feats`) reads each `package.json` and
`cargo metadata`, the manifests cargo and pnpm read, and not the lockfile.
It places each package by its path and refuses any other edge, as the
table above gives them: the brand, `packages/brand`, sits outside the
tree, may be depended on by any, and depends on no package of the
repository; the diagrams, `packages/diagrams`, sit outside it too,
depend on the brand alone, and only the site depends on them; the site,
`apps/site`, sits outside it as well, depends on the brand and the
diagrams alone, and no package depends on it; and the docs shell,
`apps/docs`, sits outside it as the site does and depends on the brand
alone. It also
checks that every graft is declared by a feat it joins, that its name is
in order, that every feat it names is below its node and that no child of
its node holds them all, that it joins no feat with one nested in it, that
a feat's name is unique in its app, that a package's relative imports stay
inside it, that its exports' targets sit in the layers they name, that no
module re-exports another package of the tree, that only a node's root
imports a slice's `./app`, and that a feat's or graft's commands are named for it and
declared in its `models/commands.ts` alone. Through
`tools/sql-check.mjs` it checks every SQL file (see [SQL](#sql)), and
through `tools/powers.mjs` that the power each command's label names in
`commands.ts` is the one its SQL registers in `cella.power`, and that an
command with no power declares a check its SQL backs
([commands](#commands)), and
through `tools/writes.mjs` that no feat or graft writes a table it does
not own, with no exceptions ([writes stay
home](#writes-stay-home)). It places a node's core packages too, and
refuses a core feat's depending on another core feat
([core grafts](#core-grafts)).
`cella test tools` holds their negative tests. [Enforcement](enforcement.md)
lists every rule with the check that refuses it and its negative test,
or says that no tool can see it, as the section stating it says too.

### Removing a feat

Every feat outside core can be removed, and removing one removes exactly
the grafts that join it and what it registers: its schema and rows, its
collections and what it adds to others', its reactions, importers and
invitations, and the rights, powers and folds its SQL registers, each in
its own package and its own pg driver. Nothing below it names it: core
depends on no feat, in code or in SQL, and stands with nothing a feat
registers; the shell imports the slices above core only in its
composition root's `feats/` modules ([the shell](#the-shell)); and no
other feat depends on it, but the grafts that join it ([what may depend
on what](#what-may-depend-on-what)).

Removing every one at once is the case that proves it, and it is
enforced. `cella check pruned` copies the app with every feat and graft
left out, the shell's composition root above core emptied and every
manifest's dependency on them dropped (`tools/prune.mjs`), refusing a
package it keeps whose source still imports one, then installs,
svelte-checks and builds that tree. `cella test pruned` migrates a fresh
database with that tree's migrate, which finds core's SQL alone, enrols
one person and their device below the notary, since a scope's founding
is a graft's write, starts the built server and signs in by the device's
answer to its challenge, and the Inbox, the people and the circles must
answer (`tools/pruned.mjs`). A core package or the shell that depends on
a slice above core, by an import, in SQL, or by a registration or an
effect only a feat makes, fails one or the other; `tools/_tests/prune.test.mjs`
holds the negative tests, a core package and the shell each importing a
feat.

Each feat also stands on core alone, the case that proves it imports
no other feat and no graft. `cella check pruned` then prunes the app
once for each feat, keeping that feat and leaving out every other and
every graft (`tools/prune.mjs --keep <feat>`), refusing the feat's
package where it still imports one. A tree kept is installed as a coop
installing exactly what it keeps would install it: its `app.toml` names
only the feats and grafts kept, its composition root above core mounts
what the registry installs and nothing of its own, since the root's own
joins feats a kept tree may lack, and `cella registry` writes its
registry from that `app.toml`. The check then installs the tree and
svelte-checks its shell, whose `tsconfig.json` takes in every package's
sources, so the feat's code is type-checked against core and nothing
else; four feats at a time. `prune.test.mjs` holds its negative test, a
feat kept alone that imports another feat and a graft.

Each graft and plugin, a joint, is tested so with exactly its feats
installed, and run as well. The app is pruned once for each joint,
keeping it, the feats it joins, named by its name, and every graft and
plugin joining some of those feats, as an install of exactly them
carries them, with the barrels of `@cella/plugin` those plugins need,
and leaving out every other feat, graft and plugin (`tools/prune.mjs
--keep <joint>`). `cella check pruned` refuses a kept package that
still imports one left out, then composes, installs and svelte-checks
that tree, so the joint's code is type-checked against core and its
feats and nothing else; four joints at a time. `cella check --since
<rev>` type-checks only the feats' and joints' trees the diff from
`<rev>` reaches: a tree where the diff touches a slice it keeps, every
one where it touches a file outside a slice's package that a pruned
tree reads, as the app's core, the shell, the pruning's tools or a
lockfile, and none where it touches only docs, records or the site,
each printed with why it is checked or left out; so a change in one
feat type-checks that feat alone and the joints keeping it, while core
alone is built whatever the diff. `cella test pruned`,
after core alone, builds each joint's tree as `cella build` builds the
whole, migrates a fresh database, `cella_pruned_<n>`, with that tree's
migrate, which finds core's SQL and the kept slices' alone, then serves
the built server on it and signs in as core alone's run does
(`tools/pruned.mjs`), six joints at a time, each database and tree
removed after; a joint whose build, migration or sign-in needs a feat it
does not join fails, the output of the step that failed under its name.
For the app's 42 grafts and its plugin the check adds about two
minutes to `cella check`, beside the feats' one, and the run about four
minutes to `cella test pruned`, each joint's migration one at a time,
since two at once collide on the cluster's roles. Under `--since <rev>`, as a gates run's `cella test` runs, it serves only the joints whose trees keep a slice the diff touches, by the same reach, and core alone only where the diff touches a file outside a slice's package that its tree reads, so a change in one feat serves the joints keeping it; the whole suite, `cella-test-all` over main and before a deploy, serves every one. A graft's SQL is tested on its own too: `cella
test slice` migrates every graft that holds SQL, one with no test file
and no contract among them, on a database of the app's core and its part
of the tree alone, its feats, its lower-order grafts and itself, where
SQL reaching a feat it does not join fails to migrate; a plugin holds no
SQL. `prune.test.mjs` holds the negative tests of the pruning, a graft
kept with its feats that imports a feat it does not join, and a tree
kept whose `app.toml` and composition root name exactly what it kept;
`tools/_tests/pruned.test.mjs` those of the sign-in every pruned tree
gets, a built server that exits before it answers, refuses the sign-in
or fails a page, each failing and saying which.

## Where a graft sits

A graft owns a relationship between feats: its model, its junction table
with keys into each, and the handlers that react on either side. It is
named by the feats it joins, hyphenated in alphabetical order
(`membership-motion`), so a feat's name has no hyphen. Most grafts join two
feats; a graft may join more where the relationship needs it, but avoid it
where two-way grafts will do. The feat that extends the others declares it
in its `feat.toml`. A graft has no pages of its own.

A graft sits at the lowest node that holds every feat it joins: with
every feat flat in its app's `feats/`, that is the app's `grafts/`. A
graft joining two of org's feats sits in `apps/org/grafts/`, as
`membership-motion` joins `motion` and `membership`, and as
`employment-membership`, a worker's candidacy for membership, joins
`employment` and `membership`. No graft joins a core feat, which every slice reads already:
`membership-motion` reads the member's name from core's `person`, as it
reads their seats from core's `circle`.

No foreign key crosses a feat boundary. A feat handles an unlinked entity
gracefully: an invoice without a contact is unbilled, not invalid. The graft
adds the link.

A graft may also own commands on the relationship it holds, such as who
holds a seat: its permission is `<graft>:<entity>:<verb>`, served as
`POST /api/<graft>/<verb>`, the same pattern as a feat's.

### Graft order

A graft's order is the number of feats it joins. A graft that joins N
feats may read, in code and in SQL, the feats it joins, the cores below
them, and the grafts of its app that join a proper subset of its feats,
as `employment-membership-motion` reads `person`'s
`employment-membership`. A graft's feats are read from its name, so the
checks and `cella migrate` find its smaller grafts by name wherever they
sit, never by the folder holding them: placement puts each at or below
the larger's node today, and the tree moving them changes no graft's
reach.
Nothing else: no graft of equal or higher order, and no graft that joins a
feat it does not. Of the feats it joins and of its smaller grafts, a
graft, a core graft among them, imports only their contract, what
their package exports but its app, `./models`, `./api` and `./bindings`,
or a library-shaped core feat's `.`: never a slice's `./app`, which
only a shell imports, nor a path past those; `cella check feats`
refuses any other import, as `tree.test.mjs` holds. Relationships compose upward, so a higher graft builds on
lower ones and no lower graft ever depends on one above it. Migrations run
a node's grafts lowest order first, after every node below it, so a lower
graft at a nested node is in before the graft above that reads it.

A relationship that needs another graft's data therefore lives in the
graft that joins all the feats involved. A motion's roll needs seats
and whether each counts, both core's, and the motion, so it is the
motion feat's, and so is everything that counts the roll: no graft
computes it. A lower graft that needs what a
higher one decides declares it through a feat they share: a graft that
cites a motion lists its command in `motion.cites`, and the graft that
counts the roll attaches its guard to every command listed, so neither reads the
other.

### Writes stay home

A feat's rows change only through its own code: its handlers, and its
SQL on its own tables. A graft reads the feats it joins and its
lower-order grafts, and writes only its own schema. It changes a feat
only by calling that feat's published write from its handler, inside
the one `write`, as `invoice-transaction` calls `record()` from
`@cella/org-transaction/api`. It reacts to a feat's write through its
server slice's `on`, inside that write's transaction, and it refuses a feat's command by a guard
on it in `cella.guard`, which the notary runs. It never uses a
trigger on the feat's table for either. What a graft would only copy
from a feat's row it reads by a view in its own schema, as
`document_motion.adoption` reads what each command to adopt names. A nested feat changes its
parent's rows the same way, through the parent's write. No SQL of a
feat or a graft inserts, updates, deletes, merges or truncates a table
outside its own schema, or makes a trigger on one; it writes `cella.*`
only to register ([SQL](#sql)). A node's core library is held to the
same: its code changes only its own schema's rows, never another core
library's, and it writes `cella.*` only to register. The notary alone
writes the log, and `write` in `@cella/org-db` alone calls it to:
`cella.begin`, `cella.rehearse`, `cella.submit` and `cella.follow`.

What follows a passed motion is its carried commands, never a trigger.
Each is its owner's published command, run in the close's transaction as
an effect citing the close and the command's number, its actor whoever
closed the motion, and judged by its own guards: `membership-motion` carries out a suspension or an
exclusion through the membership feat's, and the graft that knows what
follows an admission or an exit reacts to it through `on`.
`account-membership` freezes a departed member's capital accounts
through the account feat's `freeze`; `account-membership-transaction`
subscribes a member admitted, their account opened by the account
feat's `holding` and their shares called through `record()`, an effect
the admission requires, and withdraws a departed associate's capital. A member who withdraws by
their own right cites no motion: what follows their withdrawal is
signed by them and is theirs by the same right, so the account feat
publishes its freeze and its capital's withdrawal twice, once citing
the motion that excluded a member and once as the member's own
(`account:own:freeze`, `account:own:withdraw`). A distribution approved citing
the assembly's motion is followed the same way: `returns-transaction`
posts it through `distribute`, and
`account-membership-returns-transaction` credits each associate the
shares their part buys through `employ`, posted through `record()` and
added to what they hold by the membership feat's `crediting`, each an
effect of the approval, its actor whoever signed it. `write` runs the
reactions to each write a reaction makes in the same transaction, five
deep at most, so a close carries an exit and the exit its freeze and
withdrawal, and an approval its posting and the posting its credits,
each an effect citing what it follows (`cella.follow`), and the member
signs only the decision. Each effect runs in a savepoint: a refused one
is rolled back and recorded as forgone, and the close and every other
effect stand ([trust](trust.md#three-kinds-of-action)). An effect its
cause requires, refused, forgoes its cause with it, each recorded with
its reason, as a refused subscription forgoes the admission it follows
([required effects](../../apps/org/core/notary/index.md#required-effects)).
The whole commits or none of it does, so nothing is left half done and
nothing waits to be retried. The slice that carries or reacts registers
each op it lets follow another in `cella.follows`, from its migration,
as it registers its guards, and marks it `required` where its cause
stands only with it.

A feat that keeps a register its extenders fill owns it the same way.
The extenders register through a function the feat publishes, and that
function, the feat's own code, writes the row: a graft's migration calls
it and never inserts the row itself. `membership-motion` registers
`admit`, a command a motion can carry, with the command that carries it
out, by `motion.register_carries`, and its admission's command, which
cites the motion that passed, with the power its collective mandate
grants, by `motion.register_cite`. The register is how the feat finds
what its extenders bring, and it knows none of them by name. A guard
that covers every command listed is registered by
`motion.register_cite_guard`, which attaches it to every command listed
so far, and `motion.register_cite` attaches each guard so registered to
the command it lists, whichever migrated first, so no graft puts a
trigger on the register: the motion feat's own, that the motion
passed on its roll and that the motion's circle holds a collective
mandate for the command's power. The journal's line
and entry checks are registered the same way: `account-transaction`
registers that a line's account exists by
`transaction.register_line_check`, and that its entry's period is open
by `transaction.register_entry_check`, judged on the entry's own row,
and the transaction feat's own triggers run every check registered
before each line and each entry is inserted, so no graft puts a
trigger on the journal. `cella check feats` reads each
call's literal command and power as it reads a literal row. A register
holds each function as a `regprocedure`, its name and its arguments'
types, and calls it by its schema-qualified name with each argument
cast to the type it was registered with, so a function overloaded
under its name runs the overload registered and never another: the
journal's line and entry checks, returns' divisions, a payslip posting's
withholdings, the rights and the notary's authority are all called so.

`cella check feats` checks this. `tools/sql-check.mjs` collects every
such write and trigger that the owner's migrations leave standing. A
later file that drops the trigger, or drops or replaces the function,
takes it away, and a slice may drop its own trigger on another's table.
It collects a core library's the same way, the notary's aside.
`tools/writes.mjs` reads each feat's, graft's and core library's
TypeScript, its tests aside, as Postgres would: every string and template literal that holds
SQL is parsed with libpg_query, as `sql-check.mjs` parses migrations,
each interpolation standing in as a parameter and literals joined by
`+` read as one, and every statement that writes a table outside its
schema, by `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `TRUNCATE` or
`COPY ... FROM`, or puts a trigger on one, is found whatever its
spelling: in capitals or not, its names quoted or not, inside a
`WITH`. A literal that does not parse whole, as one whose `SET`,
`VALUES` or column list is interpolated, is not passed: it is read
token by token with Postgres's scanner, and a write verb followed by a
qualified target is found there just the same. A write or a trigger
on a table of `cella.*` is found the same way in every package but the
notary's, since a slice and a core library register there from their
migrations alone, and so is a call of `cella.begin`, `cella.rehearse`, `cella.submit` or
`cella.follow` in every package but `@cella/org-db`, read from the
literal's parse tree, or its tokens where it does not parse whole, so
the name in prose or a message is no call. The shell's TypeScript,
`@cella/org`'s `src`, is read the same way: the shell owns no schema
and writes no SQL, so every write and trigger found there is refused,
of a slice's table or of `cella.*`, and so is every call of the
notary's functions; its tests aside, as every package's are, and its
`_e2e` scenarios, which write as a superuser to prove a refusal. A
negative test in `tools/_tests/writes.test.mjs` puts a `cella.submit`
and an `INSERT INTO cella.entry` in the shell's `src` and sees each
refused. The check refuses every such write, trigger and call; there are no exceptions, the last of those
that predated the rule having moved to their owners' registers and
published writes. A write no tool can see is left to review: SQL built
at run time (`EXECUTE`, or a statement whose verb or table is itself
an interpolation or a variable), and a target named without its
schema, which the connection's search path resolves.

### Reading

Reading follows the mandates ([SQL](#sql)), and every table a slice
makes is held to it by tooling, never by hand:

- **Every table is under row-level security, enabled and forced, as it
  is made.** Core's circles do it (`circle.scoped`): a table that names
  its owning circle takes the policy `circle`; a registry, which names
  none and holds the same rows in every scope, takes `registry`, which
  every reader reads; a graft's link table, which names none and
  declares its ends, takes `ends`, which reads a row where every end
  reads ([link tables](#link-tables)); the guards role reads the whole
  of each. A slice never disables nor unforces it.
- **Only a write the notary began, its signature checked, reads as
  writing.** `cella.writing()`, which a write's transaction reads the
  whole state by, is the notary's own begun state: true only inside a
  transaction `cella.begin` opened after checking the write's signature
  and that its nonce was never counted, its device a current key of the
  actor as the keyring holds it then, and only until that transaction
  commits or rolls back, a savepoint rolled back past the begin taking it
  with it. `begin` refuses a device the keyring does not hold, but for an
  op whose slice lists it as enrolling the device that signs it
  (`cella.lets_enrol`), as membership's invitation take-up, which begins
  and reads as its reader to its end, `submit` asking the keyring after
  its state; on an empty log, where the founding enrols its signer's
  device in its own state and nothing is yet written, no keyring is
  asked and a write reads as a write's. It is
  never read from a setting the app's role can set: `cella.writing` is a
  superuser's, which the slice tests set to read as a write's below the
  notary, as they set `cella.unbound` to write below it, and the app's
  role setting it is refused. A dry run, which no one signs, opens with
  `cella.rehearse`, which lets its state be written and rolled back and
  reads as its reader ([trust](trust.md#one-server)).
- **Every policy a slice makes that reads is of a known pattern.** A
  permissive policy for `SELECT` or `ALL`, but the guards role's, is an
  OR of terms that each open no more than a mandate, the reader's own
  row or a graft's reach does: a write's transaction, `(SELECT
  cella.sees('<feat>'))`, or on a secret ballot `(SELECT
  cella.writing())`; the circles a power its feats name covers,
  `circle = ANY ((SELECT cella.circles('<feat>'))::text[])`, or those
  the reader reads in, `circle.reads('{<feat>}')`; the reader's own row,
  `<column> = cella.reader()` or `cella.reader() IN (<column>, …)`; a
  graft's reach, `cella.reaches('<feat>', <column>)`, or the same reach
  as a set, asked once per query, `<column> = ANY ((SELECT
  cella.reached('<feat>'))::text[])`; or a row of a
  table of its own, `EXISTS (SELECT FROM <its table> t WHERE t.<column>
  = <this table>.<column> …)`, read under that table's policy, as a
  journal entry reads wherever one of its lines does. That subquery
  reads at least one table of the slice's own that is not a registry,
  since every reader reads a registry, and nothing else, and a conjunct
  of its WHERE equates a column of one of them to a column of the row
  the policy guards, qualified by that table's name: an `EXISTS`
  reading no table, as `EXISTS (SELECT 1)`, or one tied to no column of
  the guarded row is true of every row, and reads by no known pattern.
  Each `<feat>` is the slice's own or, a graft's, a feat it joins,
  and an AND reads no more than any of its parts, so it is known where
  one part is. The personal row's pattern ([SQL](#sql)) is the commonest.
  A table that drops `circle` reads by a policy of its own.
- **A policy that opens rows to every reader is declared,** commented
  `'shared: why'`, as the keyring's is: a device's key checks a
  signature before anyone reads, so `person.device` is every reader's.
- **Core's structure is its members'.** Core's circles, roles,
  mandates, rights, members and tenures and the register of policies
  are under row-level security, enabled and forced, by core's own
  policies: a member of the scope, whom the root circle counts among
  its members on the verdict date, reads every row, and a signed-in non-member reads no
  private structure, not even their own seats, the circles and roles
  those name or the mandates on those roles
  ([circle](../../apps/org/core/feats/circle/index.md#who-reads-the-structure)),
  and the parts of it the coop publishes by a rule of the assembly,
  as open books' values are set: its circles, roles, mandates, seats or
  register, which core copies into its own rows at adoption and its
  policies read by a function, never the rule's wording
  ([what the coop publishes](../../apps/org/core/feats/circle/index.md#what-the-coop-publishes)).
  A slice's policy, view or invoker function that reads core reads it
  as its reader; a guard reads it whole, as the guards role, and so
  does a write's transaction. What a reader needs of core before a
  write, as a candidate the assembly they apply to, core gives through
  a function of its own, never by a wider policy, and the authority
  reads the mandates as its owner.
- **A `SECURITY DEFINER` function that returns rows is declared,** or
  reads as its invoker. One that returns a table, a set, a record or a
  composite reads as its owner, past every policy, so its comment says
  who it is for, in the form a view's does: `'audience: shared by
  <columns>: why'`, the columns its rows are grouped by, or `'audience:
  shared: why'`. A declared one keeps the shared-total rules in one of
  two ways. It **sums**: what it returns shows, outside a sum or a
  count, no column that says whose a row is nor one that is personal,
  and groups by none, each column it names one it returns or takes, as
  the federation's figures of a distributed year are the coop's. Or it
  **filters**: a share that needs the whole to divide, or a figure of
  one record, keeps only the rows its reader may read by its query's own
  test, of the known pattern above, as `payslip_returns.division`
  keeps a worker's part for the worker, their circle's readers and a
  write. In a definer function `cella.sees` answers for the owner, a
  superuser, and a table of its own reads past its policy, so its test
  reads `(SELECT circle.whole())` in their place, which asks the
  role the session set, or else its login. A function its caller reaches only by a secret it
  holds, before anyone is signed in, is `'audience: keyed by <argument>:
  why'`, and matches its rows by that argument's digest, as an
  invitation's link does: each arm of its query compares, in its
  `WHERE`, a column of a table it reads with `sha256(<argument>)`, so
  a row answers only the secret whose digest it holds; a digest
  compared with itself, with another expression or with another
  argument's matches no row by its own and returns them all. Each
  relation whose columns an arm shows is the one whose column it
  compares with the digest, or is joined to that one by an equality
  of their columns in its `WHERE` or its `ON`: a relation read beside
  the keyed one and joined to it by nothing, as a second copy of the
  same table in a cross join, answers every row it holds to whoever
  holds one secret. A comparison or an equality keys and joins only
  the relations whose rows it narrows: a `WHERE` its own query's,
  never the arm's from inside a scalar subquery, and a left or right
  join's `ON` only its nullable side's, never the side it keeps whole.
  An equality joins as many rows as share the keyed row's value, so
  whoever holds the secret reads every row it reaches by that column,
  as all of a circle's rows by `circle`: the check holds that every
  relation shown is joined, and review holds that the column joining it
  reaches only what the secret grants. What an arm keys and shows is a
  table it reads itself, never a subquery in its `FROM`, a `WITH` query or a view,
  which may mix its rows before the digest is compared, by a cross
  join, a sum or a window inside it; and a scalar subquery it shows
  reads only tables tied the same way, by its own `WHERE`, to the
  keyed one. A definer function that returns a scalar, as
  a capital account's `holds` does, says no more than whether and takes
  no declaration; a guard is never a definer ([trust](trust.md#guards)).

`cella check feats` refuses each statically: `tools/sql-check.mjs`
reads every policy a slice's migrations leave standing, and refuses a
table that disables or unforces row-level security, one that drops
`circle` for no policy of its own, and a policy of no known pattern not
declared shared; and a definer function that returns rows and is not
declared, one declared shared that neither sums nor filters, and one
declared keyed that compares no column of its rows with its argument's
digest, or that shows a column of a relation its digest's comparison
does not key, by itself or by an equality joining it to the keyed one
in a test that narrows its rows, or that keys or shows one that is a
query and not a table (its negative tests read a cross join of the
keyed table with itself, in the arm, in a subquery, a `WITH` query and
a view, and in a scalar subquery it shows, and one keyed only by a
scalar subquery's tie or an outer join's `ON`); and
a view a slice's migrations leave reading as its owner that is not
declared shared, or one declared shared that neither sums by the
columns it names, and by none that says whose a row is, nor filters
its rows by its reader's test (`unshared`). What a declared share
shows, a view's or a definer function's, the check reads through the
query that makes it: a `*` shows every column of what it reads, and a
column of a `WITH` query or of a subquery in its `FROM` shows the
columns that query shows, down to the tables they come from, so a
column that says whose a row is or is personal is refused behind a
`*` or a `WITH` as it is where it is named.
`cella migrate` reads the database it migrated and
fails a run that leaves a slice's table, or core's circles' or register's, not enabled and forced, or with
no policy the app role reads it by (`circle.unsecured`). And `cella test
e2e denial` reads every feat and graft, and core's structure, as no one, generated for each
with no file of its own ([tests](#tests)): what the check reads in the
SQL, it proves on rows.

Forcing binds a table's owner only when the owner is no superuser:
Postgres exempts a superuser from every row-level policy, forced or not,
and the migrations run as the cluster's superuser, which owns every
table, view and function they make. So a view that reads as its owner
and a `SECURITY DEFINER` function read every row, past these policies:
they are the owner-rights paths, each declared or reading as its reader
([trust](trust.md#current-limits)).

What no tool checks, and review does: that a declared share's why is
true, a definer function's as a view's; that the powers a feat names in `cella.reading`, which its
policies ask through `cella.circles`, are the ones that should read its
rows; that a graft's `cella.reach` opens no more than it says, and that
its `keys` give the keys its `fn` answers true for, as
`account_transaction.holds` reads `held` so they cannot differ; SQL built
at run time; and a server that reads past the port, since the host sets
the reader ([trust](trust.md#current-limits)).

A graft reads the feats it joins only through their published queries,
views or functions, which read as their reader, never their tables,
itself or through a function of the feat's that reads them, in its
migrations and in the SQL its server TypeScript sends alike, and a
guard that must
judge the whole reads a feat's guard query, which only `cella_guards`
may read (*enforced*, with no exception,
[permission propagation](#permission-propagation)), so a graft's query shows each end only
to whoever reads it.

## Guards

A guard lives at the lowest level that owns it: in a feat if it concerns
only that feat's collection, in a graft if it concerns a relationship, and
in a node's core only if it spans everything below that node.
`cella check feats` refuses a graft's guard on an op of a feat it does
not join; whether a guard sits at the lowest level that owns it no tool
can see, and review holds it.

- A payment beyond an invoice's total leaves a credit owed to the client,
  rather than being refused: the invoice feat's guard, since the payments
  are part of its collection.
- Nothing posts into a closed period: the `account-transaction` graft's.
  The period is an account's and the entry a transaction's; neither feat
  sees both, and the graft that resolves an entry's lines to accounts does.
- A surplus split adds up to the surplus: the returns feat's. That the
  members approved it is the `motion-returns` graft's, and that the
  year's books are closed `account-returns`'s.
- An actor holds a power by a mandate covering the record's owning
  circle: one guard on every command with a power, core's graft
  `circle-person`'s (`circle_person.empowered`), since who may act is
  core's to say ([circles are core](#circles-are-core)); whether a
  scope covers a circle is core's rule (`circle.covers`), and no slice
  checks a scope again ([commands](#commands)).
- A feature's write in a circle that has not enabled it is refused: one
  guard on every op a feat or a graft registers a power for, core
  circle's (`circle.enabling`), since what a circle enables is core's
  to say as who may act is; it judges each feat the op concerns, a
  graft's every one it joins, in the circle of its own end, read from
  the set of circles the power guard judges it over (`cella.owning`):
  the circle of the record the write concerns, which every such write
  names, its record's, a graft's the circle of the feat's record it
  attaches to, and the circle of each record a graft's link binds past
  it, each end's feat judged in its end's circle and every other feat
  in the record's; it refuses a write naming none unless its feat
  registers its op the root's by design (`circle.rootward`), and
  refuses neither core's writes nor the motion feat's own
  ([features](../../apps/org/core/feats/circle/index.md#features)).

A guard is SQL in its owner's schema (see [SQL](#sql)). The notary runs
every guard that attaches to an ordered write, those of the feat and of the
grafts it touches; it holds no guards of its own beyond the primitives. How
guards are composed and adopted is in [trust](trust.md#guards).

### Early and actionable

Consistency is enforced always: no write commits a state a guard would
refuse. And a guard protects members from a failure as early as it can,
and tells them how to mitigate it:

- **As early as its terms are known.** Where what a write will need is
  known before it is made, the guard that judges it runs then too, by
  the same SQL function, never a copy, and again when the write is made:
  a motion's terms are checked when it is proposed and again at its
  close, so a member learns at the proposal what the close would refuse.
- **Actionable.** A refusal's reason says what is wrong and what would
  fix it, with the values it read: the statutes' minimum and the shares
  asked, or the closed month and the first open one; never only that
  the write was refused. A reason the log keeps names no person.

No tool can see whether a guard runs as early as its terms are known or
says what would fix it; review holds both. That a reason names no person
is *enforced* by `tools/reasons.mjs`, through `cella check feats`: no
sentence the SQL builds by `||` from prose shows a column or payload field
that holds a person (a member, a holder, a worker, an author) or
`cella.actor()`, and no `refusal` template in TypeScript nor `RAISE
EXCEPTION` in a trigger shows one, nor a `refuse(format!(..))` or `#[error]` text in
apps/org's Rust crates (their `#[cfg(test)]` items skipped) a
placeholder naming a subject, an actor, a member, a person or a signer.
A record id that is a person's, a value reached through a variable or a
tuple variant's field in Rust, or a
column whose name does not say it holds one, it cannot see; review
holds those.

## SQL

Each feat and each graft owns a Postgres schema and the SQL in it: tables,
row-level policies, triggers and composed guards, which are plain
`LANGUAGE sql` functions over the `cella.*` primitives. The SQL sits in its
slice's pg driver, beside the TypeScript that queries it:
`feats/<feat>/server/drivers/pg/`, `grafts/<graft>/server/drivers/pg/`,
and core's feats' and grafts' in theirs. `feat-check` refuses a `sql/`
directory anywhere but a core's own, the notary's `core/notary/sql/`
among them, or an extension's beside its control file, and a `.sql` file
outside one or a pg driver, which no check would read. A schema takes its owner's name;
a graft's hyphens become underscores, so `contact-invoice` owns the schema
`contact_invoice`.
A slice's SQL makes, alters, renames, moves, gives away, comments on,
drops and grants only what is in its own schema, by whatever form of
DDL: `sql-check` reads a rename, a move to another schema, a change of
owner, a type's, a domain's and a sequence's alteration as it reads a
creation, and refuses a statement of a form it does not read, so none
passes unread. Only the notary's SQL is exempt, and a node's core also
makes event triggers and grants roles.

A coop's customisations are custom feats: a feat of its own, with its own
schema, SQL and grafts, built on the same primitives and enabled by
motion. Custom feats are how cella is extended.

| SQL in | may reference |
|---|---|
| a node's core | `cella.*`; the notary's `vault.*`; the catalog; a core feat's own schema, named for it (`analytics`, `blob`, `field`, `policy`, `circle`, `person`); a core graft's own, named for it (`circle_policy`, `circle_person`), and those of the core feats it joins |
| a feat's schema | its own schema; the schemas of the feats it nests in; `cella.*`; core's circles, `circle.*`; core's people, `person.*`; core's blobs, `blob.*`; core's fields, `field.*`; the policy register but its wording; core's grafts, `circle_policy.*`; the catalog |
| a graft's schema | its own schema; the schemas of the feats it joins and of the feats they nest in; the schemas of its lower-order grafts, found by name; `cella.*`; core's circles, `circle.*`; core's people, `person.*`; core's blobs, `blob.*`; core's fields, `field.*`; the policy register but its wording; core's grafts, `circle_policy.*`; the catalog |

Every record names its **owning circle**: each table of a feat or a graft
has a `circle` column, text, never null, a foreign key into core's
circle table, `circle text NOT NULL DEFAULT circle.assembly() REFERENCES
circle.circle`. Data is scoped by circle, as in an ERP: a record that is
a circle's work names that circle, as a project names the circle that
runs it and an expense the one it was spent for, and a record that is
the whole coop's, the books, pay, membership, invoices and contacts and
every record no circle runs, is the root's, the assembly's, which a
write naming no circle names. Three records are never the root's by
default, and their `circle` has none: a circle's settings
(`meeting.setting`), keyed by their circle; a generated document
(`document.generated`), which names the circle whose policies it reads;
and a support mandate (`circle_person.support_mandate`), since support
is never held in the assembly
([support mandates](../../apps/org/core/grafts/circle-person/index.md#support-mandates)).
`cella test e2e owning` holds every other table to the default and
these three to none. An unknown circle is impossible, since the
key refuses it, and so is a record of no circle. Ownership grants
nothing by itself: it is the label a permission's scope is read against,
and a seat in the circle gives no access to its records. A record's
parts within its feat, a project's milestones, a meeting's agenda, a
motion's stances, commands and messages, a document's updates, versions,
comments and adoptions and a bill's lines, are in its circle: the feat's
trigger copies it into each as it is made. A graft's row is the root's
unless its write names a circle; the circle a graft's write names in its
payload for the guards, that of the feat's record it attaches to, as
its handler reads it, the row does not keep. No row's circle is read
live from another feat's record or from an author's seats. A table its migrations fill,
the same in every scope, such as `motion.cites` or `account.rubric`, is
a registry and names none: it is commented `'registry: why'`.
`feat-check` refuses a table that is neither, but a graft's link table,
which names no circle and reads where its ends read ([link
tables](#link-tables)).

A graft's schema holds the junction, with keys into each feat's tables; no
foreign key crosses a feat, and the keys out of a schema are a
record's owning circle and a grantee, into core's `circle.grantee`, as a
procedure's party and a motion's author are ([motion](../../apps/org/feats/motion/index.md#schema)). `feat-check` enforces these boundaries by
parsing every SQL file with libpg_query, Postgres's own parser,
PL/pgSQL bodies statement by statement. Beyond references, it refuses SQL
that creates, alters, indexes, drops or grants outside its own schema;
holds a foreign key out of it but its owning circle's or a grantee's; names no owning
circle in a table that is no registry; reads a policy's wording
(`policy.wording`, [policies](#policies)); writes `cella.*` other than to register,
under its own name, its guards on its own commands, those of the feats it
joins, those of the lower-order grafts it builds on and core's circles', the power each of
its own commands needs as a literal row, the powers that read the rows of its
own feat or of the feats it joins (`cella.reading`), the authority that
says who holds a power (`cella.authority`), a feat only the keyring, or
a graft only what opens a joined feat's rows to more readers
(`cella.reach`), each a literal row; sets
`search_path` other than a function's to the catalog; reads the clock or
randomness; or hides statements in a `DO` block. A row-level policy is
created, and a function altered, only in the owner's own schema, but
core's on every record table, which a slice whose table holds a
person's data drops for its own. It
also refuses a write or a trigger on a table outside the owner's schema
and `cella.*` ([writes stay home](#writes-stay-home)). A slice may drop a
trigger of its own on another's table.

A node's core is held to the same: a core library's SQL creates, alters,
indexes, drops and grants only in its own schema, named for it; never
reads the clock or randomness; never reads a policy's wording, but
the register's own SQL, whose table it is; writes and triggers on no
table outside its own schema; and writes `cella.*` only to register, by
a literal row, its guards, its powers, its personal columns or who
reads. `cella check feats` refuses each by name, the core library's as
a slice's (`tools/sql-check.mjs`, its negative tests in
`tools/_tests/core.test.mjs` and `tools/_tests/writes.test.mjs`). A core
graft is held to the same in its own schema, and puts the core feats it
joins under the circles' row-level policies, which those feats, knowing
no circle, cannot: `circle-policy` puts the register's tables under
them, and nothing else of its SQL acts in another schema. The notary's SQL (`core/notary/sql`) is the one
exemption, as the layer under every slice that writes the log: it
writes the log and makes `cella.*` and the vault, the pure functions every slice calls
beside its own among them, a document's line arithmetic
(`cella.line_amount`, `cella.line_vat`), and stamps what it notarises
from the clock. Beside the notary, only core's circles read the role a
session runs as (`current_user`, `session_user` and the rest), to let a
superuser's session past row-level security (`circle.whole`): `cella
check feats` refuses that read in a slice's SQL and in every other core
library's, and refuses the clock in the circles' as in any, each by a
negative test in `tools/_tests/core.test.mjs`.

Reading follows the mandates. Every record table is under row-level
security for the app role, forced, by its owning circle
([reading](#reading)): core's circles put a
row-level policy, `circle`, on each table of a feat or a graft that
names one, as it is made (`circle.scoped`, `core/feats/circle/server/drivers/pg/009-reads.sql`),
which lets a reader see a row whose circle is among those they read
in, `circle = ANY ((SELECT circle.reads(<feats>))::text[])`, asked once per
query: the circles a mandate of theirs for `read`, the read group's
power, covers, or one for a power the feats whose table it is name as
reading their rows in `cella.reading`, Expense's `approve-expense`
among them, by its scope ([the scope](#commands)). A write's transaction
and the guards role read the whole; ownership grants nothing by itself,
and a seat nothing without a mandate. A record is the same whoever
reads it, and reading passes no notary.

A table holding a person's pay, time, capital, personal files or a
capital account's lines, or a secret ballot's stance, replaces core's
row-level policy with its own, which `read` opens nothing of: the
person reads their own rows; whoever holds a power its feat names in
`cella.reading` reads those of the circles its mandate covers
(`cella.circles`), so Web's lead, approving Web's time, reads Web's and
no other's; a graft that knows more opens a row further through
`cella.reach`; a write's transaction and the guards role read the
whole. The pattern every such row-level policy takes, the power checks
asked once per query:
`USING ((SELECT cella.sees('<feat>')) OR circle = ANY ((SELECT
cella.circles('<feat>'))::text[]) OR member = cella.reader() OR
cella.reaches('<feat>', member))`. A graft that registers its reach
with `keys`, every key it opens to a reader as a set, lets the policy
ask it once per query too, `member = ANY ((SELECT
cella.reached('<feat>'))::text[])`, as the journal's lines ask whose
account each is: a table read a page at a time by every member takes
that form, since `reaches` runs its graft's function once per row.
Every view a slice's or core's
migrations make reads as its reader (`security_invoker`), unless it is declared
shared in its comment, `'audience: shared by <columns>: why'` or
`'audience: shared: why'`, as a definer function is, and keeps the
same rules: what it shows is a sum every member reads, by the columns
it names and none that says whose a row is, as the statements' spans
are, or a share that needs the whole to divide,
which filters its rows by the same test instead, as a worker's share of
the surplus does. `cella check feats` refuses a view in a slice's or
core's migrations that reads as its owner and is not declared shared, so a
view that joins a record another circle owns, such as an expense's
claim or a document's adoption, reads as its reader and shows of that
record what the reader may read; and so does a sum kept per record, a
bill's VAT or an invoice's standing, which the check cannot tell from a
shared total. Of the views the app role reads, two read as their
owner, each declared shared: the statements' spans (`account.report`)
and a member's capital, kept by their reader's test
(`account_membership.capital`). Every other reads as its reader: a
worker's two shares of the surplus before an approval
(`payslip_returns.work_share`, `returns_timesheet.time_share`) read
functions that read as their owner and filter, releases by right
(`payslip_returns.work_shares`, `returns_timesheet.time_shares`), and a
project's invoicing (`invoice_project.invoiced`) is its graft's
analytical contract's, read through the port.
The e2e scenario `reading` proves it on the database the migrations
make, whatever made or granted a view: it fails a view the app role
may read that reads as its owner and is not declared shared. It reads
the two views that join another circle's record through the reads the
shell composes, as a reader who may not read what they join: one who
sees a motion but not the document version it adopts reads neither the
version's id nor its hash on the motion's page or from the adoption's
driver, and one who may not read an expense reads neither it nor its
claimant's or decider's name from the claim's driver. A view reading as its reader is read so wherever it is
read from, inside a view that reads as its owner too, so a shared view
and a contract read the tables, never such a view. A stance on a secret ballot is the one row no power opens: its
row-level policy reads `cella.writing()` in place of `sees` and asks no `reaches`,
and a motion's tally sums it as its owner, sealed until the close,
for those who read the motion ([reading](#reading)).

SQL is the source of truth for guards. TypeScript calls them and never
re-implements one; the browser may preview a guard through the primitives
compiled to WASM. No tool can see a guard's logic copied into TypeScript;
review holds it.

### Money

An amount is an integer of **minor units**, the smallest unit of its
currency: cents of a euro, whole krónur of Iceland's ISK, thousandths
of Kuwait's dinar. Every amount a slice stores is `cella.amount`, a
positive count of minor units whose text is that count, `1250`; it
holds no currency and no decimal point. A currency's code and its
**exponent**, the number of minor digits ISO 4217 gives it, are a table
the notary holds, `cella.currency`, and every decimal is read and
written by it: `cella.parse('12.50', 'EUR')` is `1250`, past the
exponent refused and never rounded, `cella.decimal(5000, 'ISK')` is
`5000`, `cella.to_numeric(amount, currency)` the exact value in major
units, and `cella.minor(amount)` the count, which an analytical view
shares. No code divides by a hundred. A policy's amount is written with
its currency, `3 000 €` or `3 000 EUR`, and the register keeps it in
that currency's minor units beside its code
([policies](#policies)).

The **currency belongs to the document**, never to each amount: every
table holding a `cella.amount` carries `currency char(3) NOT NULL
DEFAULT cella.base()`, the coop's base currency, its jurisdiction
record's ([the jurisdiction record](#the-jurisdiction-record)), or reaches a table that does by its
foreign key, as an invoice's lines and payments reach the invoice, and
all its amounts are in that currency. `cella check feats` refuses a `cella.amount` column on a table that
carries no currency and reaches none, or reaches two documents'
currencies, by file and line ([enforcement](enforcement.md)). Every
payload carrying an amount carries the currency of the document it
wrote, and a fold reads an entry without one as the base: onto the row
where the table carries one, and against the document's where the row
reaches it, as a payment's fold refuses an entry paying an invoice in
another currency than the invoice's. A log is not kept across the change, since
until launch a log is rebuilt, never upgraded: a founding carried
before the currency, a row with none or an amount not in minor units,
is refused, naming its entry, and the database is rebuilt by
`cella db reset` ([Folds](#folds)).

A page shows an amount in its document's currency through the kit's
`money`, which formats its decimal string, and a form's label names that
currency by its sign, never the euro written in. Every money column,
figure, property and total a slice declares names its currency: its
row's (`currency: (r) => r.currency`), its document's, or `base` by
name where it is base-only until FX, as capital, caps, the journal, the
ledgers, the reports and a project's sums are; the kit threads it to
the cell, the card and the total, and `cella check`'s ui check refuses
a money value, a money tag or a `money()` that names none.

No amount passes through a float. SQL hands money to TypeScript as a
whole number of minor units, `cella.minor(amount)` or a sum of them,
never cast to `float8` nor divided down to major units, and TypeScript
reads each through `whole` (core db's `money.ts`), which takes the
`bigint` or `numeric` `pg` gives as text and refuses a fraction or a
value past 2^53, never `Number()`; typed money is read the other way by
string, by `minor` ([db](../../apps/org/core/libs/db/index.md)).

That money is the one parser, and every slice reads through it: its
models, its handlers and its forms parse a typed amount by `minor`, a
typed rate, percent or quantity by `decimal` into a whole count of its
places, as hours are read in hundredths of an hour and a percent in
hundredths of a percent, and read an amount an entry or a row holds by
`whole`, never by `parseFloat`, `Number` or a unary plus over a decimal,
each refusing extra decimals as `minor` does. Its functions run in a
browser as on a server, so a slice's shared models, its evolve among
them, read by the same functions as its handlers. A client layer, which
imports no `@cella/*-db`, parses nothing itself: its form sends the text
typed, which the handler reads, and its state reads a value typed by its
slice's shared models. A page shows a rate or a quantity SQL gives as
its decimal text through the kit, which formats the string by `Intl`:
`percent`, `hours`, `count`, and `exact`, a decimal without its trailing
zeros, `2.500` read 2.5, as a line's quantity and its VAT rate show
([UI](../../apps/org/core/libs/ui/index.md)).

### Migrations

Migrations cascade down the feat tree: a node's core first, the
notary's library first, then its core feats by name, in no order of
their own since none reads another, then its core grafts lowest order
first; then its feats, then its grafts, recursively, each versioned. They are plain SQL, and the
TypeScript types are generated from the schema; seedling's Drizzle, where
TypeScript owns the schema, is dropped. The generator is not chosen.

`tools/migrate.mjs` (`cella migrate`) walks the tree in that order and applies
each slice's `NNN-*.sql` files, in its pg driver, `server/drivers/pg/`
([laid out](#laid-out)), and the notary's in `core/notary/sql/`, one
transaction each, recording
every file by its id and its hash in `migration.applied`. A migration
changes the schema and its registries, a superuser's act and no write,
so it runs with `cella.unbound` set and the notary's trigger lets its
rows through; every table it makes is registered as a state table as it
is made. It is never an entry: `cella check feats` refuses a migration,
the notary's own with the slices' and core's, that calls a function
appending to the log, `cella.begin`, `cella.submit`, `cella.follow` or
`cella.forgo`, or that writes `cella.log`, in a statement or a `DO`
block; and a slice's or a core library's function that calls one, since
only the app's write appends (`tools/sql-check.mjs`, its negative test
in `tools/_tests/powers.test.mjs`). SQL built at run time and run by
`EXECUTE` is review's, as [writes stay home](#writes-stay-home) says.
Data a coop holds enters by its commands, as the fixture's founding and
every write after it do. A migration's id is stable: its app, the feat or graft whose
SQL it is, and its file name, `org:membership/003-seats.sql`, or
`org:core/notary/001-cella.sql` for a core, so a feat that moves in the
tree keeps its ids, and an id names no folder below its slice, so it is
the one the slice's SQL had in `sql/` before its pg driver. Renaming a feat changes its ids and `cella migrate`
maps no old id to a new one, so a rename rebuilds every database, and
from launch a feat a scope has applied is not renamed.

Until launch, migrations are the prototype's to rewrite. No scope is
live, so a change edits the file that makes what it changes, and every
database is rebuilt: `cella migrate` refuses a database that applied a
file since edited, or one the tree no longer has, before it runs any,
saying to reset it, and `cella db reset` drops it, migrates it anew and
seeds it from its fixture. There is no `migrations.lock` until then.

At launch the migrations are squashed into one initial migration for
each core, feat and graft, `001-<name>.sql`, and from then on they are
append-only. Each app's `migrations.lock` keeps every migration's id and
hash: `cella check` fails on a locked file edited or gone and on a file
not locked, and `cella migrate --lock` locks the new ones. A change is a
new file. The notary changes the same way: its upgrade script ships with the
extension, and a migration appended to `core/notary/sql/` runs `ALTER
EXTENSION cella UPDATE` ([the notary](../../apps/org/core/notary/index.md#build)).
It never changes by a drop, which takes the log, its receipts and the
vault with it: `cella check feats` refuses `DROP EXTENSION cella` in
every slice's pg driver and the notary's `sql/`
(`tools/sql-check.mjs`, its negative test in
`tools/_tests/powers.test.mjs`).

### Analytical contracts

Analytics read the scope apart from everything else: the analytics shell
reads the slices' analytical views through a read-only role, and joins
across slices there and only there. A guard that decides a write stays in
its slice, through the notary; an analytical view only describes.

Each slice that has something to share publishes it in its **analytical
contract**, `sql/analytics.sql` beside its migrations: views in its own
schema, each with the columns it agrees to share, and comments on them.
A view reads what the slice's other SQL may read ([above](#sql)), its
amounts in minor units (`cella.minor`), and its columns are plain types any
client reads. A slice that holds only guards or registries publishes
none; a feat's contract shares its collection, and a graft's what it
joins, such as `account_transaction.movements`, the journal by account
and day, which every statement sums. No core publishes one but the
analytics port's, `analytics.head`, the log's head each run of the shell
is stamped with ([the analytics shell](#the-analytics-shell)), and
core's circles', people's and field store's, each in its own schema:
field's, `field.values`, shares the custom fields' values, each read
only where its record is ([custom fields](#custom-fields)).

A slice's analytical contract is its SQL queries. Each view it publishes
is one of its calls, declared once in its server slice's `queries`, in
`server/api/contract.ts`, as a query written in SQL is ([queries in
SQL](#queries-in-sql)), and marked published: `{ view:
'<schema>.<view>', published: true, … }`, with every column the view
shares, those of them its contract comments personal, and those its rows
are ordered by. The analytics shell reads the view, and the web shell
serves the same declaration as any query, through the port: a published
view reads as its owner, so neither shell reads it on the reader's
connection. `ask` in `@cella/org-db` refuses a published query, and the
web shell's `ask` runs it as a report of the one view for the session's
reader (`scoped`), its fields the query's columns, its filters the
argument's, its personal columns declared, so a scoped view reads only
the rows of the circles they read it in and their own, and a counted view
only the cells open books shares with them, as on a report's page, at
most `MAX_ROWS` rows. A contributions view, which only the port reads,
is declared by no query, nor is the port's head; nor is a share a
slice's migrations make, which only the app reads.

A contract is no migration: `cella migrate` applies every contract after
the migrations, whenever one ran or a contract changed. It drops the
views published before, so a migration never meets one, applies each
contract whole in tree order, grants `cella_analytics` SELECT on each
view the contract made, USAGE on its schema and EXECUTE on each function
of that schema its views call, which Postgres runs as the view's reader,
then reads every view as
that role and fails the run on a view it cannot read or a column of a
type that is not plain. The role is granted nothing else
([trust](trust.md#the-analytics-role)). A run is one transaction, from
the drop to the last read as the role: a migration or a contract that
fails rolls it all back, so the database keeps the migrations it had and
the views published before, and the role reads them as it did.

A graft's contract reads a feat it joins only through that feat's own
contract, never its tables, as all its SQL reads a feat only through
its published queries ([permission
propagation](#permission-propagation)). Postgres reads a view nested in
another as the outer view's owner reads it, but a view that reads as
its reader as whoever reads the outer one, there `cella_analytics`,
granted none of a feat's queries: so a graft's contract reads the
feat's contract, whose views `cella migrate` applies before it in tree
order and grants `cella_analytics`, and the nested read is the role's
as the outer one is. A feat publishes in its contract what the grafts
joining it sum or filter by, as transaction's `transaction.postings`,
what each entry posted to each account on its day, and account's
`account.held`, the accounts members hold under each parent, from
which account-transaction's `movements`,
account-membership-transaction's capital months and
account-membership-returns-transaction's `posted` sum the journal, a
member's capital account into its parent's code.

A view reads as its owner, so the role needs no grant on a table, and a
view shares what its slice agrees to share and no more:

- a column registered in `cella.personal` only where the view's column is
  commented `personal: why`, or `not personal: why` where its rows hold
  none, as `account.chart` shows only the accounts no one holds. Erasure
  redacts the column in its table, so the view shows it redacted;
- from a table under row-level security, or a view over one, only sums
  over its rows, grouped by no column that says whose a row is (one its
  row-level policy compares with `cella.reader()` or opens by
  `cella.reaches()`) unless that column is shown and declared; or, in a
  scoped view, the rows core's policy `circle` keeps by their circle,
  and of a table whose policy is its own only the rows it opens by their
  circle alone, kept by the view's own `col IS NULL`, as `account.chart`
  keeps the accounts no one holds. So the payroll is
  shared as each month's sums, and a capital account's lines are summed
  into its parent's code.

Every view a contract publishes declares its **audience** in its
comment, one of two:

- **scoped**, `audience: scoped by <column>`: one row per record, each
  carrying in that column the circle that owns it, and, where a row is a
  person's, `and <column>` names the column that says whose. A report
  reads a scoped view only through its reader: the rows of the circles
  their mandates cover for `read` or for a power the slice's feat names
  in `cella.reading`, the row-level policies' own test, and the rows
  that are their own ([the port](../../apps/org/core/feats/analytics/index.md#the-reader)).
  Every view that shows the rows of a record a circle owns is scoped, and
  so is a sum kept per record, as a bill's VAT by rate is. A view whose
  rows hang on the records of other feats, as core's field store's
  values do, adds `as read by <column>`, the column naming the feat
  keeping each row's record, a feat that plugs a socket for its kind
  (`cella.plug`): the report reads a row only where its reader reads that
  feat's records in the row's circle, by the test its records' own
  row-level policy takes, never by the circle alone. Only core's field
  store publishes one, `audience: scoped by circle as read by feat`.
- **shared**, `audience: shared by <columns>`: only sums and counts,
  grouped by the columns it names and no finer. It is the whole coop's
  figure, read by every reader, and a report filters it by no field
  below that grain. It sums at its own top level, each key of its
  `GROUP BY` a column it shows and names, as `payslip.months` sums by
  `month`; or it shows the rows of a view that sums so, each key of that
  view's grouping shown and named; or the rows of a table no circle
  owns, a registry's, by the columns that key them,
  as `account.rubrics` shows the rubrics by `id`. The log's head, one
  row, names none: `audience: shared`.

A report's audience is the strictest of its parts: one that reads a
scoped view is scoped, whatever shared view it joins.

A shared view that sums a person's figure, their pay, time, capital,
work share or expenses, is **counted**: beside it the contract
publishes its contributions, `audience: contributions to <view>, read by
<feat>`, one row for each of the view's cells, each person and each
circle their rows are in, showing the columns the view is shared by,
`person`, commented personal, `circle`, the owning circle of their rows,
and, for each measure the view sums, a column of that measure's name,
what they put into it, never below zero: `payslip.months_contributions`
shows `minutes`, `gross`, `employee`, `employer` and `net`, as
`payslip.months` sums them. A column the view computes from its own
sums, as `project_timesheet.forecasts`' `burn` is from `spent`, has no
contribution of its own and is withheld with its row.

Beside its contributions a counted view's contract declares its
**floor**, in the same comment: `; floor <n> contributors, largest
<p>%, two <q>%`, the fewest contributors a cell of it may count, the most
of any one measure one of them may put in, and two of them, in percent.
It is the slice's default, the values its cells are released at where
the coop's disclosure rule names none for the view
([open books](../../apps/org/core/feats/circle/index.md#open-books)); the
disclosure study's defaults, 5, 50 % and 80 %, are every floor's today.
A measure that is a legally special category of a person's data, as
health under GDPR article 9 (a sick leave, a disability adjustment) or
a wage garnishment, is marked on its contributions' column, commented
`special: why`, and keeps its floor whatever the rule says: a cell
putting anything into it is released at the stricter of the rule's
values and the floor, never looser, so a motion loosens or removes every
floor but a special part's (the operator, 18 December). The other
exception binds by person: someone outside the electorate of the motion
that adopted the rule keeps each floor on their own figures until they
opt in themselves, so a cell holding a part of theirs is released at
the stricter of the rule's values and its floor
([open books](../../apps/org/core/feats/circle/index.md#open-books)).

One privacy unit holds whichever feats a total draws on: the core
person, each contribution's `person`. A graft's counted view whose
figures are a feat's own, as `project_timesheet.months` sums
timesheet's minutes, says which contributions its cells draw on,
`; drawing on <contributions view>, …`, each of a feat it joins, and a
cell of it is released at the **strictest of their values** and its own:
the most contributors any of them asks, the smallest share, each value
read as the rule names it for that view or, where it names none, as
that view's floor. The values are tested once, on the released cell's
own contributors, those of the graft's contributions to it, never on each
input apart, so a person's minutes are held by timesheet's values
wherever they are summed. Only core's release check, the analytics port,
reads the contributions, their floors and their marks
([what is withheld](../../apps/org/core/feats/analytics/index.md#what-is-withheld));
no report, page or graft does.
No report reads a contributions view: the port reads it to withhold a
cell of the view it counts from a reader who could not read every row in
it, where too few people are in the cell or one or two of them make most
of any one of its measures, by the disclosure values open books holds
([open books](../../apps/org/core/feats/circle/index.md#open-books)). A
withheld cell is left out before any report sums it, so a total over
the view is the sum of the cells it shows, and no difference between
two reports is a withheld cell ([the port](../../apps/org/core/feats/analytics/index.md#what-is-withheld)).
Two cells the port would release are checked on their difference as on
a cell: for each measure, where a cell of a counted view and one of a
related view, whose contributions are the same or draw on the same,
agree on every key they share and one's contributors are all among the
other's, the larger less the smaller is tested at the stricter of the
two's values, and the smaller is withheld where it fails, the larger
the reader's own or not, or the larger where the smaller is the
reader's own. So a month of
`project_timesheet.months` is never had from `timesheet.months` less
the other projects' (the operator, 18 December).
`payslip.months`, `timesheet.months` and `.entries`,
`project_timesheet.months`, `.forecasts` and `.burn`, `returns.parts`,
`account_membership_returns_transaction.credits`,
`account_membership_transaction.capital_months`, `expense_project.totals`
and `.spent` and `transaction.postings` are counted. A line on a member's capital
account is their own figure whether or not it names them, and only a
graft knows which accounts are held, so `transaction.postings` is
counted by every line, each by the person it names or by no one: a cell
holding a line that names no one reads only to a reader whose powers
over the journal cover its circle. The journal's sums by account,
`account_transaction.movements` and what the statements sum of it, are
not yet: whether the members' right to the accounts opens the books
whatever open books says is the operator's to rule.

`cella check feats` enforces this: `tools/sql-check.mjs` refuses in a
contract anything but views in the slice's own schema and comments on
them, a view, but a contributions view, that no `{ view:
'<schema>.<view>', published: true` in its slice's `server/api/`
declares, a `security_invoker` view, a view that declares no audience or
names a column it does not show, a scoped view that sums or whose
circle column is no record's owning circle, a scoped view that shows a
column saying whose a row is and does not name it, a shared view that
shows the rows of a record a circle owns or groups by a column it does
not name, a contributions view that counts no shared view of its
contract, or does not show and group by that view's columns, `person`
and `circle`, and show a column, by its name, for each measure that
view sums, a contributions view that declares no floor or one out of
its ranges (contributors a whole number from 1 to 200, each share from 0
to 100 and the two's no less than one's), that draws on itself or on a
view of no feat its graft joins, or marks `special` a column that is
no measure, an undeclared personal column, a
secured table's rows beyond
those above, a sum by whose a row is undeclared, a contract in
a core but the port's, and any grant to `cella_analytics` anywhere in the
tree. What a column is carries
through a slice's own views. Whether a shared view's grouping is a
record's own key, so that each of its sums is one record's, the check
cannot see: the slice classes such a view scoped, and review reads it.
Nor can it see whether a shared view sums a person's figure, and so is
counted: review reads that too.
A function a view calls runs as the role,
not as the view's owner, so one that reads a table fails the role and
one that asks who reads sees no one: a contract reads tables and plain
views, never a `security_invoker` view or a function over them, and
`cella migrate`'s read as the role, and the e2e scenario on Lanterne,
catch what the SQL check cannot see. That a declaration's columns are
its view's, it cannot see either: the e2e scenario `analytics-shell`
holds the catalog's views, but the contributions, to exactly the
published queries the shell's slices declare, each with the columns and
the personal columns it declares.

### Tests

SQL logic is tested in the database. pgTAP tests and Lanterne's
conformance suite, its cases and their expected verdicts, are gates
alongside `cella check`; neither is wired in yet. A slice is a feat or a
graft, or for its tests a library of the app's core that has them, as
`circle` does, migrated with the app's core alone; node tests come in
two kinds, placed by where they sit; a test
file anywhere else fails `cella test`:

- a **slice test** tests exactly one slice, from its package's `_tests/`.
  `cella test slice [NAME]` runs each slice's tests on a database migrated
  with the app's core and that slice's part of the tree alone (a feat's
  own tree; a graft's feats, its lower-order grafts and itself), unseeded,
  so a slice test cannot lean on a slice it does not own, and a package
  imports only what its manifest names. Its database is unbound
  (`cella.unbound`), since a slice test writes the rows it needs below
  the notary. A slice's test files run at once on its one database, so a
  test that writes rows another of its tests reads writes them inside a
  transaction it rolls back, and commits none. A slice that publishes an
  analytical contract is migrated so even with no test file, which
  applies its contract on its part alone and reads each view as
  `cella_analytics`, and so is every graft that holds SQL, so each is
  migrated with exactly its feats ([removing a feat](#removing-a-feat)).
  `cella test conformance [NAME]` runs, of each slice whose guards are
  rules, its conformance test alone ([conformance](#conformance)).
- an **e2e test** is a scenario across slices, from an app root's `_e2e/`.
  `cella test e2e [NAME]` runs each on a database migrated whole and
  seeded with Lanterne, through the handlers. A scenario reaches the
  slices whose packages it imports, itself or through the helpers beside
  it in `_e2e/`, and those a line `// covers: <slice> …` in its file
  names; `// covers: all` reaches every slice, as `analytics` reconciles
  the books across them, while `// covers: core` names the core's alone. An
  import of the shell's source reaches what the scenario calls there:
  the registry's `reacting`, the slices the scenario reaches and every
  slice whose `on` hooks a command of theirs, or of those hooks' own
  feats, as the installed slices declare them; `source`, `linking`,
  `queried` and the import feat's `imported`, the slice owning the
  collection, the slice, or the slice reading the kind its call names by
  a literal; a type, none. A scenario that takes the registry's whole
  list of slices, names one by a value no literal spells, or calls
  anything else of the shell's source still reaches every slice, and
  `cella test e2e --since` says which line made it so. A scenario that
  walks the slices one at a time says so in a line `// walks: <what>`:
  `collections`, each collection the slices own and each settings page
  they serve, as `a11y` scans each page the sidebar mounts, or `slices`,
  each slice, as `denial` reads each one's schema. It reaches each slice
  its walk takes, the owners of the collections and the settings pages
  or every slice of the tree, rather than all of them at once; taking
  the registry's whole list of slices to walk them, a collection's reads
  by its name (its columns, look and views, the extensions providing its
  fields, its item's and its offers' calls), or naming a collection by a
  value no literal spells where it walks the collections, or a slice or
  a kind where it walks the slices, is its walk. Under `--since` it takes, of its walk, only the slices the diff
  reaches, those sharing a feat with a slice it touches, their
  collections and their settings pages, which the run hands it as
  `CELLA_E2E_WALK` and `_e2e/walk.ts` reads; what belongs to no slice,
  the core's pages and what a scenario reads of the tree as one whole, it
  leaves out, since a diff touching the core reaches every slice. Its own
  file, a helper it imports, or any file outside a slice's package that
  the diff touches walks it whole, as a run without `--since` does, and
  a scenario walked whole runs with no `CELLA_E2E_WALK` at all, the run
  removing one the caller's shell exported, so no walk leaks in from
  outside the run; the CLI's tests hand a scenario's command, under a
  walk the caller exported, no walk, an empty walk and one naming a
  slice, and hold that the first runs with none and each other with what
  it was handed and no more. A
  scenario that reads the tree as one whole, where no item belongs to
  one slice, as `sidebar` reads the layout's order and `analytics`
  reconciles the books across the slices, walks nothing and still
  reaches every slice, and `reach.rs`'s test says why of each. A scenario that drives the shell, by a browser or through its
  server, names in its `covers` line the slices whose pages and calls it
  drives, since its imports do not say, or walks them; the feat check
  refuses a `covers` line naming a slice the tree lacks, a `walks` line
  naming neither `collections` nor `slices`, and a scenario driving the
  shell with neither. `cella test e2e --since <rev>` runs the scenarios the diff
  from where `<rev>` and the commit part reaches: one reaching a slice
  that shares a feat with a slice the diff touches, as a graft shares
  the feats it joins and a nested feat its parent, since a graft reacts
  to and guards its feats' commands; a scenario whose own file the diff
  changes, alone, and one importing a helper in `_e2e/` the diff changes,
  directly or through other helpers, while a removed scenario reaches
  none; and every scenario where the diff touches any other file outside
  a slice's package that a scenario may read: the app's core, the shell,
  the CLI, the notary, the fixtures, the tools, a file in `_e2e/` no
  scenario imports, a manifest, a lockfile or the flake. A markdown
  doc, the records, the research, the agents' settings, the site and the
  diagrams reach none, and so do a tool only a check runs, the feat, SQL
  and UI checks and the writes check, and a tools' test, since `cella
  check` judges the tree by them and no scenario runs them. `cella test
  --since <rev>` picks its other suites by the same diff: the slice
  tests of each slice sharing a feat with one the diff touches, and all
  of them where it touches a file outside a slice's package; the Rust
  tests of the guards, the notary and the CLI, the tools' tests and the
  pruned tree's where it touches what each reads, a check's tool and a
  tools' test reaching the tools' tests alone. So a change in one feat
  runs its slice tests and the scenarios reaching it, and nothing else;
  without `--since` every suite runs, as the whole suite after merge
  does. A diff reaching every scenario, as one touching the core does,
  runs the **smoke set** in their place: the scenarios a line `// tier:
  smoke` marks, a few together under five minutes on three workers on a
  quiet box, and with them those whose own file the diff changes; the
  whole suite judges every scenario in every browser after merge and
  before a release, so CI stays fast and CD thorough
  ([gates](../../apps/org/core/shells/cli/index.md#gates)). `cella check
  feats` refuses a feat no smoke scenario reaches by a slice it names,
  where a scenario reaching every slice by `covers: all` or the
  registry's whole list names none, so a change to the core still tries
  each feat before merge. The `fold` scenario is
  Lanterne's year: from its seed it writes a year through the handlers,
  every command the tree declares at least once, an admission, a close
  carrying its effects and one refusing one, invoices, a payroll, a
  period's close, the year's accounts and an erasure among them; it
  asserts that its log names every op `cella.fold` registers, failing on
  each it misses by name, and folds that log into a fresh database that
  matches every state table row for row. Every other scenario folds and
  compares its own logged writes after it runs, unless its file names
  staged state the log cannot reproduce. A scenario passes on every run
  in every browser it drives, or it is red: it waits on what the page
  shows, never on a guess at how long the page takes nor on a load
  event, which a navigation within the document does not fire in every
  browser, so an address the page's router sets is awaited as the
  address read in the page or the rows it draws, and a write it makes
  as what the page draws once the write settles, a comment as the
  comment its thread draws, never as text the page holds anywhere,
  which the field it was typed into still holds until it settles; a
  timeout that passes on a rerun is a fault, fixed in the scenario or
  in the page where it lies, never retried. A page error is the same
  fault: a navigation the page starts is awaited or handled where it
  starts, so one the next navigation abandons rejects nothing the page
  leaves unhandled. A page the person leaves, by a reload or a closed
  tab, is the one exception: an error the browser reports for the page
  being left, as WebKit does for a write the leave cuts off, is no
  fault, since nobody sees a page they have left; a scenario ignores the
  left page's errors alone, told apart by the document that threw them,
  and every error of the page it lands on, from its first script on, is
  still a fault.

Both run on the dev cluster (`cella db start`): a slice's tests on
`cella_test`, renewed for each slice, and a scenario on the database of
the worker that runs it, `cella_test_<w>`, renewed for each scenario.

The fold's **scale tier**, `cella test scale`, is a Rust test no other
target runs, since it takes hours at its size. A TEST-ONLY generator
grows Lanterne to ten thousand members over twenty years, about ten
million entries, written straight into a log the notary verifies,
each payload the one its handler logs: admissions by motion with their
votes and subscriptions, hires, time entries and their months, expenses,
purchases and sales, the payroll and the books' months. The tier folds
it with a checkpoint every ten thousand entries, then re-folds from
its latest checkpoint, ten thousand entries before the head. It says
the entries folded a second, a checkpoint's time from the kept hashes
and the state's hashed from scratch, the peak memory of the fold's
sessions beside the shared buffers, a tenth of the way and at the end,
the session that verifies the whole log among them, the re-fold's time,
the log's bytes an entry with its receipt and what its two databases
take on disk at its end; and it fails where the
peak at the end is more than 64 MB over the peak a tenth of the way,
where the re-fold takes more than thirty seconds, where the hashes the
fold kept differ from its rows hashed from scratch, or where the fold
runs under its floor, 1 300 entries a second.
The floor is four fifths of the rate the run at full size measured on
the box, 14 Nov 2026, rounded down to a hundred. That run grew 10 532 395
entries in 753 seconds, folded them at 1 661 entries a second, its
sessions at 61.5 MB a tenth of the way and 109.0 MB at the end, hashed
a checkpoint in 27.5 ms from the kept hashes and the state in 163.6
seconds from scratch, and re-folded from its latest checkpoint in 19.8
seconds; its log takes 1 765 bytes an entry with its receipt, and its
two databases 44.3 GB at the end, 4 208 bytes an entry; it took three
hours and twenty-four minutes, the whole log's two verifications about
forty minutes each. `cella test scale` reckons its disk from it, 54
entries a member a year at 4 500 bytes an entry, and refuses to start
where that would leave under 20 GB free on the cluster's disk, which
the lanes share, naming both figures. Before it reckons, it drops any
`cella_scale` and `cella_scale_fold` a run killed before its end left.
While it runs it reads, every ten seconds, the disk's free room and
what its two databases take, temporary tables among them, and stops
where the free room falls under 10 GB or the databases outgrow half as
much again as its estimate (`--floor-gb`, `--limit-mb` set them
otherwise), failing with both figures; and it drops
both databases when it ends, passed, failed or stopped so, unless it
passed and keeps them (`--keep`).
The forge's `scale` flow, `.corpus/flows/scale.toml`, runs the tier each
night over main's head on the box, at a tenth of its size
(`--members 1000`), about a million entries; its bounds are the same at
either size. The full size runs by hand, since it takes hours.
A month of the same generator runs with the cli's tests (`cella test
cli`), Lanterne grown to twenty members in it and folded into a fresh
database: each newcomer's subscription opens their capital account
under paid-up capital, the parent its payload names as its handler logs
it, so a payload the generator writes short of what a fold reads fails
on the change that makes it, not on the night after.
The fold test plants a receipt no verdict names, once before a
checkpoint's receipts and once after them, and one keeping an entry
past the head, as a log cut short leaves it; the verification resumed
from that checkpoint refuses each, and verifies again once they are
gone. The scale tier plants them in its re-folded scope, from its
latest checkpoint, and the notary's own tests on a log of two entries,
each a checkpoint.

Every feat and graft has a denial test, generated, which no slice opts
into or out of (`cella test e2e denial`, run by every `cella test`): on
the database migrated whole and seeded with Lanterne, so each table has
rows to deny, a person signed in who holds no mandate and is no member
reads every table, view and row-returning `SECURITY DEFINER` function
each slice makes, and sees no row but those it declares shared
([reading](#reading)): a registry's, a policy's commented `shared`, a
view's or a function's declared `audience: shared`, and a view's that
reads as its reader through one of those, which the test names. Such a
view's rows pass only where each is owed to the share: every object it
reads, directly or through another view, is declared shared or itself
shows the person no row, proven on rows Lanterne seeds, so a view
joining a registry to a private table that shows the person a row of
it fails, naming the table, and so does one reading an object the
person cannot be shown to be denied, an empty table or a function the
test cannot call, until a row of it is seeded: the scenario saves a
report, which Lanterne seeds none of, so `report.listed` is proven on
the members' own reports. A function keyed by a secret shares nothing
with a view: the view supplies the key, so one reading it, directly or
through another view, fails naming the function. The test makes such
views over a registry, one joining a table no policy guards, one an
empty table, one calling a function keyed by a secret it supplies, one
reading the first and one reading a view that runs as its owner over
it, and fails unless each names what no share owes; and it passes one
joining a table whose every row is denied. A
function keyed by a secret is called with one no one holds and returns
nothing; one that runs as its owner and is declared neither fails. The
slices are read from the tree and their objects from the database, so a
slice added later is read with no file of its own, and the test fails a
slice whose schema the database lacks, unless its migrations drop it, a
retired graft's, and a schema no slice owns but the notary's, the
migrations' and core's. The analytics port's schema is read as a
slice's, and so are core's circles and its register of policies, which
show the person with no mandate no row, since they sit nowhere, but the
forms and their defaults, registries; and read as a member of the
scope, core's show every row
([circle](../../apps/org/core/feats/circle/index.md#who-reads-the-structure)). A table or a view Lanterne leaves
empty denies nothing, and the test names it unproven rather than
passing it.

Every link table a graft declares has its own denial case, generated
from the graft's SQL, which no graft opts into or out of, and the test
fails a link table the database holds that no slice's SQL declares. On
a row of it Lanterne seeds, each record it names is placed in each
circle in turn, past the triggers as a fold writes a row, in a
transaction rolled back, to find where each person Lanterne seats reads
it; wherever the records lie, a person reads the table's row only where
they read every end, and `circle.linked` shows them the link where they
read any, so a reader of exactly one end, which some person must be,
sees the link from that end and its other end, which shows them no row,
only as Restricted. A link stands
when a record it names moves to another circle, and each read of it is
judged again against the circle the record holds now: each end whose
record some person reads in one circle and not in another is placed
where they read it, the other ends where they read them not and then
where they do, and moved where they read it no longer, and the table and
`circle.linked` are read as them before the move and after it. A record
that reads alike wherever it lies, as a pay run does by its own
policies, no move judges, and the case names its link so. A link table
Lanterne leaves empty, today `bill_transaction.posting`,
`membership_motion.replaced` and `returns_transaction.distribution`,
is named unproven.

Two scenarios prove that a write waiting on its signer keeps no one
else waiting ([the shell](#the-shell)), through the built shell as
`cella serve` runs it, its sign-in page offering the fixture members
(`cella test e2e crowd`): ten people start a signed
write at once and sign it through their devices only once all ten
wait, and every one settles while another person keeps loading
collection pages, each answered within three seconds; and a member
starts three writes and abandons them unsigned, while other people's
writes settle and their pages load within the same bound, the
abandoned runs fail as their patience runs out, leaving nothing
written, and the member's places are free again. The scenarios drive
the shell's server as a device does, posting what the browser posts;
in each of the three browsers in turn, one of the ten instead renames
themselves on their own page, signed by the browser's own key, and
their write settles while the other nine wait, and the abandoning
member, once their three runs wait, starts a fourth on their page,
which shows it failed with the cap's reason, as any failed write
shows.

One scenario proves that a write commits whole, its decision with all
its effects or none of them (`cella test e2e effects`), through the
built shell, started with a TEST-ONLY preload the scenario alone loads
(`_e2e/crash.ts`, by `node --import`, never by `cella serve`), which
kills the server the moment the notary answers an entry of the op it
names: between a passing close's verdict and the commands it carries,
and between an admission and the subscription it requires. After each,
the log verifies and holds neither the close nor any effect of it, the
motion is still open, and closing it again commits the close with every
effect, its closer's browser asked for one signature. A carried
suspension of a member already suspended is forgone with its reason
while the close and the motion's other effect stand; an admission whose
subscription the terms adopted since its proposal refuse is forgone
with it, both listed as forgone under the close in the outcome its post
returns, and no one is left admitted without their capital. The
notary's half runs as the app's role (`cella test e2e notarised`): an
effect citing no entry, an entry another transaction appended, or an
entry `cella.follows` does not let its op follow, or appended with no
write begun, is refused, nothing committed and no number used.

## Inside a package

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

### Laid out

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
[Barrels only](#plugins) gives a plugin its own, and the checks read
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
tree](enforcement.md#how-the-checks-read-the-tree)). `cella check feats` refuses a slice's package anywhere else, a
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

### Ports and drivers, laid out

A laid-out package's handlers reach the database only through its
**ports** ([ports](#ports)): what a handler needs of storage, written
as a type in `server/ports/`, the interfaces layer. A port names what
the feat does, never how a system does it: capture an expense, move it
to a status, lock its body and save it. Its **driver** implements it
for one system, in `server/drivers/<system>/`: `pg/`, which holds
every SQL statement the handlers run beside the feat's reads, and
`analytics/`, where report draws through the analytics port
([drivers](#drivers)).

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

### Client state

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

### Remote functions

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
`+server.ts` endpoint, as a record's presence does ([presence](#presence)),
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
another ([page loads](../../apps/org/core/shells/web/index.md#page-loads)).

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
handler as the relay does ([the shell](#the-shell)) and answers with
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
calls](#plural-calls)); and an invitation's acceptance, started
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
address of its permission `<feat>:<entity>:<verb>` ([commands](#commands)),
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
runs them as one call ([plural calls](#plural-calls)). The answer is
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
records it may read ([the circle you are in](#the-circle-you-are-in)).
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

### Queries in SQL

A query may be written in SQL, as a view. It is a view in its slice's
own schema, made by the slice's migrations in its pg driver, that
reads only what the slice's SQL may read ([SQL](#sql)) and reads as its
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
([analytical contracts](#analytical-contracts)).

A project's tasks are read so: `project_task.tasks` joins the graft's
filings to the task feat's tasks and the project feat's milestones, each
task with its milestone's title and its place in its project's list,
open ones first, and the graft's query `tasks` reads it by `project`;
the project's page reads it through `ask`, in the graft's data on the
item ([project-task](../../apps/org/grafts/project-task/index.md#shell)).
It reads the filings through `circle.linked`, so a reader of the
project reads each of its tasks, and one whose circle they do not read
as a Restricted row, with no id, title, status, priority or due day,
after the rest, which the project's page draws in Related as a
Restricted Ref ([permission propagation](#permission-propagation)).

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

## The shell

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
  only what it extends ([the client's api](#the-clients-api)): for each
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
feat](#removing-a-feat)); the plugins sit beside them there, and the
registry runs each one's effects after the write it hooks and puts its
plugs in the root's context ([how a plugin
acts](#how-a-plugin-acts)). No other file of the shell imports a feat. It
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
([settings](../../apps/org/core/libs/ui/index.md#settings)); and `/`, which lands a member in their Inbox until the coop has a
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
  ([record pages](../../apps/org/core/libs/ui/index.md#components)).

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
([trust](trust.md#one-server)): a collection lists the records of the
circles its reader reads in, by their mandates ([SQL](#sql)), and an
item of another circle's is none to them, a 404. A write is signed in the browser by the session's device: the
write runs as a relay (`lib/server/relay.ts`), and each time a handler
signs, the post is answered with what to sign; the browser signs it
(`post` in `@cella/org-ui`) and posts the proof back to the run by
`prove`, which
goes on to its outcome, the decision and its effects committed together:
a reaction asks for no signature
([trust](trust.md#keys-and-addresses)). A run holds no connection while
it waits on a signature: a handler's reads each borrow one for their
statement alone, and `write` asks for the signature with none held, then
borrows one for its transaction (begin, state, submit, its effects,
commit, release). Nothing read before
the signature is trusted at commit: the guards run in SQL inside the
transaction and the notary checks the signature, the keyring and the
nonce under its head lock, so a state changed in between is refused,
never committed stale ([trust](trust.md#one-server)). A run waits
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
functions](#remote-functions)).

### Record page layout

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
  ([panels](../../apps/org/core/libs/ui/index.md#panels)): one framed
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

### Presence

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
([presence](../../apps/org/core/libs/ui/index.md#presence)). A session is on the page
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
functions](#remote-functions)); every other page hears of it from the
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

### Reading at scale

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
scope's timezone ([the notary](../../apps/org/core/notary/index.md#settings)).

The UI core, `@cella/org-ui`, holds the tokens and every component the
slices compose ([its doc](../../apps/org/core/libs/ui/index.md)); a slice's
blocks style nothing themselves. **Never native components**: every
control is the UI core's own, on-brand and accessible by keyboard and
assistive technology in every browser alike, never the browser's select,
date picker or checkbox.


### The circle you are in

A member is always in one of the coop's circles, which they choose from
the coop selector ([the shell](../../apps/org/core/libs/ui/index.md#components)):
the circles they read, the assembly first and the default. The
assembly is the coop's root, and being in it is being in a circle as
any other is: it reads its own records, those the assembly owns, and
none of another circle's. No row of the selector reads every circle,
and none leaves the member in no circle. The circle the member is in,
the code's lens, shows its enabled features in the sidebar
([features](../../apps/org/core/feats/circle/index.md#features)). It is the
member's view and never a write: a cookie of the scope's, which `/lens`
writes, a sign-in clears and the root layout reads, as `/theme` and the
drawer's are, naming one circle the member reads; where it names none,
a circle the member no longer reads, or one of another scope, the
member is in the assembly. A person signed in who is no member reads
no circle of the structure, not even one they sit in ([who reads
it](../../apps/org/core/feats/circle/index.md#who-reads-the-structure)),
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
core](#circles-are-core)), and the composed read keeps only the rows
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
[views](../../apps/org/core/libs/ui/index.md#components)) that only drops the
circle's condition: it reads every circle's rows the reader may read,
so the row-level policies and the coop's disclosure policies bound it
as they bound every read, no feature holds a read of its own for it,
and nothing says how many rows the circle the member is in would have
left out, nor how many another circle holds.

## The cli shell

One `cella` serves everyone: the user's, the admin's and the
developer's commands in one tool, and what a person sees depends only
on their powers in this coop and on their build
([the CLI](../../apps/org/core/shells/cli/index.md#one-cella)).

- **Developer commands**, such as `check`, `test` and `db`, exist only
  in a developer build, the devshell's `cella`; a host's build, the
  flake's `cella-org`, is made without them, and `cella check rust`
  holds that it has none (*enforced*).
- **Admin commands**, such as `migrate`, `backup`, `restore`, `key` and
  `log verify`, are in every build, and run as the host's account that
  reaches the scope's database.
- **User commands** are the slices' calls, `cella <slice> <call>`,
  generated from each slice's served commands and queries, each signed
  with the person's key and shown only where the person's powers in this
  coop allow it, as an admin or under a support mandate, each read from
  the scope's own description of its calls
  ([the CLI](../../apps/org/core/shells/cli/index.md)).

## The analytics shell

Analytics are read apart from everything else, by the **analytics
shell**: a DuckDB 2.0 server per scope that reads the views the slices
publish in their analytical contracts ([above](#analytical-contracts))
and joins them. Every join across slices for a report happens there and
only there; a guard that decides a write stays in its slice, through the
notary, and the shell only describes.

It is a package of its own, `apps/org/core/shells/analytics/`, a Rust
crate of the workspace beside the cli shell ([the analytics
shell](../../apps/org/core/shells/analytics/index.md)): what starts,
stops, checks and queries the server, the flake's DuckDB 2.0 with the
extensions it loads, with its settings and its state in
`.data/analytics/<port>/`. It assembles nothing of the slices and
depends on none: DuckDB does the reads and the joins. The CLI starts it
through that crate beside the Postgres cluster ([`cella
analytics`](../../apps/org/core/shells/cli/index.md#commands)), handing
it the data directory, the port, the database it attaches and how its
token is made, and the crate imports nothing of the CLI. The port's
implementation is the org app's server's, which it holds through
`core/feats/analytics` ([the port](../../apps/org/core/feats/analytics/index.md)).

The server attaches the scope's database read-only, logging in as
`cella_analytics` (`ATTACH … (TYPE postgres, READ_ONLY)`), with its
filters and its columns pushed down to Postgres and its catalog checked
for a migration's changes before it serves a cached one. It serves over
quack, DuckDB's client-server protocol, on localhost, to whoever holds its
token, `.data/analytics/<port>/token`, made owner-only on first start.
Before it serves, it turns off every access outside: no file read or
written, no other database attached, no extension loaded, and no setting
changed after ([trust](trust.md#the-analytics-role)). DuckDB's remote
pushdown, which ships a whole query to Postgres, is a `CONNECT` to
Postgres and not an attach, so the shell does not use it: the joins
stay in the shell.

A feat or a page reads through **the port**, `core/feats/analytics`: it hands
the port a report, the views it reads, how they join, the fields, the
filters, the groupings and the measures, never SQL. The port checks it
against the catalog, the views the role reads and their columns, refuses
every field, join or value the catalog does not allow, and compiles it
to one statement. The shell's implementation runs it on a connection of
its own in one transaction, which the attach opens as one Postgres
transaction, repeatable read and read-only: it reads the log's head,
which the port publishes as `analytics.head`, the catalog and the report
on one snapshot, and stamps the result with that head. The org app's
server makes the implementation at assembly from what `cella` hands it,
and a feat calls the port it is handed: the `report` feat's server side
is made with it (`slice(port)`). Where `cella` hands no shell, a run
fails with why and a report's page says so.

In development `cella db start` starts the shell on the dev database at
`CELLA_ANALYTICS_PORT` (54343) after the cluster, `cella db stop` stops
it first, and `cella serve` starts it when it is stopped. A shell serves
the one database it attaches: a start on a port whose shell attaches
another is refused, so no start is answered from another scope's views
and head. A host runs it as a unit of its own beside Postgres
([operations](operations.md#the-analytics-shell)).

## Commands

Every change to the records is a command: one change, voting and closing
included, that an actor signs as an attempt, or that a passed motion
carries, and that passes the guards before it takes effect. Whoever signs
is an actor, by their address (`cella.actor()`): a person, the one kind
built. An agent, an AI, is a person of kind `agent` with an operator
who answers for it, holding no more than its operator gives it
([agents](#agents)); a service, automation, is held as an agent is.
An agent is built as a person, its operator, its agent's mandate and
its device, which its operator enrols and revokes, and no write brings
one in yet; a service is not built; neither holds what is granted to
a circle's members unless a procedure says so.

Every command is `POST /api/<feat>/<verb>` and maps to one permission, its
id `<feat>:<entity>:<verb>`, declared in the feat's `models/commands.ts`
with its label; core's circles declare theirs the same way, named for
the library (`circle:seat:add`), and `cella check feats` holds them to
the same rules:

```ts
export const actions = {
  'membership:member:invite': confluent({ power: 'invite-member' }),
  'membership:member:admit': ordered({ decide: 'consent', power: 'admit-member' }),
} satisfies Commands
```

The label is part of the type: an ordered command returns `Pending` until its
verdict. The labels and the path each takes are in [trust](trust.md).

A command's payload names the state it sets, never a delta from the
one before: a reaction says whether it is on or off, a move names the
place an item goes to, a status names the status, a save carries the
whole text. Sending it twice is the same as once, so a retry is safe,
and the kit's write path sends a first post that got no answer once
more ([immediate intent](#immediate-intent)). That first post commits
nothing until the proof the device signs comes back, so the retry never
appends twice; a create, which appends a record the server numbers
until devices make ids of their own, is retried only so.

A label also names the power the command needs, the developer's label for
what it needs, and the payload field its
amount is in when a mandate's limit caps it:
`confluent({ power: 'pay-supplier', amount: 'amount' })`. The source of
truth is the row the feat's SQL registers in `cella.power`, which the
guard of core's `circle-person` reads, or for a command a motion
carries the row in `motion.cites`, or for a stance the row in
`motion.stance_power`; the label mirrors it for the
TypeScript, and `cella check feats` refuses any difference, and any
command declared outside a `models/commands.ts`. Every command folds, too:
its slice registers how its entry applies to the state before it
([folds](#folds)), and `cella check feats` refuses a command with no
fold, as it refuses one with no power. Every command is signed by
a device of its actor and carries its request
([signatures](signatures.md)).

A command's payload names the owning circle of the record it concerns,
`circle`, as its handler reads it from the record or writes it there,
inside the write's transaction, never as the client's request gives it,
a request naming another refused as not what its member signed
([signatures](signatures.md)): a project's writes name the project's,
a month's approval the month's,
a meeting's the meeting's, a task's move the task's, an invoice's
sending the invoice's, and a share or an attendance record the
circle of the project or meeting it is of. Every powered write of a
feature a circle enables names one. One naming none concerns the
root's, the assembly's, and is the root's by design, as a file's
upload, an entry's post or a worker's hire: its feat registers its op
so (`circle.rootward`), and the guard of enabling refuses any other
write naming none. Core's guard on every power reads
it, the one guard that reads a permission's scope: the actor holds the
power by a mandate whose scope covers that circle, or by a right, which
reaches the whole coop (`circle_person.may`, its scope below). No slice
checks a scope again; a slice's own guard still checks what is its own,
as that an approver is not the month's member.

**A mandate may be granted to the members of a circle, or of every
circle**, which every seat in that circle holds there: a seat brings its
own role, if any, and what is granted to its circle's members and to
every circle's besides, and a seat in one circle brings nothing granted
to another's members. Every pack offers a founding the mandates of
every circle's members, proposing and discussing among them: `propose`, to propose a motion of the
circle and close it, and `discuss`, to post on a motion's deliberation
and on its meetings' agendas. They are mandates like any other, policies
the assembly adopts, since the members of every circle reach every
circle. `circle_person.may` finds them on any seat the actor holds,
and the guard of the slice that knows which circle the command concerns
narrows them to a seat in that circle
([circle](../../apps/org/core/feats/circle/index.md#the-members-of-a-circle)).

**A mandate is individual or collective.** An individual mandate is on
a role, and whoever holds a seat with that role uses it, or on a
circle's members, and each seat in that circle uses it. A collective
mandate is on a circle as a whole, and is used only by a motion of that
circle: a command a passed motion carries (an admission, an adoption, a
seat) needs the power its collective mandate grants, which
the command's graft registers with it in `motion.cites` by
`motion.register_cite` rather than in `cella.power`, so no seat's
mandate allows it. The motion feat checks it twice: when the motion is
proposed, that its circle holds a collective mandate for the power of
every command it carries (`motion.carries` names the command that carries
out each kind), and on the verdict date of each write citing the motion,
that it still does; an admission, which settles inside the close, is
checked at the proposal alone.

**Circles never nest.** A circle is its members and a decision rule,
the procedure its motions are decided by where nothing they act under
asks another, and it contains no circle: the assembly, marked so
(`circle.circle.assembly`), is one circle beside the others, and no
circle is above or below another. What is under a circle is what it
issued, read from the mandates' provenance below. Whom a circle's
motion may decide about is never where it sits either: the assembly
decides about every circle, and any other circle about every circle but
itself and the assembly, a circle's own seats and powers being
another's to decide, while what it may grant is what it holds to issue
under and what it may revoke what it issued, or what was issued under
that ([motion](../../apps/org/feats/motion/index.md#circles)).

**A mandate's scope is a condition on its permission**: the resources it
covers, never a place in a tree. A mandate policy may mark it, a circle
(`{scope: web}`, Web's projects, meetings and time) or the circle its
holder holds the role in (`{scope: own}`), or its holder's own
(`{scope: holder}`), a record whose person is the one using it, and
one that marks none covers the whole coop; it is copied into
`circle.mandate.scope` with the rest. One guard reads it on every command, core's
`circle_person.empowered`, by `circle_person.may(actor, power, cents, about,
day)` against the record's owning circle, `about`, which the write's
payload names, and core's `circle.covers`: Web's lead, whose mandates
are on their own circle, runs Web's projects and approves Web's time
and is refused Brand's, and the manager's, on the whole coop, cover
every circle's records. Ownership grants nothing by itself, and a seat
in a circle nothing over its records without a mandate
([who may act](../../apps/org/core/grafts/circle-person/index.md#who-may-act)).
Reading reads the same scope: a mandate for `read`, the read group's
power, which no command needs, lets its holder read every record its
scope covers, and one for a power a feat names as reading its rows
those of that feat's, so Web's lead reads Web's time and not Brand's
([SQL](#sql)). Lanterne grants the members of every circle `read` on
their own circle and on the assembly, so a seat in Marketing reads
Marketing's records and the assembly's, the whole coop's, and not
Web's, unless it is a member's: Lanterne keeps open books, `read`
granted to the members of the assembly over every circle.

**Each mandate is issued under a parent mandate and is narrower than
it.** Its issuer is the circle whose motion adopted its policy, and its
parent a mandate that circle holds as a whole for the same power, so
the mandates form a provenance tree by `parent`: what is under a circle
or a role is what it issued, never where it sits. A mandate is narrower
than its parent, the same power, a cap no wider, a scope no wider (any
under one on the whole coop, under one on a circle that circle alone),
a term no longer and a procedure no looser;
the assembly holds every power inherently, so what it issues is a root,
the founding motion's first from the legal form. It uses a power by
motion only under a collective mandate of its own, as every circle
does, and always keeps one for `adopt-policy` in force, with no
`until`, which no write ends, so it may grant itself again any power it
ended; one that applies only from a later day keeps nothing until then
(`circle_policy.sovereign`). `circle.narrows`
refuses a grant its issuer holds nothing to issue under, or one wider
than its parent, and an end that leaves a mandate issued under one
that no longer stands
([circle](../../apps/org/core/feats/circle/index.md#authority)), and
`motion.passes_down` one stating a procedure looser than the one
its parent's chain asks ([requirements](#policies)).

**A mandate's grantee is one circle, one role or the members of a
circle**, by one key: every circle and every role is a grantee, and so
are each circle's members (`members:web`) and every circle's
(`members:*`), `circle.grantee`, the supertype in circle's core that a
mandate's `grantee` references, so circles, roles and members share one
namespace of ids. A person never holds a mandate directly: they hold a
role by a tenure, and are a member of a circle, and the role or the
circle's members hold the mandate, so
`circle_policy.mandate_flaw` refuses a mandate policy that names a person
([circle](../../apps/org/core/feats/circle/index.md#entities)). A procedure's
parties, the roles that vote and veto and the circle it consults, are
grantees by the same key, `motion.party`
([motion](../../apps/org/feats/motion/index.md#schema)).

**A right is no mandate**: it is a power the legal form gives every
person, every member or every employee as such (`{right: member}`),
with no seat, never an agent or a service, so it has no grantee, no
issuer and no chain. It is a policy of its own kind, `right`, and its
values are copied into `circle.right` as a mandate's are into
`circle.mandate`. Who holds a right on a day is said by core's
person, which every kind of person is held by: `person.holds(actor, right,
day)` asks the function each kind registers by `person.register_right`,
`person` itself the known people, `membership` the active members by
`membership.active`, `employment` those employed by
`employment.employed`, so core's person knows none of those feats by
name. Core's guard on every op with a power takes a
right, found by `circle_person.entitled`, as it takes a mandate on
the actor's seats, so a person with no seat holds their rights all the
same. A right lets each act on what is their own, and so is never the
authority a read asks (`circle_person.may`): holding `keep-profile`
opens no one else's profile, nor `log-time` another's time. A right is
adopted with the statutes and reaches the whole coop: no mandate is
issued under it. *Accepted*: rights retire, every power coming from a
mandate and the law's issued by the jurisdiction pack ([every power
from a mandate](#every-power-from-a-mandate)).
What was once the actor's own is a right's power, and the guard that it
is their own stays the feat's: a person keeps their profile and devices
(`keep-profile`, `keep-devices`), keeps the mandates of the agents they
answer for (`keep-agents`), uploads a file (`upload-file`), takes
up an invitation (`accept-invitation`), files a record of their own
(`file-record`), marks a text read (`mark-read`) and records an import
(`record-import`); a member withdraws from the coop
(`withdraw-membership`, worded on every person, since the withdrawal
ends the membership on its own verdict date, and held to their own
membership by the feat), draws on their account (`draw-account`),
spreads what they owe (`spread-capital`), marks their attendance
(`mark-attendance`) and saves a report (`save-report`); an employee
logs, corrects and submits their own time (`log-time`), on a project or
not, and claims their expenses (`claim-expense`)
([circle](../../apps/org/core/feats/circle/index.md#rights)).

**A person holds a role by a tenure, and a role that is a member of a
circle seats whoever holds it.** A circle's members are people and
roles, and a tenure is a person's time in a role, from a day until a
day, no more of them at once in a circle than the role's `holders`;
each holder acts alone under the role's mandates. A seat is read from
the two, never stored (`circle.seat`): a person sits in a
circle as its member, by a tenure of one of its roles, or by a tenure
of a role that is its member (the double link). So a handover, one
tenure ending as the next begins, moves every seat the role brings to
the new holder and ends no mandate
([circle](../../apps/org/core/feats/circle/index.md#seats)).

**Any person may hold a seat.** A seat is a person's place in a circle,
member of the coop or not, and only the assembly's seats ask an active membership:
`circle_person.counts(person, circle, day)`, core's, says whether a
seat counts on a day: the person is one the coop knows, and no kind of
person bars the seat by what it registers (`circle_person.standing`),
membership the assembly's but where it says the person is active, and
any other circle's where it has suspended them or let them go. A scope
without membership bars no seat of a person it knows. A worker who is
no member sits in their working circle, by a
motion of a circle holding `seat-member` as any seat is given, and holds that
circle's mandates there, those granted to its members among them. A seat is how
someone takes part in a circle; what is their own is still a right's,
so a worker logs their time by their employment wherever they sit
([who may act](../../apps/org/core/grafts/circle-person/index.md#who-may-act)).

**Who may vote or veto is the procedure's.** A motion's roll is what
its procedure says: by default the people seated in its circle on the
day it was proposed, never an agent or a service; a procedure may name
the roles whose seats vote (`{voters: lead}`) and those that may veto
(`{veto: lead}`), each a value of its sentence copied into
`motion.party` as a grantee. A seat in one circle carries no vote in another: the roll reads
the seats of the motion's own circle alone. A stance needs `vote`, the
power a procedure gives the seats on the roll and no mandate grants: the
motion feat registers it in `motion.stance_power`, and
the motion feat's guard `motion.on_roll` judges it, the actor on the
roll and their seat counting on the verdict date
(`circle_person.counts`), so a worker who is no member votes in
their working circle and not in the assembly. A stance against, or an
objection, by someone on the roll in a veto role is a veto, and the
motion does not pass whatever the count. Delegates, people chosen to
vote for others at a higher level, are part of a procedure's
configuration and not built
([the roll](../../apps/org/feats/motion/index.md#the-roll)).

No command is allowed by omission: every command declares the power it
needs. One that cannot is the log's first entry, the founding
(`membership-motion:scope:found`), which founds the coop once,
before any mandate is adopted: it declares the check `first` instead,
backed by `membership-motion`'s guard registered on it in
`cella.guard`: the log is empty, the form it names is one cella offers
and the one its policies take, and the state it writes is a root that
can decide, one assembly deciding by a procedure a policy in force
there makes, with its signer seated there with a vote
([the first entry](trust.md#one-server)). A socket's command, as
blob's `blob:attachment:attach`, declares the check `host`: the power
it needs is the one the record's own feat names as it plugs the socket,
which circle-person's guard on every socket's command judges over the
record's circle ([attachments](#attachments)). A stance is no check: it
needs the power its procedure gives the seats on the roll, and `cella
check feats` refuses `check: 'roll'`. What is the actor's own is no
check: it needs the power their right grants, and `cella check feats`
refuses `check: 'self'`. Nor is a seat: what a seat allows is its roles' mandates and
those granted to its circle's members, and `cella check feats` refuses `check:
'seat'`; nor is a passed motion, which allows what its circle's
collective mandates grant, and `cella check feats` refuses `check:
'decided'`. A power is backed by SQL: an individual mandate's or a
right's by a row in `cella.power`; a collective mandate's by a row in
`motion.cites`, to which `motion.register_cite` attaches
the motion feat's guards, that the motion passed on its roll
and that its circle holds the power; and the voting
power by a row in `motion.stance_power`.

`cella check feats` refuses, each with a negative test in
`tools/_tests/powers.test.mjs`: a command that names neither a power
nor a check, `first` with no guard on it, or `host` on a command no
core feat offers a socket for; a power no SQL registers;
a label and its SQL that name a different power or amount; and a power
that no mandate, collective mandate or right grants among the policies
a fixture's coop adopts by its closed motions, Lanterne's, but `vote`,
which a procedure gives. So every command someone can take is one a
coop can grant, and a fixture shows who holds it. That a guard does
what its check or its power says is its owner's and its tests'. An
command not yet built is not declared: recovering a key from guardian
shares comes with the power it needs and the mandate that grants it
([person](../../apps/org/core/feats/person/index.md#powers)).

Every critical invariant is enforced twice: the handler checks the
permission and the feat's row-level policies and triggers back it up. An
ordered command is checked a third time by the notary, in a way anyone can
replay from the log. A command's state lands only inside a transaction
that `cella.begin` opened and `cella.submit` settled: the notary's
trigger on every table a feat or a graft makes refuses a row written
outside one, and a begun transaction commits only with its verdict, so
authorisation and logging hold for every state change but a
superuser's ([trust](trust.md#one-server)). `write` in `@cella/org-db`
begins, writes and submits, and a handler writes through it alone:
`cella check feats` refuses a call of `cella.begin`, `cella.rehearse`, `cella.submit` or
`cella.follow` in the TypeScript of any package but `@cella/org-db`,
and a write of `cella.*` in any but the notary's, the shell's among
them ([writes stay home](#writes-stay-home)).

### Every power from a mandate

*accepted*: the operator approved it on 26 Dec ("approved"), as its version 12.
Everything above this section on rights is what is built until its
increments land; this section is the design that replaces it, in the operator's words of 21 Dec:
"should there be any rights? In my opinion everything should be mandate
based. When the law prescribes something, the jurisdiction pack enforces
a special legal mandate", and "defaults will be handled via our upcoming
template systems". It reverses the ruling that rights come from the
legal form and start protected by the extraordinary assembly's procedure
([protected policies](#policies)). The operator chose its first two
forks on 23 Dec ("for 1 and 2 its a") and its third with no classes, and
on 25 Dec made circle membership the one way a person is in a circle ("So we
speak of membership really. Intuitive"): a person is a member of a
circle, a mandate names as its grantee the members of a circle, and the
one grantee no circle holds, `person`, holds only what the law gives a
person over their own. On 25 Dec, of who may claim expenses, they ruled
every power no law prescribes the org's to grant: "its a userland config
option, a seperate mandate that can be granted to an arbitrary role in
an org. That means it can indeed be part of a template and also added
post-hoc". Among the names this design coins, each said
where it is first used, are the grantee **members**, the **holder**
scope, `policy.legal` and the acceptance's check `link`.

**A person is a member of a circle.** That is the one way a person is
in a circle: core's membership of a circle (`circle.member`), from a day
until a day, counted on a day by what each kind of person registers
(`circle_person.counts`). A role, a treasurer's or a lead's, stays
something a circle's member may hold, from a day until a day, its
mandates each holder's alone; no role stands for being a member, and
none is built in. Where today's code and pages put a person in a circle
by another word, this design says they are its member, and the words the
code keeps are its own.

**Org membership is root-circle membership.** The org's members are the
members of its root circle, counted by the membership feat's standing
(`membership.standing`, registered by `circle_person.register_standing`)
as today: on a day a member is suspended, excluded or gone the root
circle does not count them, and a power asked of a past day reads who
was active then. The membership feat is how a person joins the root
circle and holds the standing the law gives a member: its admission
makes them a member of the root circle, and its lifecycle says on every
day whether the root circle counts them. An employee is a member of
their working circle while employed, counted by employment's standing,
said below.

**The root circle** is cella's privileged, built-in circle: every org
has exactly one, made by its founding, and it holds the roots of the
org's authority, the collective mandates the founding motion adopts
from the legal form. In the operator's words: "I guess we need a
priviledged, built in circle though. Often this would be called the
assembly but it depends. I propose in Cella we refer to this as the root
circle (but this is something we see in code or settings pages, not in
the typical org config)". Cella names it the root circle in its code,
its docs and its settings pages; what an org calls it, an assembly, a
general meeting, an asamblea general, is its display name, set at its
founding, and what its members see. Today the code says `assembly` for
it (`circle.assembly()`, the column `circle.circle.assembly`, and about
sixty literals in `apps/org`'s SQL and TypeScript); a stream of its own
renames them, the last increment below.

**Every power comes from a mandate.** No kind of policy `right` remains,
no table `circle.right` and no second path in the guard:
`circle_person.entitled` and `circle_person.rights` retire, and core's
guard on every op with a power, `circle_person.empowered`, asks one
question, whether a mandate the actor holds on the day grants the power
over the record the write concerns (`circle_person.may`). What a right
gives today, a mandate gives: its power, its limit and its days, as
`circle.mandate` already holds them, granted to the members of a circle
or to `person`, with a scope that reaches only what is the holder's
own. An agent still uses only the mandate its operator grants it
([agents](#agents)).

**Who holds what a right gives today**, by two grantees and no class:

- **The members of a circle, or of every circle**, a grantee this
  design coins, `members`, one more kind of `circle.grantee` beside a
  circle as a whole and a role. A mandate granted to the members of a
  circle is held by each person the circle counts as its member on the
  day, each alone, as a role's mandate is held by each of its holders;
  one granted to the members of every circle (`*`) is held by each
  person some circle counts. It is no collective mandate: a mandate on
  a circle as a whole is used only by that circle's motion, one on its
  members by each of them. Whom an org grants a power no law prescribes
  is its own choice, a role, a circle's members or every circle's, and
  cella grants none of them to anyone: what an org gives every member it
  grants to the members of the root circle, so a member suspended,
  excluded or gone holds nothing by it. What it gives the people it
  employs over their own records it grants, scoped to the holder, to a
  role they hold or to the members of the circles their hires make them
  members of: Lanterne grants `log-time` and `claim-expense` to the
  members of its four working circles, Web, Brand, Marketing and
  Operations, each a member there by their hire, and Inès, employed and
  no member, holds them as a member of Web since her hire, and only
  while her employment runs. A person Lanterne made a member of Web by a
  motion, and no employee, would hold them too, a choice that is
  Lanterne's as every grant is. Whether the record
  is one of their employment stays the feat's guard's, as
  `employment_timesheet.whose` refuses a day before the hire or after
  the leaving: the mandate gives the power, the guard judges the day. A
  member is a member of the root circle, and so holds what is granted
  to the members of every circle too, which is why a power everyone in
  a circle needs is granted once, and why an org that grants
  `claim-expense` to every circle's members lets every member claim,
  since it chooses to. `circle_person.holds` reads it through
  the circle memberships it reads already, those that count, with no new
  source. The built-in participant role, which each member of every
  circle once held, has given way to it, its mandates granted to the
  members of every circle (`{members: every}`); and so has the member
  role Lanterne made in its root circle, its mandates granted to the
  members of the root circle (`{members: ag}`) and its holders that
  circle's plain members.
- **A person holds only what the law gives them over their own where no
  circle counts them**, by the one grantee no circle holds, `person`, a
  built-in row of `circle.grantee` held on a day where core's person
  says so (`person.known`): the GDPR's keeping and erasing of one's own
  profile and data, for a former member, an employee gone, or an invitee
  no circle counts yet; the legal `post-approved` over a departed
  associate's own account until it is settled; and the withdrawal the
  law gives a member, which a suspended member may make too and which
  ends their org membership on its own verdict date, a day the root circle no
  longer counts them, so it is worded on every person, as main words it
  today, and held to a member, active or suspended, withdrawing
  themselves by the membership feat's guard (`membership.withdraws`). The
  withdrawal states `person`'s reach one step wider than the operator's
  word of 23 Dec, which named one's own data beyond leaving; the approve
  settles it. `circle_person.holds` takes `person`'s mandates as its one
  source beside the circle memberships and the support mandates, with no circle
  (`circle` null), so `reaches` judges them by their scope alone; they
  are held by people only, never an agent or a service, and never vote.
  So it is built: `person` is a built-in row of `circle.grantee`, of its
  own kind, whose id no circle or role may take, and
  `circle_person.holds` gives each mandate in force granted to it to
  every person core's person knows on the day who is no agent.
  Nothing an org chooses is granted to `person`: only the jurisdiction
  pack's legal rows name it.

**Who votes, and the roll.** No role stands for being a member, so no
procedure names one among the roles that vote: a procedure naming none
calls every seat in its circle, its members, each counted once however
many roles they hold in it. A procedure naming a role, a gérante's, is
unchanged.

**Every member is a member of the root circle**, path by path, each
gap the design found on main closed by its first increment:

1. *The founding* (`membership-motion:scope:found`,
   `grafts/membership-motion/server/drivers/pg/016-founding.sql`) is
   refused leaving a founder outside the root circle, a founder being a
   member whose org membership began by the day the founding motion closed.
   It asks a circle membership of the root circle or a role held there,
   and the founding seats each founder as a plain member of the root
   circle (`circle.fold_root`), making no role: Lanterne's founders are
   plain members of `ag` (`apps/org/fixtures/lanterne/circle.toml`, ten
   active members and Paul until 30 November 2025), and Telar's three
   plain members of its root (`apps/org/fixtures/telar/circle.toml`).
2. *An admission by motion* (`grafts/membership-motion/server/handlers/carried.ts`'s
   `admit`) runs the membership feat's `admitting`, which makes the
   admitted a member of the root circle by core's published circle
   membership write (`joining`), whatever the motion's circle, in the
   transaction that admits them, a refused write refusing the
   admission; `circle.fold_admitting` folds it, and
   `membership_motion.closes` holds the seat to the root circle
   (`membership_motion.seating`). An admission is always a plain circle
   membership of the root circle, with no role, so Telar and Lanterne
   admit by motion alike, and a circle the root issued `admit-member` to
   admits into the root circle too; what Lanterne grants the members of
   `ag` reaches each member it admits. The member role an admission once
   seated its member in, while the root circle held one, is gone.
3. *An admission by no motion*, where the membership-motion graft is not
   installed, makes them a member of the root circle by the same write,
   the admission's own, so they hold what is granted to the root
   circle's members.
4. *Leaving*: withdrawal, exclusion and suspension end no circle membership of
   the root circle (`membership.fold_ending`); the standing keeps the
   root circle from counting them on every day they are not active,
   which is what the powers need. `circle.inside()`, who reads the
   structure, reads the members the root circle counts on the verdict
   day, seated there by a circle membership, a role or a role that is
   its member, and asks `circle_person.counts` of them through the one
   function circle-person registers (`circle.register_counting`), so a
   member who has left, been excluded or is suspended reads none of it,
   whatever seat still runs, and Telar's members read it as plain
   members of its root. A meeting's roll, its quorum and the keeper's
   record read the same way: the members seated in the meeting's circle
   on its day whose seat counts then, by `circle_person.counted`, which
   asks `circle_person.counts` as its owner whoever reads them, so a
   member not active on that day is on no roll, counts toward no quorum
   and is recorded by no keeper
   ([meeting-membership](../../apps/org/grafts/meeting-membership/index.md#circles)).

**An employment registers a standing as the membership feat does.** Employment's
SQL registers `employment.standing(person, circle, day)` by
`circle_person.register_standing`, as the membership feat registers
`membership.standing` (`010-standing.sql`), so core judges an employee's circle
membership as it judges every circle membership, on the verdict's day: outside
the root circle, whose members are the membership feat's to judge, the circle membership
an employment gave does not count on a day its worker is not employed
(`employment.employed`), before the contract's start or after its last
day, where no other circle membership of that circle is theirs. Its reason
names the circle's rule and never the person: "its circle membership from a
hire counts while the employment runs". `circle_person.holds` reads only
the circle memberships that count, so on that day every holder-scoped mandate
granted to the circle's members holds nothing for them, a past day
reading who was employed then; the mandate stays its members', held by
every other. The hire makes the worker a member of the working circle
its payload names, from the hire's day, written by core's published circle
membership write in the hire's own transaction, its entry the hire's and
judged under `hire-worker`, as membership-project makes a project's
people its members; employment keeps the circle membership it gave
(`employment.worker.membership`, a column this design coins), which the
standing reads. A hire naming a working circle the scope does not hold
is refused, naming the circle, by its handler and by `employment.hires`,
so no worker is a member of a circle core lacks, which would give them
nothing granted to its members.

**An employment's end ends the circle membership and the mandates it gave.** An
employment ends on its contract's last day, `until`, fixed at the hire
for a fixed term or set by a leaving (`employment:worker:end`, a command
this design coins). From the next day
the standing keeps the circle from counting them with no write and no
motion, so a fixed term that lapses ends what its worker holds by it on
its own; the leaving ends the circle membership it gave in its own transaction,
`circle.member.until` the day after the last, by core's published circle
membership write, so the roll and `circle.inside()` stop counting them
with no motion, and the mandates held through it end with it. A role a
motion gave them there, a lead's, stands until a motion ends it, as a
member's does. A leaving is never backdated: its last day is its own
verdict date or later, and `employment.ends` refuses one before it,
naming the earliest day it may name, as every other write ends a circle
membership on its verdict date. The days before were judged under the
employment that held then, which a leaving never rewrites; what was
logged or claimed on them is corrected by those records' own commands.
So it is built: employment registers its standing
(`009-standing.sql`) beside the right `employee`, which still works
until the rights retire; its hire makes the worker a member of the
working circle its payload names (`working`) by core's published circle
membership write (`joining`) and keeps it
(`employment.worker.membership`); its leaving ends that circle
membership by core's published write that ends one on a day
(`parting`); and core folds both from what the entry carries under
`members` (`circle.fold_members`). Inès's circle membership of Web is
her hire's, and every Lanterne worker is a member of Web, Brand,
Marketing or Operations by their hire
(`apps/org/fixtures/lanterne/employment.toml`), Paul's of Brand ending
the day after he left.

**A legal mandate is the law's, issued by the jurisdiction pack.** Where
the law prescribes a power, as the GDPR a person's keeping and erasing
their own data, or the Code de commerce a member's withdrawal, the pack
of the org's legal form holds it as a legal mandate: a grantee (the
members of the root circle, the members of every circle or `person`), a
power, a scope, perhaps a limit, the days the law is in force and the
law it states, by its article. Its issuer is the law, no circle: it has
no parent, it is a root beside the root circle's own, and no mandate is
issued under it, since what it grants is the holder's own and there is
nothing of it to hand down. No motion adopts, replaces or ends it: it
stands for every org of its form while the law stands, from the
founding that names the form, and `circle_policy.mandate_flaw` refuses a
mandate policy that names the law as its issuer.

**Where it lives, chosen (a) on 23 Dec: the pack's own dated rows, read
live.** The pack's migration writes rows of `policy.legal`, a name this
design coins, as `policy.offer` writes a default today, each with its
form, grantee, power, scope, limit, `from`, `until` and source;
`circle_person.holds` reads those of the org's form in force on the
day, those granted to a circle's members through the circle memberships that
count, `person`'s by `person.known`. The law changing is cella changing:
a release appends a row naming the row it supersedes and the day it does
(`supersedes`, `from`), never editing the old one, so a row's end is the
`from` of the first row superseding it, or the `until` the law fixed
when it was written, and a law repealed with no successor is a row
superseding it that grants nothing. Every org of the form holds the new
row that day, with no write and no vote, and a past day's law reads
again as it stood. After launch a check fingerprints each row, as
`apps/org/events.json` fingerprints an event's versions, and refuses one
that changes or goes, a supersession being a new row and never a change.
Values still bind where they are read: the guard reads the typed columns
the migration wrote, never a wording.

**The holder scope says "the holder's own"**, a name this design coins,
beside the scopes a mandate carries today: none, the whole org; a circle
(`{scope: web}`); `own`, the circle its holder is a member of or holds
the role in; and `held`, the one record a role is held for. A mandate
scoped `{scope: holder}` covers only a record whose person is its
holder: a member's own account, an employee's own time, a person's own
profile and devices. Its circle, its limit and its days bound it as any
mandate's do. So it is built: `circle.covers` lets `holder` cover no
circle's records by itself, as `held` covers none, and
`circle_person.reaches` judges it alone, covering a record of any
circle whose person, as its op registers it, is the actor using it, a
support mandate's clamped to its circle as any is; a write whose op
registers no person it reaches none, nor any read, which asks of no
person, so `covered` finds none and no holder-scoped mandate opens a
row. It is no wider than a parent on the whole coop or another
`holder`, and under `holder` only `holder` is no wider
(`circle.wider`). Refused, `why_not` says it in its terms and names no
one: "mandate 41 grants draw-account to the members in ag over its
holder's own records alone, and the write concerns another person's".

**Whose a record is, chosen (a) on 23 Dec: core judges it by each op's
registered person.** Each slice registers, for an op a holder-scoped
mandate may cover, the function that reads whose record its payload
concerns (`circle.lets_own(op, fn)`, a name this design coins, a
function declared IMMUTABLE over the payload, as `cella.lets_ref`'s
readings are), and `circle_person.reaches` compares it with the actor.
An end a write binds is judged as the record's own: the books grafts
register whose account an approved entry posts to, so an associate's
withdrawal carries `post-approved` under their legal mandate and a
member's draw under the mandate their org grants, each holder-scoped, over their own
account alone, and no approver gains anything by it. `decide` reads the
same registration, and conformance generates the actor as owner and
not. It costs a registration for each of about thirty ops, the hand
guards of "their own" retiring into it. So core builds it: the registry
`circle.own` and `circle.lets_own(op, fn, owner)`, which refuses a
function that is no IMMUTABLE `LANGUAGE sql` function of the payload
answering text, bound as it is created, and an op registered twice;
`circle.whose(op, payload)` reads it, null for an op registering none;
and core's guard on every op with a power (`empowered`), and the
preview of a write before it is made (`judged`, given its payload),
pass what it reads to `may`, `why_not` and the rest as `whose`.

**What no law prescribes is a mandate an org grants, which a template may carry.**
The powers an org gives its people and the law does not ask, keeping
their devices and their agents' mandates, an upload, a text marked read,
a claim for expenses, are mandates the org grants, which an org template
may carry and the org may grant without one: a global base
template with sane settings, and one per type of organization on top of
it, adopted with the template in one motion ([the template's
stream](https://corpus.pub/workshop/cella/stream/26-12-07-a-design-doc-says-how-a-coop-starts-from-a-template-it-adopts-in-one-motion)).
Each is an ordinary mandate policy of the root circle, granted to the
grantee the org chooses, a role, a circle's members or every circle's,
and issued by the root circle's motion adopting it, with the template or
later: the template is their source and never their issuer, so the root
circle holds them as roots, may end any of them by motion, adopts one
the template lacks by motion like any other mandate, and protects those
the template marks protected; none is granted to `person`. Cella gives
none of them a grantee of its own: a template proposes whom each is
granted to, and which grantee it proposes is the template work's, as is
which mandates the base template carries and which a type's, and their
wording. An org template is the template work's, never the default
bundle a new circle copies (`circle.mandate.template`); this design
names only that seam. Until it lands, the pack keeps offering them as
mandate policies of cella's practice, each with no grantee of its own
and no source, and the founding motion, or a later one, names whom each
is granted to: Lanterne's and Telar's founding motions grant each to
whoever holds it today, so nothing an org holds lapses in between, and
Lanterne's claimants and its timesheet loggers stay its employees and no
one else, the hand guard that a claim is the claimant's own becoming
the holder scope's.

What becomes of each right Lanterne and the packs grant today. Only a
legal mandate has a grantee the law names; every other row's is the
org's choice, the template column a proposal of what a template may
carry, decided by the template work, and the founding column whom
Lanterne's and Telar's founding motions grant it to, keeping who holds
it today of those a circle counts. Every circle's members include each member, a member of the
root circle, and Telar's one circle is its root:

| Right today | Power | Becomes | Grantee | The law, or the template proposing it | Founding | Scope |
|---|---|---|---|---|---|---|
| person | `withdraw-membership` | legal mandate: worded on every person, since a suspended member withdraws too and the withdrawal ends their org membership on its own verdict date, and held to a member, active or suspended, withdrawing themselves by the membership feat's guard | person | both packs: Code de commerce art. L231-6; Ley 27/1999 art. 17 | the law's, adopted by no motion | holder |
| none: a mandate today, on the roles that approve | `post-approved` | legal mandate, new: the entry an associate's withdrawal posts, since the withdrawal the law gives is done only once their capital moves to what is owed them; so an associate who has left posts it until it is settled, and no motion ends it, while a member's draw is refused once an org ends `draw-account` | person | both packs, with `withdraw-membership`: Code de commerce art. L231-6; Ley 27/1999 art. 17 | the law's, adopted by no motion | holder: their own account |
| person | `erase-own-data` | legal mandate | person | both packs: GDPR art. 17 | the law's, adopted by no motion | holder |
| person | `keep-profile` | legal mandate | person | both packs: GDPR art. 16 | the law's, adopted by no motion | holder |
| employee | `apply-membership` | legal mandate in `scop-sarl-fr`; in `cta-es` a mandate an org grants, a worker coop template's proposal, until a lawyer finds its article | in `scop-sarl-fr` every circle's members, by the circle membership the hire gives while the employment runs; in `cta-es` the org's choice | loi n° 78-763; the template | Lanterne: the law's; Telar: no one, employing no one, until a motion grants it | holder |
| person | `keep-devices` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Telar: its root circle's | holder |
| person | `keep-agents` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Telar: its root circle's | holder: the agents they answer for |
| person | `upload-file` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Telar: its root circle's | none: an upload writes a new file of the org's, no one's record, as today |
| person | `file-record` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Telar: its root circle's | holder |
| person | `mark-read` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Telar: its root circle's | holder: their own reading |
| person | `record-import` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Telar: its root circle's | holder |
| member | `mark-attendance` | mandate an org grants | the org's choice | the base template | both: the root circle's members | holder |
| member | `save-report` | mandate an org grants | the org's choice | the base template | both: the root circle's members | holder |
| member | `draw-account` | mandate an org grants | the org's choice | a worker coop template | both: the root circle's members | holder |
| member | `spread-capital` | mandate an org grants | the org's choice | a worker coop template | both: the root circle's members | holder |
| employee | `log-time` | mandate an org grants | the org's choice | a template with employment | Lanterne: the members of Web, Brand, Marketing and Operations, by the circle membership each hire gives while the employment runs; Telar: no one, employing no one, until a motion grants it | holder |
| employee | `claim-expense` | mandate an org grants | the org's choice | a template with employment | Lanterne: the members of Web, Brand, Marketing and Operations, by the circle membership each hire gives while the employment runs; Telar: no one, employing no one, until a motion grants it | holder |

**An invitation's acceptance needs no mandate: its link is its
authority.** The right `person` grants `accept-invitation` today, and
becomes no mandate, which is why the table holds no row for it: an
invitee takes up their invitation before any circle counts them as its
member, so no mandate granted to a circle's members covers it, and
`person` holds only what the law gives. The power `accept-invitation`
retires, and `membership:member:accept` declares a check in place of a
power, `link`, a name this design coins, beside `first` and `host`: its
authority is the invitation that made the link, as a motion is of an op
it carries out. Whoever invited held `invite-member` over the circle the
invitation names, judged by core's guard on that write, and the link
that write made (`membership:member:invite`), or a new one for the same
invitee made under the same power (`membership:member:link`), carries
that authority to the one person it names. Core's guard on the power
never judges an op declaring `link`; the membership feat's guard judges the whole
acceptance, as it does today (`membership.accepts`): the actor is the
invitee the link names, the link is one their invitation made and the
invitation is still open, and the write enrols the device that signs it
as their first. Only the link's holder can make it: the secret the
inviter's browser drew lives in the link alone, the server keeps its
digest, the shell takes an acceptance only from whoever opens the link
(`/join/[secret]`), and the first acceptance ends every link of the
invitation. It grants nothing past itself: it enrols a device and marks
the invitation taken up, and whatever the person may do after comes
from the circles they are a member of and the roles they hold, as
today. So `person` keeps to the law alone, with no exception, and an org
that wants no one invited ends `invite-member`, never the acceptance.
`cella check feats`'s powers check holds `link` to the membership feat's
acceptance alone, as it holds `first` to the founding, and refuses it on
any other op.

**What changes in the guards.** `circle_person.empowered` and its
`refused` lose the right's branch, and `why_not` says a holder-scoped
mandate's refusal in its terms: "you hold draw-account over your own
account alone; this account is Paul's". `circle_person.uncapped` loses
its right's branch the same way. `circle_person.covered` and every read
skip holder-scoped mandates, as they skip rights today: a holder's own
rows stay each feat's row-level policy, so no holder-scoped mandate
opens anyone else's. `circle_person.unoperated` keeps `person`'s
mandates a person's alone. `person.register_right` and the `member` and
`employee` it registers retire, `person.known` staying as what holds
`person` and employment's standing what keeps an employee gone from
counting; `circle_person.holds` gains `person`'s source, the `members`
grantee and the `policy.legal` rows, those granted to a circle's members
coming through the circle memberships it reads already. `circle_policy.right_flaw`
retires, and `mandate_flaw` takes `{scope: holder}` and the `members`
grantee, and refuses the law as issuer and `person` as an org's
grantee. The motion feat's refusal to end a right (`motion/010-circle.sql`)
retires with the kind. The hand guards that a record is the actor's own,
as account's "a member freezes and withdraws their own capital alone",
retire into each op's registered person, their words kept as the holder
scope's refusal.

**What changes in the tests and checks.** The TypeScript preview's
`holds` reads the `members` grantee, `person` and the holder scope from
the same rows, and every ruled slice's conformance test generates actors
who are and are not the record's person, members active and not;
the membership feat's `rights.test.ts` becomes the test of what the root circle's
members hold, holding a suspended and a departed member to nothing by
it. `cella check feats`'s powers check refuses a power no mandate or
collective mandate grants among Lanterne's policies, with no right
beside them, and `check: 'self'` stays refused, saying it needs a
holder-scoped mandate. `feat-check` refuses an op a holder-scoped
mandate covers in a fixture with no registered person, the powers check
refuses `link` on any op but the membership feat's acceptance, and a new check
holds the legal rows append-only once launched. `cella test e2e
founding` holds an admission, by motion and by none, making the admitted
a member of the root circle. An e2e scenario holds an employee whose
fixed term has lapsed, and one who has left, to nothing granted to the
members of their working circle, the leaving's entry ending the
circle membership the hire gave.

**What moves in cella's `AGENTS.md`.** The powers rule, "a mandate,
collective mandate or right that Lanterne adopts grants it", loses the
right, and its checks gain `link` beside `first` and `host`; the rule
that every agent has an operator keeps its words, `person`'s mandates
being a person's alone; the convention that circles, roles and mandates
are core says a circle's members are core too; a rule is added under
Sealing for the holder scope and one under Ownership for the legal rows;
erasure "by the person's right" reads by the person's legal mandate;
and, with the rename, "the assembly" reads "the root circle" wherever it
names the built-in circle.

**The increments that build it**, each a lane's day, in order:

1. An admission makes the admitted a member of the root circle, by
   core's published circle membership write, motion or none and whatever the
   motion's circle, so Telar admits by motion; and `circle.inside()`
   asks `counts`, rights and Lanterne's member role working beside it,
   an admission seating its member in that role while the root circle
   held it, until the next. Built.
2. Core's grantee `members`: a kind of `circle.grantee` naming a circle
   or every circle, read by `circle_person.holds` through the circle
   memberships that count, with the preview's mirror and core's
   conformance; the participant role's mandates move to the members of
   every circle, Lanterne's member role's to the members of `ag`, its
   holders become members of `ag`, and both roles go, cella granting no
   mandate to the new grantee itself: each is an org's, its founding
   motion's or a later one's. Built.
3. An employment registers its standing (`employment.standing`, by
   `circle_person.register_standing`), the hire makes the worker a member
   of its working circle and keeps the circle membership it gave
   (`employment.worker.membership`), and the leaving
   (`employment:worker:end`) ends it; Inès's circle membership of Web becomes
   her hire's, every Lanterne worker becoming a member of Web, Brand,
   Marketing or Operations by their hire, the circle memberships Lanterne's
   grant of `log-time` and `claim-expense` reads once the right goes, and
   the right `employee` still works beside it. Built.
4. Core holds `person`'s mandates and judges the holder scope:
   `person`'s grantee and source in `circle_person.holds`,
   `circle.lets_own`, `reaches` and `why_not` on `holder`, `mandate_flaw`
   on both, the preview's mirror and core's conformance. Built, no slice
   registering whose its records are and no pack granting `person`
   anything until the next two.
5. Every slice registers whose record each of its own ops concerns, and
   its hand guard of "their own" retires; the books grafts register
   whose account an approved entry posts to.
6. The packs hold their legal mandates as `policy.legal` rows, and offer
   the rest as mandate policies with no grantee of their own;
   Lanterne's and Telar's founding motions take them, each naming the
   grantee the table's founding column gives, so who holds each stays
   who holds it today, Lanterne's claimants and timesheet loggers its
   employees alone and Telar's no one until a motion grants them; and
   `circle.right`, the kind `right`,
   `person.register_right`, `circle_person.rights` and `entitled` retire,
   the membership feat's acceptance declaring `link` in place of
   `accept-invitation`, with the glossary, this page's rights
   paragraphs, the circle, person, membership and policy feats' pages, and
   `AGENTS.md`.
7. The checks: the powers check without rights, the registered person
   for every holder-scoped op, the legal rows' fingerprint; the e2e
   scenarios for withdrawal, erasure and a member's draw re-run under the
   new mandates, among them an associate who has left posting their own
   withdrawal with every mandate its org grants ended, a suspended member
   holding nothing granted to the root circle's members, and a law
   superseded by an appended row, a replay reading the old row before
   the new one's day. The move of the non-legal defaults out of the
   packs into the base template is the template work's, once it lands.
8. The root circle's rename, its own stream: `circle.assembly()`, the
   column and the literals become the root circle's in code, docs and
   settings pages, the org's own name for it staying its display name.

### Folds

A fold is the replay's evolve as the notary runs it today, in SQL
([one evolve, four places](#one-evolve-four-places)); expense's live
write runs its evolve in TypeScript, which replay equality holds equal
to its folds. Every command says
how its entry applies to the state before it: its
**fold**, in its slice's pg driver, a function of the
entry alone, `<schema>.<name>(entry jsonb) RETURNS void`, so the log
folded entry by entry into an empty database rebuilds the scope's
non-personal state ([trust](trust.md#one-server)). The entry is `{n,
op, actor, date, cause, payload}`, its payload as the log keeps it, each
personal value as its commitment, which the fold writes where the
handler wrote the value by `cella.commits`: it keeps the commitment in
`cella.commitment` and writes the column as erasure leaves it,
`redacted` where it is text or JSON and null elsewhere, since a folded
scope opens no commitment; a number a trigger takes no null in, as a
time entry's minutes, as one, the least it holds. A personal body's
snapshot is such a value, folded by `cella.body_folded`, which keeps its
commitment and leaves the body null
([personal bodies](../../apps/org/core/libs/body/index.md#personal-bodies)). A fold writes only its
own slice's schema, as its handler does, and another slice's only by the
fold that slice publishes of the write its handler called, as
`transaction.fold_record` posts the entry `record` posted; it reads
nothing but the entry and what its slice's SQL may read. It takes every
id, day and figure from the entry, never from a sequence, which a write
rolled back leaves a gap in, nor from the clock: `cella.verdict_date()`
reads the entry's date while it folds. An imported entry's date, in the
entry a fold reads and for `cella.verdict_date()`, is its effective
date, its record's original date, never the day it was imported
([imports](../../apps/org/core/notary/index.md#imports)).
Where it runs its handler's SQL, as core's `circle-policy` runs
`circle_policy.mandate_from` for a mandate policy adopted and the motion feat
`policy.adopt`, it pins the ids the entry names and refuses a result
other than the entry's, naming both; the triggers the handler's writes
fire fire again. What a handler changes its entry carries, a value its
own SQL does not derive from the state before it, such as a device's
label or a close's cutoff, among it: a write that changes more than its
entry says cannot fold, and its handler is fixed rather than its fold
made to guess.

A slice registers the fold of each command that writes its schema, its
own and those of the slices it extends, from its migration by
`cella.lets_fold(op, version, fn, owner)`, each argument a literal, the
owner itself and the function in its own schema, which `cella check
feats` holds as it holds `cella.lets_follow`. An entry's folds run in
one order: the command's own slice's first, then core's and the feats',
then the grafts', a graft joining fewer feats before one joining more,
each by name, as a handler writes its own state before the slices
extending it write theirs and a graft extends the slices it joins. A
forgone entry changed nothing and folds by none. An entry holds its
call's items ([plural calls](#plural-calls)), and folds them one by
one in the call's order, each applied item as the payload of its op's
folds and a refused item by none, so a fold stays a function of one
item. An entry whose payload
erases, as the notary carried out each `$erasure` it keeps, folds it
after its folds (`cella.fold_erasures`): each class it erased of its
subject loses its commitments and its columns are redacted by
`cella.redact`, as the vault loses its keys.

The founding, the log's first entry, carries the state the scope held
before its log: `cella.carry`, read inside its write once its state is
in, gives every registered state table's rows but a registry's, by the
table's name, each row without its generated columns, a decimal and a JSON value as their
text, since a payload holds no float, and each personal value marked, so
the log keeps its commitment and the vault its value; and the value each
sequence of those schemas reached. Before the founding's folds,
`cella.fold_carried` applies them as a replica loads a snapshot, with no
trigger and no key checked, each table's rows in place of what the
migrations wrote there, each personal value by its commitment, a number
that takes no null as one, and each sequence at its value. So a folded
founding holds every row the founding wrote, the roles and circles
Lanterne begins with among them. A **registry** is a state table its
slice's migrations alone write, alike in every scope a release migrates,
as the legal forms cella offers and their defaults: its slice declares
it by `cella.lets_registry`, and no founding carries it nor any fold
replaces it, so a log folds into each registry as the release it is
migrated to wrote it, never as it stood at the founding, and a policy
taking a default folds by the wording in force when it was carried
([updates](forms.md#defaults)). Its entry states the Refs of the
records it carries in too, read from those rows (`cella.carried_refs`),
which the reference index restates as it is appended, in a fold as in
the source ([references](#references)). Until launch a log is rebuilt, never
upgraded: migrations are rewritten in place and every database is
rebuilt by `cella db reset` (the operator's ruling of 23 Nov, nothing
is live), so a founding carried in a shape before its tables', a column
missing, as a row's currency, or an amount not in minor units, is
refused, naming its entry and saying to rebuild, never filled with null.
The carried state is an import whose author and date are unknown: the
founding's entry is about every row it carries, so each record has an
origin entry ([imports](../../apps/org/core/notary/index.md#imports)).

A fold is versioned as a guard is: a changed fold is a new version,
registered beside the old, which stays. `cella.fold (op, owner, version,
fn, since)` keeps each, `since` the first entry after it was registered,
and an entry folds by each owner's version in force at its number, the
newest whose `since` it has reached. So an entry written before a fold
changed folds as it was written, and two engines at different versions
fold one log to the same state; an engine lacking a version an entry is
under refuses to fold it.

`cella fold` folds a database's log into a fresh one migrated as the
scope's ([the CLI](../../apps/org/core/shells/cli/index.md)), one write per
transaction, by `cella.fold_log`, as the superuser under
`cella.unbound`. Every so many entries, at the end of a write, it records
a **checkpoint** in `cella.checkpoint`: the entry, its hash and the
state hash. A row hashes in its canonical form, `cella.state_rows`: its
table's name and the row as JSON text without its generated columns,
which their rows compute, a personal text column null where its value
is null, as one a later write cleared is, whatever the vault or the
fold kept for it before, since a payload keeps a null as null, never as
a commitment, and a fold writes it so; else a personal column as the
newest commitment the vault holds for its field and subject, or in a
folded scope the newest the fold applied, and as its value where
neither holds one, so a column that cannot hold `redacted`, which a
fold leaves null under its commitment, as a payslip's figures, reads
that commitment. The
state hash is **incremental**: each folded table keeps a multiset hash
of its rows in `cella.table_hash`, an LtHash16, 1024 lanes of 16 bits,
2048 bytes, the lane-wise sum modulo 2^16 of each term's BLAKE3 output
extended to that width under a key of its own (`cella.lthash`, the
notary's from 0.12.0), so the hash is independent of the rows' order. A
row's terms are its canonical form with each personal column
`"personal"`, a null text one null, and for each other personal column
`[field, subject, commitment]` where a commitment holds for it, else
`[field, the row's form, its value]`: since every row of a subject reads
its field's newest commitment, a new one changes the hash by the count
of that subject's rows (`cella.slot`) times the difference of two terms,
never by reading them. The fold keeps the hashes as it writes, by a
trigger on every state table that `cella fold` makes
(`cella.keep_hashes`), adding a row's terms where it inserts it,
subtracting them where it deletes it and both where it updates it, and by
one on the commitments it applies; only while it folds, `cella.folding`
on, so a row written around the fold leaves its table's kept hash as it
was. The founding's carried rows, which no trigger sees, are hashed from
scratch once they are in (`cella.rehash`). The state hash is the BLAKE3
of a line for each folded table, by name, its name, a tab and its hash in
hex, and a checkpoint reads it from the kept hashes alone
(`cella.kept_hash`), so it costs what the writes since the last one
changed, never the state's size. `cella.state_hash()` hashes every row
from scratch to the same value; `cella fold --compare` and the scale
tier's end check that the two agree, so a fold whose kept hash drifts
from its rows fails, naming the table. A fold resumes from a checkpoint,
whose kept hashes it checks against the checkpoint's state hash, never
hashing the state again, and verifies the log after it from
the checkpoint's entry (`cella.verify_log(after)`), never from the
first, so a re-fold costs what it folds, not the log's length. Its check
that every receipt names a verdict is bounded the same way: each receipt
keeps the entry that names it, which the notary writes with it as it
appends, so the check reads the receipts keeping an entry after the
checkpoint's, each one a verdict it walks, and still finds a receipt no
verdict names before the checkpoint, which keeps no entry, by the index
of those alone, without reading the receipts or the entries there, so
nothing it reads grows with the log's prefix. A slice is **folded** when every command it
names, among those the scope registers and its log holds, has a fold (`cella.folded()`); the state
hash and the compare read the folded slices and fail naming the others.
Every slice is folded: `cella check feats` refuses a command with no
fold, a command-less graft registers a fold on each op on which it
writes its schema, and a slice whose rows only a founding carries, as
account-membership's terms, folds by the founding's carry, so the
compare reads its rows too. Every write that posts carries its entry as the
journal shows it, its date, its label and its lines (`logged`). A
person's own words, a motion's title and text, a message, a comment,
are personal data of their writer: the log keeps their commitments, the
vault their values, so the fold writes each as `redacted` and the
compare reads its commitment on both sides. A document's content is the
coop's text, not personal, so an edit's entry carries its update's
bytes and a version's its snapshot, and the fold rebuilds both. `cella
test e2e` folds each scenario's log after it and compares, so a write
whose entry carries less than it changed fails the day it is written. A
scenario that stages state around the notary, as only the host may,
undoes it before it ends; one whose logged writes then build on what it
staged, which no log can rebuild, says how its fold fails and why in a
line `// unfolded: <how>: <why>`, the how one of `a write stops it`,
`its log does not verify` and `its rows differ`, and its log is still
read: the run checks it alone, every write naming the circle it must
(`_e2e/replayed.ts` with no fold), then tries its fold, and the scenario
passes only where the fold fails as its line says. A fold that matches
row for row fails it, since its line no longer holds, and so does a
fold failing another way than its line names, a failed clone or
migration, or a replay that differs. Today a write stops editor's, which carries its documents in,
forms', which offers a form's new wordings as a release's migration
would and folds its own log into a database holding them, and
install's, which stages feats available that Lanterne's founding
installed, so a fresh scope's install, in founding, folds instead; and
notarised's log does not verify, since it registers a test's effect
that its logged effects follow. A scenario that
needs a role makes it and seats its holder by a motion it carries,
`circle:role:make` and `circle:seat:add`, and ends a tenure by
`circle:seat:remove`, as role-seat does, and folds: provenance and
requirements make Web's lead role so, and withheld hands Brand's print
buyer role from Sofia to Inès, who is no member. The vault's
sweep redacts a restricted class once its clock runs out, on no write,
so the log holds no entry for it, and a swept scope folds to the
commitments the sweep has since redacted.

## Policies

A **policy** is one binding sentence a circle adopted by motion. It is of
one of three kinds: a **mandate**, who may do something; a **rule**, what
else the coop agreed; a **procedure**, how a circle decides. Its legal
wording is the sentence that binds, each value in it marked once by a
name, `{name: value}`:

```text
Associations and small coops pay the solidarity rate, {rate: 20 %} below the rate card
```

The value's type is how it is written: `3 000 €` or `3 000 EUR` an amount in the minor units of its currency,
`20 %` a share, `2026-01-01` or `1 January 2026` a day, `10` a number; a
value named `role` or `power`, or ending so, a role's or a power's id;
anything else text. A policy may carry a friendly wording beside the
legal one, in plain words, which never binds and marks no value, so a
value exists once.

A **rule**'s value that is ordered, an amount, a share, a day or a number,
declares which way is stricter after a bar, `| more is stricter` or
`| less is stricter`, so a policy that tightens a rule can be told from
one that loosens it; a text, a role or a power has no order and declares
none. A rule's ordered value with no direction is refused when its
motion is proposed and again when it is adopted. The direction is in the
legal wording and the register (`policy.value.stricter`), never in the
sentence as it reads:

```text
Each associate subscribes at least {account_minimum: 20 | more is stricter} shares
```

A rule may mark no value, and then binds by people's judgement alone: no
guard reads it.

**The register** is org's core library `policy` (`core/feats/policy`), with
its schema `policy` ([its doc](../../apps/org/core/feats/policy/index.md)). It
keeps every policy: its circle and kind, its wordings, its values, the
motion and the command of it that adopted it, by which it is named
(`m-2026-013/1`), the day it applies from, the day it ends, the
policy it replaces, the motion's command that ended it, the procedure
by which alone it is changed, if it names one, and the default policy it
takes, if any; and the legal forms cella offers. It is a
core's, as the notary is, so it knows no feat: a motion is named by its
id, and no foreign key leaves the schema. Unlike the notary, it has rows
written at run time, and two functions write them all, `policy.adopt`
and `policy.end`, which run with their owner's rights and which only the
app may call, inside the write of the command that adopts or ends the
policy; its tables are state tables, so the notary's trigger refuses a
row outside a write. A slice's SQL may read the register's
policies and values, never `policy.wording`, which `cella check feats`
refuses and the guards role is granted nothing on. A guard may quote a
policy in the reason it refuses, by `circle_policy.says(id)`, the
sentence as it reads to whoever may read it, and decides by its own
columns alone.

**Adoption** is a command a motion carries, `policy` in `motion.carries`,
which the motion feat registers itself, since a policy is a sentence a
circle adopts and only its circle's motion may adopt it: proposed with
its kind and wordings, checked sound as the motion is proposed
(`motion.asks`), and carried out once the motion passes as the motion
feat's `motion:policy:adopt`, which cites the motion. The policy is its
motion's circle's, applying from the day the command names or the verdict
date, whichever is later. A policy replacing another of its circle and
kind ends that one the day it applies. **Ending** one is a command too,
`end` in `motion.carries`, carried out as `motion:policy:end`: a motion
of the policy's circle ends it on the verdict date.

**A protected policy** names the procedure by which alone it is replaced
or ended, its adoption's `protected` argument, which the register keeps
by the procedure's name (`policy.policy.protected`). A motion that
replaces or ends it is refused, as it is proposed and again as its command
is carried out, unless it is decided by that procedure or a stricter one,
and its refusal says which it needs. A procedure is at least as strict as
another when every count that passes by it passes by the other too: the
same method and roll, a quorum and a share no lower, and every veto the
other gives (`motion.as_strict`,
[protected policies](../../apps/org/feats/motion/index.md#protected-policies)).
A policy naming a procedure looser than the one its own motion is decided
by would protect it from nothing, and is refused; one stricter, or one
neither stricter nor looser, protects it. Rights, and mandates that hand
out mandates (granting, revoking and seating), start protected: Lanterne's
founding motion adopts them protected by its extraordinary assembly's
procedure, so a motion ending a right is decided by it.

**A motion's requirements are the procedures on its mandate's chain**,
never one the motion chooses. A procedure rides on a mandate, a value of
its policy (`{procedure: ordinary}`), and passes down the chain to every
mandate issued under it: what a mandate's chain asks is the nearest
procedure stated on it, the mandate's own or else what its parent's
chain asks, and a mandate stating one states one at least as strict as
what its parent's chain asks, so the nearest is as strict as every
procedure on the chain. Each command a motion carries acts under the
collective mandate its circle holds for the command's power, the first
standing; a motion's requirements are what the chain of each asks, and
the procedure protecting each policy it replaces or ends. It is decided
by the one of them as strict as all the others, or by its circle's
procedure where none asks one, whatever its proposal names; one whose
requirements no one of them meets, as consent beside a majority, is
refused (`motion.required`,
[motion](../../apps/org/feats/motion/index.md#circles)).
A procedure may consult a circle (`{consult: coordination}`): a motion
decided by it closes only once someone seated in that circle has said
something on its deliberation, where the consulted circle's seats speak
as its own do
([the roll](../../apps/org/feats/motion/index.md#the-roll)).

**A legal form supplies default policies** ([legal forms](forms.md)). A
form, a SCOP SARL in France first, is a set of ready-made policies the
register keeps (`policy.form`, `policy.default`), each with the law it
states, by its article, or none where it is cella's practice, and the
day a coop lawyer reviewed it, empty for every one until the pilot. A
policy **takes** a default, its adoption's `takes` argument
(`policy.policy.takes`), only worded and protected as the default reads:
the register refuses one that differs, and the motion feat refuses it as
the motion is proposed. A coop takes its form's defaults at founding,
as Lanterne's founding motion does, and **leaves** one by motion,
replacing the policy that takes it with one that takes none, or ending
it. The register reads each default's standing in a circle,
`policy.standing`: taken, updated (cella has since changed its wording),
left, by the motion's command named, or not taken. A form changes only
with cella, which offers its defaults again (`policy.offer`); an update
changes no policy, so a default taken stands as updated until a motion
takes the new wording, and a default left stays left, never silently
restored. The circle's page, the motion's page and the statutes show
every default the coop left and by which motion. Cella offers the
forms; it never chooses one.

**Values bind where they are read.** The feat that reads a kind of
policy copies its values into typed rows of its own as the policy is
adopted, on the same verdict date, so a guard reads a real column, never
the sentence: a feat's write the adoption calls, or carries once it
settles, through the graft joining that feat to `motion`. A guard never parses a wording, and reads the
register only to know which policies are in force. So a procedure policy's
method, share, quorum and ballot are copied by the motion feat into
`motion.procedure`, which a motion is counted by
([procedures](../../apps/org/feats/motion/index.md#procedures)); the
procedures a scope starts with, consent, majority, two thirds and
election, are built in, and name the policy that adopts them once their
scope's root does, and no other circle's policy. A mandate policy's grantee, a role, a circle's members or a circle, power, limit
or budget and procedure are copied by core into `circle.mandate`, which
`circle_person.may` reads for a role's or a circle's members' and the motion feat for a
circle's, and a right policy's right, power and limit into
`circle.right`, which `circle_person.entitled` reads, through the motion feat, whose adoption
and ending of a policy are the motion feat's with core's copy
in the same write
([mandates](../../apps/org/core/feats/circle/index.md#mandates)). A new
circle's default mandate bundle is read from the same rows: the mandate
policies of the assembly on the members of every circle, who read
their circle's records, and on the roles every circle has (`*`), which
act on them, by `{scope: own}`, so a coop changes the template by adopting and ending
such policies, and a circle created by motion holds its own copy of the
bundle in force that day, which its creation's entry carries, so a
later change of the template reaches only the circles created after it. Open books is one mandate
policy of the assembly, `read` on the members of the assembly with no scope
([the default bundle](../../apps/org/core/feats/circle/index.md#the-default-bundle)),
and one rule of the assembly marking its disclosure values,
`disclosure_contributors`, `disclosure_largest` and `disclosure_two`,
which core copies into `circle.disclosure` in the same write, as it does
a mandate's, and the analytics port reads: what of the totals of
members' figures every member reads, and what is withheld
([open books](../../apps/org/core/feats/circle/index.md#open-books)). No
contract fixes those values; a coop that adopts no such rule shares no
such total beyond its readers' own rights.

A rule whose values are named for a feat, as `account_minimum`, is that
feat's to read, and marks every value the feat reads of it. The capital's
terms are the account feat's rule (`account_share`, `account_minimum`,
`account_instalments`, `account_delay`, `account_repayments`, and the
highest rate of interest on capital, `account_interest`, which a rule
may leave out), copied into `account.terms`; the work share's terms the
returns feat's (`returns_salary`, `returns_hours`,
`returns_equal`, `returns_capital`, and `returns_interest`, the
rate terms adopted before the capital's held it carry, read through
`account-returns` only for a year no capital terms set one), copied
into `returns.terms`. The adoption's own write reaches only the grafts of
the feats that carry it out, so these are copied by a reaction: once the
adoption settles, the graft joining the feat to `motion`
(`account-motion`, `motion-returns`) carries the feat's own write,
`account:terms:adopt` or `returns:terms:adopt`, which cites the motion
and copies the values on the same verdict date. So that no rule is
adopted whose values its feat would refuse, the same graft's guard on
the proposal checks them as the feat does (`account.terms_flaw`,
`returns.terms_flaw`). Terms are replaced by later terms, never ended,
since a coop always has its terms.

**The statutes are the coop's policies in order**, generated and never
written. A document may be generated from a circle's policies
(`document.generated`): its template is the fixed text of the coop's
legal form, with a `policies` block where they read, and each policy of
the circle in force reads there in its legal wording as it reads, a
replacement where the policy it replaces read; a `departures` block
reads, one line each, every default of its form the circle left or
never took, and the motion's command that left it. The statutes are the
assembly's. A policy's adoption or ending writes no document, since
only the grafts of the feats carrying it may extend it; once it settles,
`document-motion` carries the document feat's `document:document:generate`,
which cites the motion, generates the document from the policies in
force on the day the change applies, and saves and adopts it as a new
version in one write, whose log entry commits to the version's hash.
So the statutes are frozen at each adoption, and every earlier version
still reads. The document feat's guard holds the version to the
register: every policy of the circle in force that day reads in it, and
no other of its policies. A generated document is never edited,
versioned or adopted by hand
([generated documents](../../apps/org/feats/document/index.md#generated-documents)).
Minutes, contracts and letters stay ordinary documents, edited and
adopted as their own text.

A circle's page lists its policies in force, each as its legal wording
reads, with the motion that adopted it and its days (the motion feat).
A row-level policy, which says which rows a reader sees
([SQL](#sql)), is always called that, and is never a policy.

### Templates

**A template is a motion's actions, generated.** The motion feat's
generator builds a coop's template from four parameters: its legal
form, its kind, its size, and whether it keeps its books in cella from
its founding. A template is an ordered list of motion actions of the
kinds `motion.carries` registers, named by the generator's version and
those parameters, `scop-sarl-fr/worker/small/later@1`, and hashed, the
BLAKE3 of the list as canonical JSON, so the same parameters at the
same version and the same defaults give the same list and the same hash
on every run. The generator refuses a combination it lacks, naming the
parameter and what the form offers
([the generator](../../apps/org/feats/motion/index.md#templates)).

- **Its policies take defaults**: each policy a template carries takes
  a default of its form at its wording, the law's and cella's practice
  alike ([legal forms](forms.md)), so `policy.standing` says where a
  coop left it, but a medium coop's coordination circle arranging its
  own features, which names a circle no other coop has. Its installs,
  circles and roles are the coop's state once carried out.
- **No person, no class**: a template names no person and grants no
  support; its grants are mandates on a circle or a role, and the form's
  rights.
- **The founding names it**: the founding names the template its
  founding motion started from, if any, by the generator's version, its
  parameters and its hash, and its guard refuses one whose parameters
  name another form than the founding's
  ([trust](trust.md#one-server)).
- **Adopted later by one motion**: a coop founded from no template, or
  an older version, proposes from one in its root circle, of the form
  its founding names and no other; the template is expanded against the coop's state, an action already in force
  dropped and a policy it would replace named in `replaces`, and the
  motion names the generator's version, the parameters and the hash of
  the expansion it was offered. Members amend it as any motion.
- **An adoption reads as one grouped change**: every action a motion
  carries cites it, so the motion's page shows the template it started
  from and, once closed, every entry its close carried, in order: one
  grouped change, with no entry kind of its own.
- **A new version changes no coop**: a release that changes the
  generator gives it a new version; what a coop adopted stands.

### Settings

A **setting** is a value a coop or a circle sets for itself, never one
person: whether its comments take reactions is the first. Settings are
the one sanctioned use of a registry for what slices offer, and it is
used sparingly: core circle keeps `circle.setting`, the settings slices
register by `circle.register_setting(name, default, owner)`, a name
the slice's that registered it first and refused to any other, even
the later of two registering it at once, the refusal asking for another
name, and each
circle's value of each, which a circle inherits from the assembly, the
root, where it sets none, the assembly's being the coop's. A value
changes by a rule the circle adopts by motion, its value marked as
every rule's is, and core's graft joining the circles to the register,
circle-policy, copies it into the circle's row at adoption, so a guard
reads `circle.setting_of(circle, name)` and never a policy's wording
([circle](../../apps/org/core/feats/circle/index.md#settings)). A slice
offers a setting only where the operator ruled one; a preference of one
person is no setting.

## Feat flags

A feat's `feat.toml` names it, its category, the feats it requires, its
group, the sidebar section it opens in (home, governance, office, work,
payments, ledger, equity, or platform, which is Settings' own sidebar),
whether it is built in, the rung it arrives at, the grafts it
declares and its change flags ([flags](#flags)).

Its **category** (`category`) is the label a coop finds it under, by who
in the coop uses it: governance, business, operations, people, finance
or office. Its **requirements** (`requires`) are the feats it must be
installed with, as bill, expense, invoice, payslip and returns require
account and transaction: no invoicing without the books. Categories and
requirements help a coop find and install feats; they are no
architecture. A requirement is never an import, and is checked at
install: an install naming a feat whose requirement the coop has not
installed, and does not name with it, is refused
([installing](../../apps/org/core/feats/circle/index.md#installing)).
`cella check feats` refuses a feat without a category
or with one not of those six, a requirement
that names no other feat of the app, and a feat's package depending on
a feat it requires, as on any other feat. Groups are for navigation only; they are a field, not
directories. A coop enables the feats it uses; a disabled feat's pages are
not served and its jobs and subscriptions go inert. Built-in feats are
always on.

## Flags

The coarse flags are core's, out of what a coop installs and what each
circle uses of it, so a feat ships in a release and stands in front of
nobody until a coop turns it on ([releases](operations.md#releases)).
Three say it, each apart
([features](../../apps/org/core/feats/circle/index.md#features)):

- **installed**: a feat the coop has not installed by motion, and its
  `feat.toml` does not mark `builtin`, is no feature of its scope;
  `circle.installed()` reads core's three, `circle`, `person` and
  `policy`, and every feat of the catalogue installed or built in.
- **shown**: a circle's sidebar draws only the groups of the coop's
  layout it shows, `circle.shown`, less the menu items it hides,
  `circle.hidden`, as `circle.features` spells them
  ([the shell](../../apps/org/core/libs/ui/index.md#components)); that
  is display alone and changes no write.
- **enabled**: a feat's write in a circle that has not enabled it,
  `circle.enabled_feature`, is refused by core's one guard of enabling,
  a graft's where any feat it joins is not enabled, and a retired
  feat's in every circle.

A change inside a feat, not yet whole, sits behind a **change flag**,
finer than install, layout or enabling, since none of them waits on one
change. A scope is its database, so a change flag ships in a release
and stays off in every scope until the operator turns it on in one:

- **declared** in the feat's own `feat.toml`, `flags = ["split"]`, each
  a lowercase word or words joined by hyphens, beside its [feat
  flags](#feat-flags), never in core's tables, which hold the coarse
  ones. `cella migrate` writes a row, off, into the notary's
  `cella.flag` for each flag the build's feats declare, and drops one
  no feat declares any longer, its setting with it
  ([the notary](../../apps/org/core/notary/index.md#surface)).
- **read** by the feat alone: its server by `flagged(db, '<feat>',
  '<name>')` in `@cella/org-db`, its SQL by `cella.flagged('<feat>',
  '<name>')`, and its client by `useFlag('<feat>', '<name>')` in
  `@cella/org-ui`, from the flags the shell reads with every page
  (`shell`, handed down by the root's `provideFlags`). Each refuses a
  flag the build does not declare, never reading it as off.
- **turned on** by the operator, for one scope, by `cella flag on
  <feat> <name> [--url URL]` (`cella.turn`, which only the database's
  owner may call), and off by `cella flag off`; never by a member and
  never by motion, since it governs no one's rights, so no entry
  carries it and a fold's database holds none
  ([the cli](../../apps/org/core/shells/cli/index.md)).
- **removed** once the change is whole: the flag and the branch it
  chose between go in the commit that finishes it, never left standing
  once nothing reads it.

- *enforced* (`cella.flagged`, `cella.turn` at run time; `cella test
  slice db`): a change flag is read and turned only where its feat
  declares it, and turned only by the database's owner.
- *enforced* (`feat-check`): a feat reads only its own flags, each one
  its `feat.toml` declares, by `flagged`, `useFlag` or `cella.flagged`
  naming itself, outside its `_tests/`; a read naming another feat, a
  read by a graft, a plugin or core, a read of a flag the feat does not
  declare, and a flag not a lowercase word or hyphenated words are
  refused by file and line. A declared flag nothing of its feat reads is
  refused, naming the feat and the flag and saying to remove it with the
  branch it chose between, so a whole change takes its flag with it. A
  read built at run time, its feat or name no literal, no tool sees.
