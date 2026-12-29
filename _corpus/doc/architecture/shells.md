+++
title = "Shells"
updated = 2026-12-28
+++

# Shells

A shell is core's. It builds one interface from the contracts slices
declare: commands and queries in the server's api, views and plugs in
the client's api, and models with their sockets. So a new transport
touches one shell. Each coop's shells are compiled from its `app.toml`:
building is installing ([Composition](axioms.md#iv-composition)). There are
seven, web, rest, graphql, cli, mcp, docs and analytics, and one
pipeline, [operations](#operations), changes which slices they compose.
Today the web shell, the cli shell, the MCP shell and the analytics
shell run, each a package in its place, `core/shells/<shell>/` ([the
analytics shell](analytics-shell.md)); what follows is the target, *proposed* but where a clause is labelled under
the axioms.

## Web

The app members use in the browser: a SvelteKit app whose routes and
server calls are generated. It turns each slice's views into routes,
matches its plugs to sockets in a registry, turns its commands and
queries into remote functions, and runs its models in the browser for
optimistic updates.

| | |
|---|---|
| No hand-written routes | Views mount on core's four specs: card, collection, page and dashboard. `ui-check` refuses a route's own `load`. |
| Typed plugs | Each plug meets its socket at build, matched by type. `cella registry` refuses a plugin's plug whose socket its host's models do not export, a socket one plugin plugs twice, and two feats offering one embed kind, before the type check runs ([IV. Composition](axioms.md#iv-composition)). |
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

### Embeds

Core's block editor ([the body](../../../apps/org/core/libs/body/index.md#embeds))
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
collection's read, as Linked from does ([references](feats.md#references)): a
record the reader reads draws by its plug, one they do not as
Restricted, never by its title, and a kind no plug offers, its feat
retired or pruned, as unavailable, by its Ref alone
([Evolution](axioms.md#v-evolution)). The slash menu offers each plug once, and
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

## Rest

HTTP for other software: one path per call, described by OpenAPI. Each
query is a `GET` path and each command a `POST`, both described in
`openapi.json` from their shapes. The web shell serves both under
`/api/` as the session's person: every query a slice serves at `GET
/api/<slice>/<query>`, its argument the query string, validated by the
query's schema, and every command at `POST /api/<feat>/<verb>`
([remote functions](package.md#remote-functions)).

| | |
|---|---|
| Refusals | Calls are plural: 200 when anything applied, 422 when nothing did, each refusal with its rule's reason and fix. |
| Retries | Every command takes an idempotency key, so a retry never writes twice. |
| No versions | Public contracts only expand ([Evolution](axioms.md#v-evolution)), so there is no `/v2`. A fingerprint replaces it. |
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
calls](record-changes.md#plural-calls)).

A command's post carries its idempotency key as the `Idempotency-Key`
header, a text the client picks. A post repeating a key its person
posted, while the shell keeps it, starts no run: it is answered what
the first is answered now, the signature its run waits on or its
outcome, so the log holds one entry however often a client retries.
The same key with another body, or at another path, is refused 422
naming the key, and a post with none runs each time. The key is its
person's and never enters the log; the web shell keeps it beside the
relay's runs, for a day
([over HTTP](../../../apps/org/core/shells/web/index.md#over-http)).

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
field that carries it ([money](locales.md#money)), and the description writes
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
holds ([enforcement](../enforcement.md)). A value its form cannot read, as a status no task takes, is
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

## GraphQL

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

## CLI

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

### User commands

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
client ([open](open.md)) lands on every member's terminal. *At run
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
and addresses](../trust.md#keys-and-addresses)): a run opens a session by
signing the server's challenge ([a session's
opening](../signatures.md#a-sessions-opening)) and keeps its cookie in
memory alone, so no bearer secret is left on disk, at the cost of one
more round trip a run. The scope's address the session's opening names
is the one the run checks every message it signs against.

**How a person's key comes to the terminal.** `cella device enrol
--label <label>` makes a fresh Ed25519 key held as the operator picked
for an agent's on 16 Dec 2026: its seed in the operating system's
keystore under the service `cella` and the person's address, never a
file, the server never holding it. It is enrolled by the person's
current key, as trust rules, by the pairing a new browser's sign-in
offers ([person](../../../apps/org/core/feats/person/index.md#devices)):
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
([person](../../../apps/org/core/feats/person/index.md#commands)): `cella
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
of its own in [signatures](../signatures.md#a-devices-algorithm), with every
device's line naming its algorithm. **Built: the OS keystore**, as the agent's key ([agents](agents.md))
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
calls](record-changes.md#plural-calls)). The record flag is the slice's own name, its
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
([reading](graft-placement.md#reading)), then rolls it back before `cella.submit`, which
settles no rehearsal, so nothing is signed or appended and the notary
judges nothing (`dry` in `@cella/org-db`'s `Deps`). It
answers what would apply and what would be refused, each refused item
by its place with its reason and fix, 200 or 422 as the real call
would, and names each guard the notary registers for the op,
`unjudged`. The handler's decide judges the rules most of them compile
from ([rules, enforced twice](record-changes.md#rules-enforced-twice)), and a slice's
trigger refusing a row as the state is written refuses the dry run as
it would the real call, since a trigger judges the row by what it
carries and what its writer reads, never by reading back what the write
itself wrote, which its reader may not read: the journal's period check
judges an entry by the date on its own row
([account-transaction](../../../apps/org/grafts/account-transaction/index.md));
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

## MCP

Tools for agents: the served commands and queries as three broad MCP
tools, `calls`, `call` and `ask`, read from the coop's own description
of its calls, `openapi.json`, so one shell serves every coop, each agent
acting as itself ([agents](agents.md),
[the MCP shell](../../../apps/org/core/shells/mcp/index.md)).

| | |
|---|---|
| Why MCP | It fits cella's case: remote agents, authentication per agent, and the coop in control. A local agent with a shell can use `cella`. Both are generated from the same calls. |
| Lean | Few broad tools: plural calls and paginated results keep the surface small. |
| As itself | Each agent signs in and signs every write with its own key, and the notary checks its operator and its agent's mandate ([every agent has an operator](agents.md#every-agent-has-an-operator)). |
| Transport | stdio: `cella mcp` runs beside the agent and holds its key, as MCP has a stdio server take its credentials from its environment. The operating system's keystore keeps the key, the Secret Service on Linux, never a plain file, across the shell's restarts and the machine's, and the shell signs with it unextractable in its own process; any program running as the person can read it out of the keystore, so it is not non-exportable, which only hardware makes a key, and the notary verifies hardware's P-256, though no shell keeps a key there yet ([signatures](../signatures.md#a-devices-algorithm)). Its operator enrols it once (`circle-person:device:enrol`) and revokes it (`circle-person:device:unenrol`); the server holds no agent's key. B follows when a hosted client needs it: an OAuth 2.1 resource server whose token names only the agent and the coop, bound to the agent's key, every write still carrying that key's signature ([how an agent authenticates](../26-12-07-mcp-auth.md#the-pick)). |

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

## Docs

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

## Analytics

Dashboards over the facts slices publish. Every collection offers one,
and Reports, office's, holds dashboards over any facts. Each
collection's fact query becomes a fact and a dimension, each graft's
bridge query a named join, and each dashboard view a dashboard. How the
analytics shell runs today is [the analytics
shell](analytics-shell.md); what slices publish to it, [analytical
contracts](sql.md#analytical-contracts).

### A snowflake per fact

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

## Operations

Every change to a coop's composition runs one pipeline, on the coop's
own server: plan, check, build, rehearse, switch and verify. Every step
is logged, and a failure before the switch changes nothing; on a
failure, verify rolls back to the previous generation and its snapshot.

### Who may run it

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
| Support access | A support mandate, granted by motion: a named outside person at a support organisation holds one role in one circle, the role's mandates and their scopes and no more, so a role holding `read` alone is read-only diagnostics and one holding an admin's powers admin, until a day at most 30 days on; a later motion ends it sooner, and one granting it again renews it. It is no seat, so it gives no vote. Its holder signs every write with their own device key, as anyone does, and every write is an entry naming them. No backdoor, no shared credentials ([support mandates](../../../apps/org/core/grafts/circle-person/index.md#support-mandates)). |
| One cella | The pipeline is `cella install`, `cella upgrade` and `cella retire`, beside the slices' calls in the same tool. |
