+++
title = "Feats"
updated = 2027-01-01
+++

# Feats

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
person the org deals with, is not one: most contacts are organisations,
so `contact` is a top-level feat of its own, and a person among them is
no person of the org. What everything grafts onto belongs in the
parent's core, not in a feat.

A feat's name is unique in its app, at any depth, since it names its
schema and the grafts that join it; `cella check feats` refuses a second
one.

## Circles are core

Circles, roles, tenures and mandates are core, as groups are in standard
RBAC: every feat builds on them, so none is a feat of `feats/`.
`apps/org/core/feats/circle` is a core feat of org's core, with SQL, a shell
slice and commands of its own: the circles and their roles, the grantees and mandates, and
the members of each circle and the tenures of each role, with the seats
read from them. Its tables are in the `circle` schema, which every feat's
and graft's SQL may reference as it references `cella.*`; its commands,
`circle:circle:create`, `circle:seat:add` and `circle:seat:remove` among them, are
named for it and declared in its `models/commands.ts` as a feat's are,
and any slice may guard them. It knows no feat, nor the people: who may
use a power, `circle_person.may`, and the authority every read asks
read the seats and the people both, so they are core's graft
`circle-person`'s, which joins them ([who may
act](../../../apps/org/core/grafts/circle-person/index.md#who-may-act)).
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

Circles know no policy. A mandate, open books' disclosure
values, the publication and the org's particulars are each copied from a policy as it is
adopted, and the circles keep them in their own tables by the policy's
id; the legal mandates of the org's legal form they read through the one
function registered with them (`circle.register_law`, `circle.legal(day)`);
what reads the policy and the law is the core graft joining the circles to the
register, `circle-policy` ([core grafts](#core-grafts)).

## People are core

People are core as circles are: every feat comes to name them, as a
comment's author, a mention, a task's assignee or an expense's claimant,
so none holds them. `apps/org/core/feats/person` is a core feat of org's core
with SQL, a shell slice and commands of its own: the people, their
devices and the keyring that checks every signature, whom the org knows
on a day (`person.known`), and the inbox, what waits on the acting person. Its tables are
in the `person` schema, which every feat's and graft's SQL may reference
as it references `circle.*`, a foreign key into `person.person` among
them; its commands are named for it and declared in its
`models/commands.ts`. It knows no feat: membership, employment and contact are
feats of the app whose rows name a core person, as a feat's rows name a
circle, and membership and employment each register what bars their
people's seats with core's graft `circle-person`
([person](../../../apps/org/core/feats/person/index.md)). No graft joins
`person`, and `cella check feats` refuses one that does
(`tools/_tests/tree.test.mjs`); what joins the people to the circles
is core's graft `circle-person` ([core grafts](#core-grafts)).

The notary is not a feat but a layer under every feat: the `cella`
Postgres extension, a package of org's core (`apps/org/core/notary/rs`),
which every feat's SQL calls and every write passes through. It holds no
collection and has no writes of its own. Moving a scope's notary is moving
its database to another host, which arrives at rung 6
([ratchet](../ratchet.md)).

## Core grafts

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
([migrations](sql.md#migrations)).

`cella check feats` holds a core to it, the core feats' packages, SQL and
slices alike. A core feat is a package in its core's `feats/`, its SQL
beside it, and a core library one in `core/libs/<lib>/`, the notary, in
`core/notary/`, among them with its SQL. `tools/feat-check.mjs` refuses
a package under a node's `core/` outside its `feats/`, `grafts/`,
`libs/`, `notary/`, `registry/` and `shells/`, a core feat's package
or a core library's depending on a core feat's or a core graft's, a core
library's depending on a feat of its app, a core graft's depending on
a core feat it does not join, and a core feat's or a core graft's
package that is not laid out ([laid out](package.md#laid-out)) (`tools/_tests/tree.test.mjs`);
`tools/sql-check.mjs` refuses a core feat's SQL that names another core
feat's schema, whatever its package depends on, and a core graft's that
names a core feat it does not join (`tools/_tests/core.test.mjs`); and
the shell's registry refuses, as the shell loads, a core feat's slice
extending another core feat's collections, which only a core graft
joining both may (`apps/org/core/shells/web/src/lib/server/slices.ts`).

Org's core holds two. `circle-policy`
([its doc](../../../apps/org/core/grafts/circle-policy/index.md)), joining
the circles to the register. It reads a policy's values from the
register and issues them by the circles' writes as the policy is
adopted (`circle.issue`, `circle.disclose`,
`circle.publish`) and as it ends or is replaced (`circle.withdraw`), and
folds them; judges a policy's values sound for its kind
(`circle_policy.mandate_flaw` and the rest); maps the form's legal
mandates to the circles' grantees (`circle_policy.law`, registered by
`circle.register_law`); holds the guards the motion
feat attaches to a policy's adoption and end (`circle_policy.grants`,
`circle_policy.revokes`, `circle_policy.sovereign`); puts the register's
tables under the circles' row-level policies, which the register,
knowing no circle, cannot; quotes a policy's wording to whoever may read
it (`circle_policy.says`); and gives a mandate's page its policy's
sentence and the motion that adopted it. And `circle-person`
([its doc](../../../apps/org/core/grafts/circle-person/index.md)), joining
the circles to the people: it binds each person's and each device's
`circle` to its owning circle, a foreign key into `circle.circle` and
the assembly by default, and puts the people's tables under the
circles' row-level policies, which the people, knowing no circle,
cannot. And it holds **who may act**: whether a seat counts on a day
(`circle_person.counts`, asking what each kind of person registers by
`circle_person.register_standing`), the mandates a person holds by
their seats and the legal mandates the law gives them
(`circle_person.holds`, `circle_person.lawful`), the authority every read asks
(`circle_person.may`, `circle_person.covered`, registered in
`cella.authority`), and the guard on every op with a power
(`circle_person.empowered`). A core graft joining the circles alters a
table of a core feat it joins only so, and `tools/sql-check.mjs`
refuses any other alteration (`tools/_tests/core.test.mjs`).

## References

A **Ref** is a typed pointer to a record of any feat: its kind, the
collection it is a row of, and its id, written `<kind>/<id>` as the
record's address is, `tasks/t-3`. A feat that stores a generic Ref, a
record that is "about", "against" or "from" another, needs no link
table and no graft to the feat it points at, so a plugin can build on
it. **Core keeps a reference index**, one row per stored Ref, from, to,
role and the entry that stored it (`cella.ref`), beside the notary in
org's core SQL ([the notary](../../../apps/org/core/notary/index.md#references)).
It is written by the log, never by a handler: an entry whose logged
payload, or an applied item of its call ([plural calls](record-changes.md#plural-calls)),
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
no Linked from ([panels](../../../apps/org/core/libs/ui/index.md#panels)).

A graft's link resolves as a Ref does
([permission propagation](grafts.md#permission-propagation)): it shows to whoever reads one of its
ends, and an end they cannot read shows as Restricted, by its role
alone, never its id, its kind or its title. Core reads it so, as
`cella.linking` reads the index, through `circle.linked`, which reads by a function that runs as its
owner, whose owner reads each end under that end's own row-level
policies as the reader
([reading](../../../apps/org/core/feats/circle/index.md#reading)); a project's
tasks and the work, governance and posting grafts' reads read their
links through it. A link whose record moves to another circle
stands, and each read of it is judged again as its reader
(*enforced*: `circle.linked`, `circle_person.empowered`).
