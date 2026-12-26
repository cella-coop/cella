+++
title = "Plugins"
updated = 2027-01-01
+++

# Plugins

Feats name no peers. Each declares **sockets**, what it accepts, and
**plugs**, what it offers. A plugin goes from an **owner** feat to a
**host**: it binds the owner's plugs into the host's sockets, writes
only through the owner's api, and holds no memory. Once it must
remember, it becomes a [graft](grafts.md). Every tie is a folder,
`plugins/<owner>-<host>/`, so `ls plugins/ grafts/` is the integration
map. The checks that hold a plugin are under
[Grafting](axioms.md#ii-grafting), each labelled; every plugin below is
*proposed* but `timesheet-employment`, the first built, and `plugins/`
and the registry that runs a plugin are built: the checks refuse what would give one memory
([graft or plugin](grafts.md#graft-or-plugin)), and the shell's registry wires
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

## First plugins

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

## Posting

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

## How a plugin acts

The registry `cella registry` writes from the org's `app.toml` lists
the plugins beside the slices, each side's in the registry beside its
slices' (`plugins`): a plugin's tie, the `tie` its `./app` exports, and
its effects, the `plugin` its `./api` exports, written only where the
org installs both its feats. The shell's registry wires them as the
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

## When a plugin acts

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

## Rules

| | |
|---|---|
| Peer-agnostic | A feat's sockets and plugs name only core's types and its own: `feat-check` refuses a socket declared under another feat's name, and a file of a feat's models declaring a socket, or of its `./bindings`, that imports another feat's, a graft's or a plugin's package, naming the file and what would fix it. |
| Embeds | Not plugins: core's editor has one generic embed socket, typed on a core Ref, so file, every feat's card, and later sheet and deck plug straight in ([embeds](shells.md#embeds)). |
| Joints only | Only plugins and grafts name two feats: `feat-check` refuses a feat's TypeScript naming another feat by its op or by its schema in a query, by the file, the line and the feat, saying to move it into the plugin or graft joining them ([I. Sealing](axioms.md#i-sealing)). |
| Direction | A plugin goes from an owner to a host. Both directions between two feats may exist, as two plugins, each owned and kept by its side. |
| Barrels only | Of its owner and host it imports only its two generated barrels, `@cella/plugin/<owner>-<host>/client` (the owner's plugs, its `./bindings`, and the host's sockets, each `socket(…)` its `./models` exports) and `/server` (the owner's api, its slice as `owner`, and the host's public domain events, its ops in `public.json`, as `events`, each a handle, `domainEvent(op)` in `@cella/org-db`, by its noun and verb, as `events.itemAgree`), and depends on no feat and no graft. `cella registry` writes them per build, from the org's `app.toml`, into core's `registry/` as the package `@cella/plugin`, for each plugin whose two feats it installs; `cella check registry` refuses a barrel it no longer makes, and `feat-check` any other import in `plugins/`. Only plugins depend on the barrels, and only the barrels re-export another package of the tree. |
| Owner's writes | It writes only through the owner's published writes, as the acting person. |
| Host's sockets | It binds only into the host's sockets, and hooks only the host's public domain events. |
| Public | Only domain events and commands declared public can be hooked, guarded on or imported, and only they are fingerprinted ([Evolution](axioms.md#v-evolution)). A host declares the ops of its public writes in its slice's `public`; `cella check public` refuses an op another slice guards on, runs or reacts to that its feat leaves out, and a public request that lost or changed a member. What the shells expose is a separate flag, served. |
| No memory | `sql-check` refuses SQL in `plugins/`, `feat-check` commands, handlers or state there, and `writes` any write its TypeScript makes. |
| Promotion | A plugin that must remember becomes a graft, in its own commit: Lakos's escalation, made checkable as far as the no-memory checks refuse the plugin that remembers; the commit is review's. |

## In code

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
([IV. Composition](axioms.md#iv-composition)).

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

## Attachments

Core's `blob` feat stores bytes once, and gives every record an
attachments socket, as core gives every record fields
([blob](../../../apps/org/core/feats/blob/index.md)). A blob holds an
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
([sockets](../../../apps/org/core/notary/index.md#sockets)). The host
writes no attach command, guard or fold of its own. Employment's socket
names `hire-worker`, so whoever hires keeps a worker's employment
records, of class payroll; membership's names `file-record`, a
mandate the org grants scoped to its holder, so a member files their own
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

## Custom fields

A field socket is a socket too: a record accepts extra fields of core's
types, text, number, money, date and Ref. Core's `field` feat is the
field store and the field engine
([field](../../../apps/org/core/feats/field/index.md)). A feat whose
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
([analytical contracts](sql.md#analytical-contracts)), and never by the circle
kept with the value at its fill: a record that moves circle takes its
values with it ([permission propagation](grafts.md#permission-propagation)).
Every part of the engine is built but field plugs.

| | |
|---|---|
| User-defined | Made by people, kept in core's field store. |
| Field plug | Values a slice keeps in its own schema, keyed by the record's Ref; *accepted*, none yet. |

- *enforced* (`feat-check`): **A field socket names only core's field
  types**, as a list of words: a socket naming another type, or its
  types other than as words, is refused, and **names one of its own
  feat's powers**, one its SQL registers, as an attachments socket does.
