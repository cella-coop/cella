+++
title = "Circle"
updated = 2027-01-02
+++

Core's circles: the org's structure and the authority that flows
through it, which every feat builds on, as groups are in standard RBAC.
It is a core feat of org, `apps/org/core/feats/circle`, which no org
removes, and no feat of `feats/`: its tables are in the `circle`
schema, which every feat's and graft's SQL may reference as it references `cella.*`, and its actions are core's. A
circle is a self-governing unit, after sociocracy: the general assembly, a
coordination circle, a working team: its members and a decision rule,
acting jointly by motion. Circles never nest: the assembly is one circle
beside the others, and what is under a circle is what it issued, the
mandates' provenance, never where it sits. Each circle defines roles, and
grants powers to them through mandates, each perhaps scoped to the
resources it covers; a person holds a role by a tenure, and a circle counts people
and roles among its members, and where each sits is read from the two
([seats](#seats)). A mandate's grantee is one circle, one role, one
circle's role, a role every circle has as it is held in that circle, or
the members of a circle or of every circle, never a person.
Each circle is to have a channel for its messages: planned, not built,
so no action of it is declared.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| circle | `id`, `name`, `assembly`, `purpose`, `procedure` | `assembly` marks the general assembly, one circle and only one, which holds every power inherently; no circle contains another; `procedure` names the procedure its motions are decided by where nothing they act under asks another: consent, majority, two thirds or one of the org's own, which the motion feat holds and checks |
| role | `id`, `circle`, `name`, `duty`, `holders?`, `owner?` | `circle` is one circle, or `*` for a role every working circle has; `holders` caps how many hold it at once in a circle, one manager or one lead a circle, none uncapped; no role is built in; `owner`, the slice that registered it ([seats](#seats)), none for a role a motion made |
| grantee | `id`, `kind`, `circle?`, `role?` | what a mandate is granted to, what a procedure's party names and what a motion is proposed as ([motion](../../../feats/motion/index.md#schema)): a `circle` or a `role`, by its id, one row for each, made as the circle or the role is, or a `circle_role`, a `*` role as held in one circle, its `circle` and `role` beside its id, the circle's and the role's joined by a dot (`web.lead`, `circle.circle_role`), one row for each pair, made as the circle is for every `*` role and as a `*` role is for every circle, or `members`, the members of a circle, its `circle` beside its id, `members:` and the circle's id (`members:web`, `circle.members_of`), one row for each circle, made as the circle is, and one built in for the members of every circle, `members:*`, with no `circle`; or `person`, one row built in, `person`, held by every person core's person knows and never an agent, for what the law gives a person over their own ([person](#person)); so circles, roles, circles' roles, members and `person` share one key, since no circle's, role's or circle's role's id holds a colon and none may be `person`; a mandate on a `circle_role` is used by a seat in that role in that circle alone, and one on a circle's members by every seat in that circle ([the members of a circle](#the-members-of-a-circle)) |
| mandate | `id`, `grantee`, `issuer`, `parent?`, `power`, `policy`, `currency`, `limit?`, `budget?`, `per?`, `procedure?`, `scope?`, `from`, `until?`, `revoked?` | the values of the mandate policy `policy` that grants it: its `grantee` is a role or a circle's members, an individual mandate, or a circle, a collective one; `issuer` is the circle whose motion adopted it, and `parent` the mandate it is issued under, none for one the assembly issues; `power` is an id; `limit` caps a single write, `budget` caps a cumulative total over its `per` ("month" or "year"), each in the minor units of `currency`, the currency its policy writes its cap in, the org's base where it has none; `procedure` names the procedure a motion acting under it is decided by, which passes down to every mandate issued under it, by name, since the motion feat holds procedures; `scope` is the condition on what it covers, a circle's id, `own`, the circle its holder holds the role in or is a member of, `held`, the record their tenure is held for, or `holder`, a record whose person is the holder using it, none for the whole org; `from` and `until` are the days its policy applies |
| law | `fn`, `owner` | a registry of one row, the function reading the legal mandates of the org's legal form in force on a day, which core's circle-policy registers (`circle.register_law`): the circles know no policy, and read the law through it alone ([legal mandates](#legal-mandates)) |
| feature group | `id`, `name`, `position` | a group of the org's layout ([features](#features)): `id` it keeps whatever it is renamed; `position` its place among the groups, from 0 |
| feature | `feat`, `group`, `position` | a menu item the org's layout lists, one collection of a feature (`feature.collection`); `group` the group it sits under, by id; `position` its place in the layout, from 0 |
| shown | `circle`, `group` | a group of the layout a circle other than the root shows |
| hidden | `circle`, `feat` | a menu item of the layout a circle other than the root hides |
| known | `feat` | a feature the org had installed when its layout was last arranged; one installed since waits in the default group until the arranger places it |
| enabled_feature | `circle`, `feat` | a feature a circle enables, apart from what its sidebar shows: a feat's write in the circle is refused until it does |
| rootward | `op`, `owner` | a registry, the ops whose record is the root's by design, as a file's upload, each registered by the feat whose op it is: the guard of enabling lets such a write naming no circle, and refuses any other ([features](#features)) |
| catalogue | `feat`, `category`, `requires`, `builtin` | a registry, the feats the build holds, which `cella migrate` writes from each feat's `feat.toml`: its `category`, the feats it `requires` and `builtin` ([installing](#installing)) |
| installed_feat | `feat`, `retired?` | a feat of the catalogue the org installed by motion, kept once it retires it, with the day it did ([installing](#installing)) |
| message | `id`, `circle`, `thread?`, `author`, `at`, `text` | the circle's channel; planned, not built, so it has no table yet |

A **power** is the id of something a write needs, such as `issue-invoice`
or `close-period`; the feat owning a write names the power in
`cella.power`. A mandate grants one power to one grantee, a role, a circle's role,
a circle's members or a circle, by one key and never to a person, with an optional limit, for a
term. Who holds a role is a tenure, and where they sit by it a seat
([seats](#seats)). Whether an actor may use a power is core's guard,
`circle_person.may`, joining the seats to the people, and whether a seat counts on a day
core's, as each kind of person says what bars one: an actor may if a seat they hold on the day carries
a role with a mandate in force for the power, within its limit, or sits
in a circle whose members, or every circle's, hold one. A power every
member of a circle holds is granted to the members of that circle, as
Lanterne grants what every member of the org may do to the members of
the assembly (`{members: ag}`): nothing is allowed by omission. A mandate on a circle itself, a collective mandate,
is no seat's: it is used only by a motion of that circle ([collective
mandates](#collective-mandates)). What the law prescribes, as a person keeping their own profile, is a
legal mandate of the org's legal form, which no circle issues and no
motion adopts ([legal mandates](#legal-mandates)).

## Mandates

A mandate is a policy, a sentence a circle adopted by motion
([policies](../../../../../_corpus/doc/architecture/policies.md)), its
values marked in it: its grantee, the role it grants to, a circle's role
(`The {role: lead} role of {circle: web}`), the members of a circle
(`The members of the {members: web} circle`) or of every circle
(`{members: every}`), or the circle, the power, perhaps a limit per write or a budget over a month or a
year, and perhaps its scope.

```text
The {role: finance} role holds {power: pay-supplier}, to pay suppliers, up to {limit: 3 000 €} a write
The {role: lead} role holds {power: approve-expense}, to approve what the circle's members spend, within {budget: 1 000 €} a {per: month}
The {role: lead} role holds {power: manage-project}, to start and run the projects of its {scope: own} circle
The {circle: ag} circle holds {power: admit-member}, to admit members, by motion
The {circle: web} circle holds {power: adopt-policy}, to adopt its own policies, by motion, by {procedure: consulted}
```

Its term is its policy's days: it applies from the day its motion names
or its verdict, and until the day it names, if any. Granting a mandate
is adopting its policy, and its values are copied into `circle.mandate`
in the same write, so `circle_person.may` reads a column, never the
sentence; revoking one is ending its policy, which revokes its mandate
on the verdict date. A mandate policy replacing another revokes the
other's mandate the day it applies. Either revocation revokes every
mandate issued under the one revoked, down its provenance tree, the
same day ([revocation](#revocation)). The circles know no policy but by
its id: the copy is core's graft joining them to the register,
[circle-policy](../../grafts/circle-policy/index.md)'s, by
`circle_policy.mandate_from(policy)` and
`circle_policy.mandate_ended(policy)`, which read the register's values
and never its wording, and write through the circles' own writes,
`circle.issue`, `circle.disclose`, `circle.publish`,
`circle.particularise` and `circle.withdraw`; the write that calls them is the motion feat's
adoption and ending of a policy. What a mandate's values may be is
circle-policy's too, `circle_policy.mandate_flaw(marked)`: one grantee, a role it has,
a circle it has, or the members of a circle it has or of every circle,
never beside a role or a circle, and never `person`, a power named in lower case, at most a limit or a
budget, an amount, a budget with its `per`, perhaps a procedure by name,
perhaps a scope, a circle it has, `own`, `held` or `holder`, `holder`
never on a circle as a whole, for `import` perhaps a
batch, a key, a source and slices together ([below](#batch-mandates)),
and no other value.

A mandate's scope is a condition on its permission, the resources it
covers, never a place in a tree: one marking `{scope: web}` covers
Web's projects, meetings and time; one on a role marking `{scope: own}`
covers those of the circle its holder holds the role in, so each
working circle's lead covers their own circle's alone, and one on a
circle's members those of that circle; one marking none
covers the whole org, every circle's records. One on a role marking
`{scope: held}` covers no circle's records: it covers the one record
the holder's tenure is held for ([seats](#seats)), where a write binds
it as an end ([permission
propagation](../../../../../_corpus/doc/architecture/grafts.md#permission-propagation)),
so a mandate scoped `held` on a role held for record A covers a write
binding A and none binding record B of the same circle, which core's guard judges by `circle_person.held_for`
([who may act](../../grafts/circle-person/index.md#who-may-act)). One
marking `{scope: holder}` covers no circle's records either: it covers
a record whose person is the one using it, a member's own account, an
employee's own time, in whatever circle, as the op's slice registers
whose its record is ([whose a record is](#whose-a-record-is)), and
never opens a row to read. Whether a scope covers a
record's owning circle is core's, `circle.covers(scope, held, about)`
(`008-scope.sql`), `held` the circle the holder holds the role in;
ownership grants nothing by itself, only the label a scope is read
against. The one guard that reads it on every action is core's,
which knows whether each holder's seat counts, `circle_person.may`
against the circle the write's payload names
([who may act](../../grafts/circle-person/index.md#who-may-act)). A
mandate's procedure is what the motions acting under it are decided by,
and passes down its chain: the motion feat, which knows procedures, holds it to one at least as strict as its
parent's chain asks and fixes each motion's by it
([requirements](../../../../../_corpus/doc/architecture/policies.md)). A
mandate naming a person (`{person: …}`) is refused, since a person holds
a role by a tenure and the role holds the mandate, and so is one
granted to `person` (`{role: person}`), which holds only what the law
gives ([person](#person)); so is one naming a right (`{right: …}`) or
the law as its issuer (`{issuer: …}`), since what the law gives is its
legal form's legal mandate, which no motion adopts
([legal mandates](#legal-mandates)).

### Whose a record is

A mandate scoped `holder` covers a record whose person is its holder,
and which person a record is of is its op's slice's to say: for each op
such a mandate may cover, the slice's migration registers the function
reading whose record its payload concerns, `circle.lets_own(op, fn,
owner)`, into `circle.own`. The function is an IMMUTABLE `LANGUAGE sql`
function of the payload alone, `(payload jsonb) RETURNS text`, bound as
it is created, as a Ref's reading is
([references](../../../../../_corpus/doc/architecture/feats.md#references)),
answering a person's address or null; one of any other shape is
refused as it is registered, and so is an op registered twice.
`circle.whose(op, payload)` runs it, null for an op registering none,
and core's guard on every op with a power passes it as `whose` to what
judges the actor's mandates ([who may
act](../../grafts/circle-person/index.md#who-may-act)). Each slice registers
its own ops whose payload names their person, their hand guards of
"their own" retiring into it, but those of an act that is the person's
own whatever mandate grants it, a disclosure, a device's enrolment, a
withdrawal with what follows it and an erasure of one's own data, whose
key or membership it is being identity, not a power; an op naming only
its record's id, or whose record the write itself makes, registers no
person, registers its record as its actor's own instead
(`circle.lets_actor_own`) and keeps its hand guard, and core's guard
takes its record as the actor's (`circle_person.whose`), so a
holder-scoped mandate covers it for its actor alone, as its feat's guard
allows. A holder-scoped mandate reaches no record of an op registering
neither, and a motion adopting one over a power such an op needs is
refused (`circle_policy.mandate_flaw`). `cella check feats`
refuses an op a holder-scoped mandate a fixture adopts or a pack enacts
covers that registers no person, but those `tools/whose.mjs` lists,
each with why and each registered as its actor's own, a list that only
shrinks
([whose a record is](../../../../../_corpus/doc/architecture/commands.md#every-power-from-a-mandate)).

### Person

`person` is the one grantee no circle holds, a built-in row of
`circle.grantee` of its own kind, `person`, whose id no circle or role
may take: a mandate granted to it is held by every person core's person
knows on a day, never an agent, with no seat and in no circle
(`circle_person.lawful`), for what the law gives a person over their own
where no circle counts them, the GDPR's keeping and erasing of one's own
data among it. No mandate an org grants may name it
(`circle_policy.mandate_flaw`): its mandates are the legal form's legal
mandates alone, as `scop-sarl-fr`'s keeping and erasing of one's own
data, withdrawal and posting of one's own withdrawal
([legal mandates](#legal-mandates), [every power from a
mandate](../../../../../_corpus/doc/architecture/commands.md#every-power-from-a-mandate)).

A mandate is issued under a parent and is narrower than it
([authority](#authority)): its issuer is the circle whose motion adopted
its policy, and its parent a mandate the issuer holds as a whole for the
same power, found as the policy is adopted, so a motion of coordination
granting Web's lead `approve-expense` grants it under coordination's own
`approve-expense`. A mandate the assembly issues has no parent.

### Batch mandates

A mandate for `import` that marks a key, a source and the slices it
writes is a batch mandate, one-off and scoped to one batch: its grantee,
the circle or the role the import is run for, holds it for the one
batch the key signs, from that source into those slices
([imports](../../notary/index.md#imports)). Its adoption copies the three
into `circle.batch`, by `circle.batch_terms`, beside its mandate, which
keeps them as it keeps its grant; `circle.batch_for(key)`, which the
circles register as the notary's importer, gives the batch mandate
standing on the verdict date that names the key, its grantee as the
import's actor. Whether the batch has opened is the notary's,
`cella.import`, which keeps one per key: the circles keep the grant,
and the notary retires the key. A mandate for `import` marking none of
the three covers no batch, the power a circle grants batch mandates
under; one marking some of them, or marking them for another power, is
refused. An admin who runs an import holds it by a role, since a mandate
names no person.

## The default bundle

A new circle comes with its default mandate bundle: its members read its
records and its roles act on them from the day it is created, with no
further motion. The bundle is every mandate in force on the members of
every circle or on the roles every circle has (`*`) scoped `{scope:
own}`: the members', which every seat in a circle holds there, and
those of the lead, the secretary and any other `*` role an org defines.
Each is a mandate policy of the assembly like any other,
its values copied into `circle.mandate` as it is adopted, never parsed
from its wording, so the bundle is a template each org changes by
motion of the assembly: adopting such a mandate adds to it,
ending or replacing one takes from it.

```text
The members of {members: every} circle hold {power: read}, to read the records of their {scope: own} circle
The {role: lead} role holds {power: manage-project}, to start and run the projects of its {scope: own} circle
```

A mandate on the members of every circle or on a `*` role, scoped
`{scope: own}`, is the template's (`circle.templated`), and grants
nothing by itself: no seat uses it
([who may act](../../grafts/circle-person/index.md#who-may-act)).
Creating a circle issues the bundle in force on its verdict date as the
circle's own copy, one mandate for each of the template's, granted to
the circle's members (`members:web`) or to the circle's role
([schema](#schema)) (`circle.copy`), its power, cap, procedure, scope
and days the template's, `{scope: own}` covering, on the circle's
members or role, that circle alone, its issuer the assembly, under no parent, so the circle's members read its records and its roles act
on them from that day. A copy has no policy of its own: it names the
template's mandate it was copied from, whose policy its page shows, so
ending or replacing that policy ends the template and leaves every copy
standing. The creation's entry names the bundle (`circle.bundle(day)`)
and carries each copy with the template it was copied from, so the log
says what a circle was created with. The founding issues each circle it
makes beside the root its copy the same way, of the bundle in force on
its verdict date, once its policies are in. A later change to the
template reaches only the circles created after it: a circle created
before it keeps its own copy, and an org that wants an older circle to
hold what the template now says grants that circle's role a mandate by
motion, as `The {role: lead} role of {circle: web} holds …`. A role
made for one circle holds only what a motion grants it.

**Open books** is one mandate of the assembly, no part of the bundle:
`The members of the {members: ag} circle hold {power: read}, to read
every circle's records`, marking no scope, so every member of the
assembly reads every circle's records
([reading](#reading)). An org that keeps its books closed adopts none,
and its members read their own circles' records and what the law gives
them. What every member reads of the totals of members' own figures,
their pay, time, capital, work share and expenses, is open books'
disclosure rule ([below](#open-books)).

## Collective mandates

A mandate on a role is individual: whoever holds that role by a tenure
uses it, each holder alone. A mandate on a circle is collective: the circle holds it as a
whole and uses it only by motion, so no seat brings it. An action a
passed motion carries, such as admitting a member, adopting a policy or
giving a seat, needs the power a collective mandate grants, and
takes effect only where the motion's circle holds one for that power
over the circle the action concerns: `circle.holds(circle, power, day,
about)`, which reads the circle's own mandates, never another circle's,
and only one whose scope covers `about` (`circle.covers`, `own` on a
circle being that circle itself). A circle holding `seat-member`
scoped `{scope: web}` gives seats in Web alone; its motion giving one in
Brand is refused. The action's
power is registered with it in the motion feat's `motion.cites`, and
the motion feat checks it when the motion is proposed and again when
each action is carried out ([motion](../../../feats/motion/index.md#circles)).

| Power | Actions |
|---|---|
| `admit-member` | admitting a member (`membership:member:admit`), and the subscription that follows (`account:capital:subscribe`) |
| `suspend-member` | suspending a member (`membership:member:suspend`), and reinstating a suspended one (`membership:member:reinstate`) |
| `exclude-member` | excluding a member (`membership:member:exclude`), and the freeze and withdrawal of capital that follow (`account:account:freeze`, `account:capital:withdraw`) |
| `adopt-policy` | adopting a policy (`motion:policy:adopt`), granting a mandate among them, and the copies into terms and the statutes that follow (`account:terms:adopt`, `returns:terms:adopt`, `document:document:generate`) |
| `end-policy` | ending a policy (`motion:policy:end`), revoking a mandate among them |
| `approve-distribution` | approving a year's distribution (`returns:distribution:approve`), and the posting and the parts employed that follow (`returns:distribution:distribute`, `returns:part:employ`) |
| `adopt-document` | adopting a document's version (`document:document:adopt`) |
| `seat-member` | giving and ending a seat (`circle:seat:add`, `:remove`) |
| `create-circle` | creating a circle (`circle:circle:create`) |
| `amend-circle` | changing a circle's name, purpose or procedure (`circle:circle:amend`), and making and changing its roles (`circle:role:make`, `:amend`) |
| `arrange-features` | arranging the org's layout over the root, and a circle's groups shown, menu items hidden and features enabled over the circle, by motion (`circle:circle:arrange`, `.show`, `.hide-item`, `.enable`), or at once by a holder on a seat (`circle:feature:arrange`, `circle:group:show`, `circle:item:hide`, `circle:feature:enable`), where the mandate's scope covers the circle, its own for `{scope: own}`, so unlike every power above a circle may hold it over itself ([features](#features)) |

Whom a circle's motion decides about is `motion.decides`, and
never where a circle sits, since none nests: the assembly decides about
every circle, itself included, and any other circle about every circle
but itself and the assembly, so a circle's own seats and powers are
another's to decide. What it may grant is what it holds to issue under
([authority](#authority)), and what it may revoke what it issued or
what was issued under that.

## The members of a circle

A mandate may be granted to the members of a circle, or of every
circle, a grantee of its own (`members`, a name the design coins): each
circle's, `members:` and its id (`members:web`, `circle.members_of`),
made as the circle is, and one built in for the members of every
circle, `members:*`. A mandate policy marks it `{members: web}` or
`{members: every}`, and no role and no circle beside it. Every seat in a
circle that counts holds what is granted to that circle's members and
to every circle's, beside the seat's own role if it has one, each person
alone, held for no record and clamped to that circle: a person's own
circle membership, a tenure's, or a role's that is a member
(`circle_person.holds`). A seat in one circle holds nothing granted to
another's members, so a member of the assembly holds none of
Marketing's members' mandates unless they sit in Marketing too, and a
support mandate, which is no circle membership, holds none.

Core grants none of them: each is an org's, its founding motion's or a
later one's. Every pack offers a founding the mandates of every circle's
members, proposing and discussing, and reading their own circle's
records ([the default bundle](#the-default-bundle)):

| Power | Actions |
|---|---|
| `propose` | proposing a motion of the circle (`motion:motion:propose`) and closing it (`motion:motion:close`) |
| `discuss` | posting on a motion's deliberation (`motion:message:post`), and adding, moving and removing an item of its meetings' agendas (`meeting:item:add`, `:move`, `:remove`) |

```text
The members of {members: every} circle hold {power: propose}, to propose a motion of the circle and close it
```

They are mandates like any other, each a policy, and since the grantee
is every circle's members they are the assembly's to grant and hold in
every circle. `circle_person.may` finds them on any seat the actor
holds; the guard of the slice that knows which circle an action
concerns (`motion.sits`, `meeting_membership.sits`) asks for a seat in
that circle. What every member of the org may do an org grants to the
members of its root circle, as Lanterne grants `edit-contact`,
`edit-document`, `edit-task` and `invite-member` to `{members: ag}`, so
a member suspended, excluded or gone, whom the assembly no longer
counts, holds nothing by them. An agent's or a service's seat would
hold the members' mandates of its circle only where a procedure says
so: named, not built.

## Legal mandates

What the law prescribes is a legal mandate, the law's, held by every org
of a legal form while the law stands, from the founding that names the
form: no circle issues it, no motion adopts, replaces or ends it, it has
no parent and nothing is issued under it. Its rows are the pack's, the
policy feat's `policy.legal`, which the pack's migration writes
([policy](../policy/index.md#sql)); the circles know no
policy, so they read the law through one function core's circle-policy
registers, `circle.register_law(fn, owner)` into `circle.law`, and
`circle.legal(day)` calls it: the legal mandates of the org's form in
force on a day, each with its id (`scop-sarl-fr:keep-profile`), its
grantee as a grantee of the circles, its power, scope, limit and days,
what it lets its holder do and the law it states. Where none is
registered, no law grants anything. Its grantee is one of three:
`person`, every person the org knows ([person](#person)); the members of
the root circle (`members:ag`); or the members of every circle
(`members:*`). Who holds one on a day is core's circle-person's to say,
`circle_person.lawful(person, day)`, beside the mandates of their seats,
and core's guard on every op with a power takes either
([who may act](../../grafts/circle-person/index.md#who-may-act)). Each
is scoped to its holder's own (`{scope: holder}`), so it opens no one
else's rows, and it is held by people only, never an agent.

Every other power over one's own is a mandate the org grants, to the
grantee it chooses, a role, a circle's members or every circle's: the
pack offers it as an open default, a mandate default whose wording names
no grantee, and the founding motion, or a later one, names whom it is
granted to ([every power from a
mandate](../../../../../_corpus/doc/architecture/commands.md#every-power-from-a-mandate)).
Cella grants none of them to anyone, and none to `person`. Lanterne
grants `keep-devices`, `keep-agents`, `upload-file`, `file-record`,
`mark-read` and `record-import` to the members of every circle;
`mark-attendance`, `save-report`, `draw-account` and `spread-capital` to
the members of `ag`; and `log-time` and `claim-expense` to the members of
Web, Brand, Marketing and Operations, each, where its employees are
members by their hire, so Inès, employed and no member, holds them as a
member of Web while her employment runs. An invitation's acceptance needs
no power: its authority is the link its invitation made, the check
`link` membership's acceptance declares
([membership](../../../feats/membership/index.md)).

| Power | Held by | Scope | Actions |
|---|---|---|---|
| `keep-profile` | the law, `person`, where the form enacts it (GDPR art. 16); else an open default | holder | their profile (`person:person:profile`) and erasing their contact details (`person:person:forget`) |
| `erase-own-data` | the law, `person`, where the form enacts it (GDPR art. 17); else an open default | holder | erasing all their own personal data once they have left (`membership:member:erase`), within the holds the law keeps; held to one who has left by the membership feat's guard |
| `withdraw-membership` | the law, `person`, where the form enacts it; else an open default | holder | withdrawing their own membership, and the freeze and withdrawal of their capital that follow (`membership:member:withdraw`, `account:own:freeze`, `account:own:withdraw`); worded on every person, since the withdrawal ends the membership on its own verdict date, and held to a member, active or suspended, by the membership feat's guard |
| `post-approved` | the law, `person`, beside `withdraw-membership`, where the form enacts it | holder | posting the entry their own withdrawal makes to their own account, until it is settled |
| `apply-membership` | the law, every circle's members, in `scop-sarl-fr` (loi n° 78-763); else an open default | holder | applying to join once employed a year, which puts their admission to the assembly in the same write, and opening their candidacy, which follows it (`membership:member:apply`, `employment-membership:candidacy:open`); held to a year's employment by employment-membership's guard |
| `keep-devices` | an open default | holder | enrolling and revoking their devices (`person:device:enrol`, `:revoke`) |
| `keep-agents` | an open default | holder | granting and revoking the mandates of the agents they answer for, and an agent renewing its own (`circle-person:mandate:grant`, `:revoke`, `:renew`); held to those by circle-person's guards ([the agent's mandate](../../grafts/circle-person/index.md#the-agents-mandate)) |
| `upload-file` | an open default | none | uploading a file of the org's (`file:file:upload`) |
| `file-record` | an open default | holder | filing a record of their own on their member record (`blob:attachment:attach`, through membership's attachments socket) |
| `mark-read` | an open default | holder | marking a text the org adopted read (`document-membership:version:read`) |
| `record-import` | an open default | holder | recording an import of their own (`import:run:record`) |
| `draw-account` | an open default | holder | drawing on their account within its draw limit (`account:account:draw`) |
| `spread-capital` | an open default | holder | spreading what they owe over their pay (`account:capital:spread`) |
| `mark-attendance` | an open default | holder | marking their attendance at a meeting (`meeting-membership:attendance:mark`) |
| `save-report` | an open default | holder | saving a report of their own (`report:report:save`) |
| `log-time` | an open default | holder | logging, correcting and submitting their own time, booked to a project or not (`timesheet:entry:log`, `:entry:correct`, `:period:submit`) |
| `claim-expense` | an open default | holder | claiming an expense and submitting it, attaching its receipt and filing it on a project (`expense:expense:capture`, `:submit`, `expense-file:expense:attach`, `expense-project:expense:rebill`), the last with `charge-project` over the project too, which a project member holds over their own ([project](../../../feats/project/index.md#powers)) |

Every default but `upload-file` is scoped to its holder. Where every op
of its power registers whose record it concerns, core's guard alone
judges it ([whose a record is](#whose-a-record-is)); where one
registers no person yet, as a device's revocation, a time entry's
correction or an expense's edit, its slice registers that op's record as
its actor's own (`circle.lets_actor_own`), `tools/whose.mjs` listing
it, and core's guard takes it as the actor's only where that
registration and its feat's own guard that the record is the actor's
stand, until the op's payload names its person. A holder-scoped mandate
reaches no record of an op registering neither whose it is nor its
actor's own, and a motion adopting one over a power such an op needs is
refused (`circle_policy.mandate_flaw`). A grant with no scope would give the power over every
record of the org, those of its registered ops among them.

## Reading

Reading follows the mandates: a person reads a record only by a mandate
whose scope covers its owning circle. Reading is the read group,
`read`, a power no action needs: a mandate for it lets its holder read
every record its scope covers, as `{scope: own}` on the members of
every circle lets every member of a circle read their own circle's
records. A power a
feat names as reading its rows in `cella.reading` reads them too, by
its scope, as Expense's `approve-expense` lets Web's lead read Web's
expenses and the manager's, on the whole org, every circle's. Open books, where a
org adopts it, is a mandate for `read` on the members of the assembly
marking no scope, so every member reads every circle's records ([the default
bundle](#the-default-bundle)). What the law gives every member to read, the year's accounts and the
activity report, needs no mandate, and a person reads what is theirs,
their profile, membership, contract and claims, their pay, time and
capital, by a row-level policy of the table it is in beside core's.

Core keeps it in the database (`009-reads.sql`). `circle.scoped`, an
event trigger, puts each table a feat or a graft makes under row-level
security, enabled and forced, as it is made. One that names an owning
circle takes the row-level policy `circle`, for the app role, and lets
the guards role read the whole: a row reads where its circle is among
those its reader reads in, `circle.reads(feats)`, the circles a mandate
of theirs for `read` covers and those a power the feats name covers
(`cella.circles`, whose authority is core's `circle-person`'s), asked
once per query; a write's transaction reads the whole
(`cella.sees`). A table a person's data is in drops it for its own,
which `read` opens nothing of
([architecture](../../../../../_corpus/doc/architecture/sql.md)). One that
names none is a registry, the same in every scope, and takes the policy
`registry`, which every reader reads. A graft's link table names none
too and declares its ends, commented `'link: <column> =
<schema>.<table>.<key>, …'`; as the comment is made, `circle.scoped`
drops `registry` for the policy `ends`, an AND of one `EXISTS` per end,
each reading the end's table as its reader, under that end's own
row-level policies, so a row reads where every end reads; a write's
transaction reads the whole, and the guards role too. It refuses a link
declared on a table that names a circle
([link tables](../../../../../_corpus/doc/architecture/grafts.md#link-tables)).

A link shows to whoever reads one of its ends, the end they cannot read
as Restricted, as a Ref resolves
([permission propagation](../../../../../_corpus/doc/architecture/grafts.md#permission-propagation)),
and core gives a graft's query that read: `circle.linked(NULL::<link
table>)`, the link table's rows any end of which its reader reads. It
reads them by `circle.linked_as_reader`, which runs as its owner,
`cella_links`, a role that logs in as no one, owns
nothing else and is a member of the app role, so every end reads to it
under the app role's own row-level policies, as the reader whom
`cella.actor` names; `circle.scoped` gives it one policy more on each
link table, `ends_links`, an OR of the same `EXISTS`, one per end it
names, so beside `ends` a row reads to it where any end reads. It reads
only a table `circle.scoped` made a link, and refuses any other; it is
commented `'audience: readers of any end of the link'`, its `EXECUTE`
revoked from `PUBLIC` and granted to the app role. A reader who sees
every row, a write's transaction or a superuser's tools and tests
(`cella.sees`), reads every row of the link through `circle.linked`, as
they read every other table, never judged as `cella_links`. The link table's own
policy stays `ends`: the app reads a link through its table only where
every end reads, and through `circle.linked` where any does, and a
query reading it shows an end its reader cannot read as Restricted, by
its role's words alone, never its id, kind or title, reading that end
through its feat's published query, as its reader, so it finds no row.
`circle.unsecured()` names each
table of a slice not enabled and forced, or with no policy the app role
reads it by, and `cella migrate` fails a run that leaves any
([reading](../../../../../_corpus/doc/architecture/graft-placement.md#reading)).
`circle.whole()` says whether the session reads the whole, a write's
transaction or a session whose role, the one it set or else its login,
is a superuser: a `SECURITY DEFINER`
function that filters its rows by its reader asks it in place of
`cella.sees`, which there answers for the function's owner.

### Who reads the structure

The org's structure is its members' (the operator, 6 November 2026:
"members of the scope read it; a signed-in person who is not a member
reads none of it"): core's circles, roles and grantees, the mandates,
open books' values, the members and the tenures, and
the [register of policies](../policy/index.md). A member of the scope
is one the root circle counts among its members on the verdict date
(`circle.inside()`): seated there by a circle membership, a role or a
role that is its member, and counted as `circle_person.counts` counts
every seat, so a member membership has suspended, excluded or let go
reads none of it, whatever seat of theirs still runs. The count is the
one function `circle.counting` holds, which core's circle-person graft
registers by `circle.register_counting`, so this feat names no graft.
A member reads every row of it. A signed-in person who is not a member reads none of the private
structure, not even their own seats, their tenures, the circles and
roles those name or the mandates on their roles: a seat opens no read
of the structure. What their seats let them do the authority still
judges, as a guard does, without showing them the structure it reads.
They read only what the org publishes by motion
([what the org publishes](#what-the-org-publishes)).
No one signed in reads none of it. A write's transaction and a
superuser's session read the whole (`circle.whole()`), and the guards
role reads every row, as it reads a slice's.

`011-structure.sql` puts each of these tables, the register's with
them, under row-level security, enabled and forced, with the policies
`structure`, for the app role, and `structure_guards`, for the guards
role; the forms and their defaults, the same in every scope, are
registries every reader reads. `circle.seat` reads as its reader, so a
member sees every seat through it and a non-member none but those the
org publishes. `circle.inside()` runs as its owner, so a policy asks
it without reading the table it guards, and says no more than whether;
`circle.held()`, the grantees the reader's seats make them, the roles
they hold and the members of each circle they sit in and of every
circle, and `circle.own()`,
the circles and roles they name, run so too, and no policy of the
structure asks them: a circle's saved views do
([views](#views)).
`circle.unsecured()` names core's tables with the slices', so `cella
migrate` fails a run that leaves one not enabled and forced, or with
no policy the app role reads by. Core's tables are the circles', the
register's and the people's (`circle.cored`), which the event trigger
passes by: the people's are put under `circle` and `registry` by core's
graft joining the circles to them
([circle-person](../../grafts/circle-person/index.md)).

The authority reads past these policies, as it always has: `cella.may`
and `cella.covered` run as their owner, so a person's mandates open
what they cover whether or not they read the mandates themselves, as
Inès, employed and seated in Web, reads Web's records and logs her
time. What a person reads before they are a member, to apply, core
gives them through functions of its own, never a wider policy: the
assembly's id, `circle.assembly()`, which runs as its owner, and its
name and the procedure that decides them, `circle.applied()`, declared
`audience: shared`. Open books' values are what every member reads,
so a report asks them as its reader (`circle.disclosed`), and shows a
person who is no member only their own cells of a counted view.

### What the org publishes

What a person who is no member reads of the structure beyond their own
is the org's choice by motion (the operator, 6 November 2026: "except
what the org publishes by motion, the same pattern as the shared
totals ruling of 5 Nov (sharing set by motion)"): a rule of the
assembly marking one value, `publish`, the parts it publishes, as a
org that shows its circles and its roles to its candidates reads:

```text
The org publishes its {publish: circles and roles} to every person signed in to the scope, member or not
```

The parts are a list, by commas and a last `and`, each one of five:

- `circles`: every circle, its name, its purpose and the procedure its
  motions are decided by, its grantee and its members' grantee,
  beside the built-in grantees of every circle's members and `person`;
- `roles`: every role, its circle, its duty and its cap of holders,
  and its grantee;
- `mandates`: every mandate, to whom, by whom, for which power, capped
  and scoped how, and on which days;
- `seats`: every member of each circle and every tenure, which name a
  circle, a role and their days, and their holder by the address the
  seat keeps and nothing more of them: a name, a membership or any
  other personal value is core person's, behind its own policies;
- `register`: every policy of the register, its wordings and its
  values, which `circle_policy.says` then quotes to that reader too.

Open books' values, which core copies, are no part: they stay the
members', though a published register shows the policies they are
copied from. The legal mandates are the law's, which every reader reads.
Circle-policy copies the parts into `circle.publication` in the write
that adopts the rule, as it copies open books' values, and ends them
with it: `circle_policy.publication_from`, which
`circle_policy.mandate_from` calls, and `circle.withdraw`, which
`circle_policy.mandate_ended` calls, so `granting` and `revoking` carry
them ([handlers](#handlers)). A rule marking
`publish` is the publication: it marks nothing else, only the assembly
adopts it, and it names at least one part and none but the five; one
that does not is refused as its motion is proposed and again as it is
adopted, saying what is wrong (`circle.publication_flaw`). One
publication stands at a time: a rule marking `publish` whose days meet
those of a publication not revoked is refused, as its motion is
proposed and again as it is adopted, unless it replaces that one,
saying which it must replace (`circle.overlap_flaw`). A later rule
replaces it the day it applies, and ending it by motion withdraws
every part the day it ends, so no part an earlier rule published is
read again unless a motion publishes it again.
`circle.published(part)` says whether the one publication in force on
the verdict date publishes a part, and never to no one signed in; it
runs as its owner and says no more than whether, so
the structure's policies ask it without reading the publication. A
person signed in reads a part published whole, as a member does, and
nothing of a part that is not; `circle.publication` itself is the
members'. Lanterne publishes nothing.

### The org's particulars

What the org is called, and the mentions its invoices print, are the
assembly's by motion, never a setting a host makes: a rule of the
assembly marking the org's particulars, each a text, as Lanterne's
founding motion adopts them:

```text
The org is called {particulars_name: Lanterne}, its legal name {particulars_legal_name: Lanterne Worker Co-operative Limited Company}, a {particulars_form: Worker co-operative limited company with variable capital}, whose seat is {particulars_seat: 14 rue des Graviers, 93100 Montreuil, France}, registered under SIREN {particulars_siren: 000000000} at the trade register of {particulars_rcs: Bobigny}, with the VAT number {particulars_vat: FR00000000000}
```

- `particulars_name`: what the shell calls the org by;
- `particulars_legal_name`: its name in law, which its invoices print
  as their seller's;
- `particulars_form`: its legal form as its papers print it, "with
  variable capital" where its capital varies;
- `particulars_capital`: its capital as its papers print it, for a
  fixed capital only, such as `7 500 €`;
- `particulars_seat`: its registered office;
- `particulars_siren`: its SIREN, nine digits;
- `particulars_rcs`: the town of the trade register it is registered at;
- `particulars_vat`: its VAT number, in Canada its GST/HST registration
  number;
- `particulars_qst`: its QST registration number, which an invoice in
  Quebec carrying the QST prints beside its GST/HST number;
- `particulars_logo`: its logo, one SVG on one line, which Lanterne's
  wording ends with, `, and bears the mark {particulars_logo: <svg …>}`.

A rule marking any of them is the particulars: it marks
`particulars_name` and no value but these ten, its SIREN, if it marks
one, is nine digits, spaces aside, its logo, if it marks one, is one the
logo's guard passes, and only the assembly adopts it; one
that does not is refused as its motion is proposed and again as it is
adopted, saying what is wrong (`circle.particulars_flaw`). Each value
is text, the SIREN and the capital as the register types them by their
name ([policy](../policy/index.md#sql)), so the rule says no way is
stricter. One particulars rule stands at a time, as one publication
does: a rule marking them whose days meet those of particulars not
revoked is refused unless it replaces those (`circle.overlap_flaw`). A
statute protects it, as Lanterne's founding protects its own by the
extraordinary assembly's procedure, so only a motion by that procedure
replaces it ([protected policies](../../../feats/motion/index.md#protected-policies)).
Circle-policy copies the values into `circle.particulars` in the write
that adopts the rule, as it copies a publication's parts, and ends them
with it: `circle_policy.particulars_from`, which
`circle_policy.mandate_from` calls, and `circle.withdraw`, which
`circle_policy.mandate_ended` calls.

The logo's guard, `circle.logo_flaw`, holds an SVG to what is safe to
draw anywhere: one `<svg>` element of at most 4096 characters, an XML
document that Postgres parses with each prefix declared
(`circle.xml_flaw`), declaring nothing (`<!…>`, `<?…>`) and escaping
no character (`&#…;`, `\`), so the text it reads is the text a browser
reads. It reads the document by local names, whatever the prefix: no
element named `script` or `foreignObject`, no attribute named `on…`,
no `javascript:`, and no reference outside itself, every attribute
named `href`, `xlink:href` among them, and every `url()` naming only
`#…`, no `@import` or `image-set`, and no animation setting an `href`;
each refusal names what to drop, and a malformed logo the parser's
reason. The shell never inlines it: its `Logo` draws it as an
image from a `data:` URL, where no script runs and nothing outside it
loads, whatever the guard let through
([components](../../libs/ui/index.md#components)).

`circle.particulars()` reads the particulars in force on the verdict
date, none where no rule stands: it runs as its owner, so every reader
reads them, signed in or not, since an org's name and its mentions are
what its every paper prints. The invoice feat keeps them with an invoice
as its seller as it issues (`invoice.seller()`), so a motion replacing
the particulars changes the invoices issued once it applies and never
one issued before ([invoice](../../../feats/invoice/index.md#the-pdf)); and
the shell calls the org by its name and draws its logo (`named` in
`@cella/org-log`), and shows the particulars on Settings' Organization page, where a
value's edit proposes the assembly's motion replacing them
([settings](../../libs/ui/index.md#settings)).
The scope's address and its timezone are no particulars: the notary
signs by the one and dates by the other, so a host sets them
([the notary](../../notary/index.md#settings)). Circle-policy's
`_tests/particulars.test.ts` tests the rule alone, and the e2e scenario
`particulars` a motion of Lanterne's assembly moving its seat, the
invoices issued before it and after.

## Open books

What an org shares with every member of the totals of members' own
figures is its choice by motion: a rule of the assembly marking
disclosure values, by name, each with the way it is stricter, for every
counted view or for one, as Lanterne's reads:

```text
Open books shares a total of members' own figures with every member where at least {disclosure_contributors: 5 | more is stricter} people put into it, none of them more than {disclosure_largest: 50 % | less is stricter} of it and no two more than {disclosure_two: 80 % | less is stricter}; and a month's payroll where at least {disclosure_payslip__months_contributors: 8 | more is stricter} people put into it, none of them more than {disclosure_payslip__months_largest: 50 % | less is stricter} of it and no two more than {disclosure_payslip__months_two: 80 % | less is stricter}
```

- `disclosure_contributors`, a number from 1 to 200: the fewest
  distinct people a total may count. At one, a total may be one
  person's own figure; at two, each of the two works out the other's
  exact amount; five is a precaution, not a promise.
- `disclosure_largest`, a share from 20 % to 100 %: the most of a total
  one person may put in. 100 % turns the check off.
- `disclosure_two`, a share from 40 % to 100 %, never below
  `disclosure_largest`: the most two people may put in together. At
  80 % it holds every total the p% rule holds at p = 10 %.

Each value is marked for every counted view, by the names above, or for
one, its schema and its name joined by two underscores between
`disclosure_` and the value's name: `disclosure_payslip__months_two` is
`payslip.months`' two largest. A view's own values replace its
**floor**, the default its slice's contract declares beside its
contributions
([analytical contracts](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts)),
and the values for every view replace the floor of each view the rule
names none of its own for. A standing rule that names neither for a
view releases it at its floor, so a rule naming only `payslip.months`
releases every other counted view at its slice's floor. A rule may
loosen a floor or remove it, at one person, 100 % and 100 %, but for a
measure its slice marks special, a legally special category such as
health or a wage garnishment, whose floor binds whatever the rule says
(the operator, 18 December). A value for a view no slice counts binds
nothing, and that view stays at its floor. The disclosure study's
defaults are every floor's today
([the disclosure study](../../../../../_corpus/doc/disclosure.md)).

A rule's values bind only the figures of those who counted on the
motion that adopted it, its electorate. A contributor outside it, as an
employee or a trial member without a vote, a volunteer, a contractor or
a member who joined after the rule was adopted, keeps each feat's floor
on their own figures: a cell holding a part of theirs is released at
the stricter of the rule's values and its floor, on every measure,
unless they opted in themselves, one by one, by person's own command
([person](../person/index.md#commands)), which no mandate, motion or role
makes for them (the operator, 18 December). The motion feat keeps the
electorate as it adopts each policy, by `circle.elect`, into
`circle.electorate`, a row for each person who counted on it, and its
fold keeps it again, so a rule adopted before someone joined binds them
only once they opt in. Core's graft joining the circles to the people
reads both, `circle_person.floored(day)`: every person the org knows
who stood outside the electorate of the rule standing on the day and has
not opted in, none where no rule stands. It runs as its owner and only
the app may call it, so the analytics port asks it with the disclosure
values ([what is withheld](../analytics/index.md#what-is-withheld)), and
no reader reads who is on it.

Circle-policy copies the values for every view into `circle.disclosure`,
and each view's into `circle.disclosure_view`, a row a view, in the
write that adopts the rule, as it copies a mandate's values, and ends
them with it: `circle_policy.disclosure_from`,
which `circle_policy.mandate_from` calls, and `circle.withdraw`, which
`circle_policy.mandate_ended` calls, so `granting` and `revoking` carry
them ([handlers](#handlers)). A rule marking any of them is the
disclosure rule: it marks at least one set, the values for every view
or a view's, all three of each set it marks, and nothing else, only the
assembly adopts it, and one that does not is refused as its motion is
proposed and again as it is adopted, saying what is wrong
(`circle_policy.disclosure_flaw`). One disclosure rule stands at a time, as
one publication does: a rule whose days meet those of a disclosure
rule not revoked is refused unless it replaces that one, saying which
(`circle.overlap_flaw`). A later rule replaces it the day it applies,
and ending it by motion
leaves none standing, so values an earlier rule set are never read
again. `circle.disclosed(day)` reads the rule in force on a day and its
values for every view, null where it marks none, and
`circle.disclosed_views(day)` its values for each view it names; both
read none where no rule stands.

The analytics port reads them for each run that reads a counted view, a
shared total of members' figures
([analytical contracts](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts)),
and withholds from its reader each cell they could not read every row
of, where fewer people than the values ask are in it, or one or two of
them put in more than the values allow, or it sums to nothing, each
value the strictest of those of the views the cell draws on
([what is withheld](../analytics/index.md#what-is-withheld)). A reader
always reads the cells whose every row is theirs or is in a circle a
power of theirs over the feat's rows covers. Where no disclosure rule
stands, every other cell is withheld, whatever its floor: an org that
adopts none shares no such total beyond its readers' own cells.

The assembly's page configures them: Open books, the motion feat's,
shows the values for every view in force, proposes new ones or the
rule's end as a motion of the assembly, and says beside each value, as
it is typed, whether it exposes personal data and why, in the
disclosure study's words
([the circles in the shell](../../../feats/motion/index.md#the-circles-in-the-shell)).
A view's own values are proposed by a rule's wording, as any policy's
are; a rule the page proposes replaces the standing one whole, so it
names none.

## Installing

An org installs a feat, or a whole category, by motion, and retires
one the same way. A feat is **available** where the build holds it and
the org has not installed it, **installed** once it has, and
**retired** once the org retires it; core is always installed, and so
is a feat its `feat.toml` marks `builtin`, the org's register and its
motions, its files and its imports, so neither is installed or retired
by motion. What the build holds is the **catalogue**,
`circle.catalogue`, a registry `cella migrate` writes whole from the
`feat.toml` of each feat it migrates: the feat, its **category**, the
feats it **requires**, which it is installed with, and whether it is
`builtin` ([feat flags](../../../../../_corpus/doc/architecture/feat-flags.md)), and the **countries** it keeps
jurisdiction data for, a file each in its models' `jurisdictions/`,
none where it keeps none ([jurisdictions in the
feats](../../../../../_corpus/doc/architecture/locales.md#jurisdictions-in-the-feats)). What the org installed is
`circle.installed_feat`, a row a feat, which keeps a retired feat with
the day it retired, `retired`. Circle's `catalogue(db)` reads the
catalogue's feats and their countries, as the motion feat's template
generator installs from them. `circle.installed()` reads both: core's
three, and every feat of the catalogue `builtin`, installed or retired,
since a retired feat stays a feature, its rows and its place in the
layout kept; `circle.live()` reads the feats the org installed and has
not retired, `circle.retired()` those it retired, `circle.available()`
the feats of the catalogue it has neither installed nor retired, and
`circle.categories()` the categories of the catalogue's feats not
`builtin`, each in the order of its name. The build carries the feats
its `app.toml` names, which `cella registry` writes into `built.json`
beside this doc; `cella migrate` refuses a database that installed a
feat the list lacks, naming each, so an org is served only by a build
carrying every feat it installed, retired or not ([IV.
Composition](../../../../../_corpus/doc/architecture/axioms.md#iv-composition)).
It refuses too a database whose log holds an entry of an op of a feat
the list lacks, a graft's counting for each feat it joins, naming each
feat and how many entries name it: a feat with entries in the log is
never left out of the build, only retired, so its log still replays
([V. Evolution](../../../../../_corpus/doc/architecture/axioms.md#v-evolution)).

An install names feats and categories, separated by commas,
`circle.named(names)` reading them into feats: a name is a feat of the
catalogue first, else a category, every feat of it not `builtin`. It
installs those of them not installed, and reinstates a retired one, its
rows as the org left them. `circle.install_flaw(names, installed)`
judges it against the feats installed and not retired: something named,
each name a feat or a category of the catalogue, none a feat always
installed, a feat among them available, no feat it would install
keeping jurisdiction data and holding none for the org's country, the
country of `cella.jurisdiction`, and every feat each of them requires
installed, always installed or named with it; refused, it names what
would fix it, `report is installed already: install one of meeting,
or a category, office`, `account holds no data
for DE, the org's country, only for ES, FR: add its jurisdictions/de.ts,
or install another feat`, or `returns requires transaction, which the
org has not installed: name it in the install too`. A category is
refused the same where one of its feats lacks the country, and a feat
keeping no jurisdiction data installs in every country. It is decided by motion
alone: an `install-feat` action of a motion of a circle holding
`install-feats` over the root, carried out at its close by
`circle:circle:install`, ordered, since an install changes what every
later write of the layout judges ([features](#features)). Its entry
carries the names, the feats it installed, `feats`, and those installed
before it, `was`, which its handler reads in the write's transaction;
`circle.installs` judges it as written, `install_flaw` against `was`,
its `feats` those the names name that `was` lacks, and the org's
installed now `was` and `feats` together; it folds by
`circle.fold_install`, so a log holding an install folds to the
installs its live write left, which `cella test e2e founding` holds on
a fresh scope that installs a category by motion. Membership-motion registers the action, judges
it at the proposal and again as it is written, that the cited motion
carries it and that its circle's mandate covers the root
(`circle.installs_over_root`): the mandate it holds is collective,
in force, and marks no scope, `own` on the assembly, or the
assembly, so a circle whose `install-feats` covers another circle
installs nothing ([membership-motion](../../../grafts/membership-motion/index.md#circles)).

A retire names feats and categories as an install does, and retires
those of them installed. It never retires core's feats or a `builtin`
one, nor a feat an installed one requires, which stays installed until
the feats requiring it go, before it or with it.
`circle.retire_flaw(names, installed)` judges it against the feats
installed and not retired: something named, each name a feat or a
category of the catalogue, none a feat always installed, a feat among
them installed, and no feat installed and not named with it requiring
one of them; refused, it names what would fix it, `motion is always
installed and never retired: retire one of report, returns, or a
category, finance, office`, `report is not installed: retire one of …`,
or `returns requires transaction: name returns in the retire too, or
retire it first`. It is decided by motion alone, as an install is: a
`retire-feat` action of a motion of a circle holding `install-feats`
over the root, carried out at its close by `circle:circle:retire`,
ordered. Its entry carries the names, the feats it retired, `feats`,
those installed and not retired before it, `was`, and the **grafts that
retire with them**, `grafts`: each graft joining a feat it retires, by
the owners the notary's registries name (`circle.joints`), since a graft
exists only while all its feats are installed. `circle.retires` judges
it as written, `retire_flaw` against `was`, its `feats` those the names
name that `was` holds, its `grafts` those joining them, and the org's
installed now `was` without `feats`; it folds by `circle.fold_retire`,
which keeps each feat's row with the entry's day, so a log holding a
retire folds to the installs its live write left, which `cella test e2e
founding` holds on a fresh scope. A retired feat is built read-only,
its commands refused and its pages still answering
([features](#features)), and is reinstated by an install naming it,
which clears its day.
Membership-motion registers the action and judges it as it judges an
install, at the proposal and again as it is written
(`membership_motion.retire_asks`, `membership_motion.retires`), which
`cella test e2e install` holds.

A feat installed since the layout was last arranged waits in the
layout's default group until the arranger places it, as every feature
the layout does not know does; and a circle enables it as any other
([features](#features)). A feat available is enabled in no circle, so
its write naming a circle is refused by the guard of enabling. Lanterne
installs every category at its founding (`circle.toml`'s `install`).

## Features

The org lays its features out once, and each circle shows what it
uses of that layout. A **feature** is a feat the org has installed,
named by its schema, or one of core's own collections, which are no
feat: `circle`, its circles and mandates, `person`, its people, and
`policy`, its register. Which are installed `circle.installed()` reads:
core's three, and every feat of the catalogue the org installed, retired or not, or
its `feat.toml` marks `builtin` ([installing](#installing)); a graft is
never one. So
there are two things a circle says of a feature, apart: what its
sidebar shows, and what it enables. The org's **layout** is its menu:
it lists **menu items**, each one collection of a feature,
`feature.collection`, so circle's Circles and person's People are two
items, each placed under one of the layout's groups in any order, apart
from the feature that provides it; a collection of Settings, as
circle's Mandates, is no menu item, and Settings' sidebar lists it; and a circle shows the groups it uses and
hides the menu items of them it does not. That is display alone, and
changes no write. Apart from it, a circle
**enables** features by its own setting, which the guard of enabling
reads (below).

The layout is the root's listing, the form its arrangement carries and
its entry keeps: the menu items in order, separated by commas, each
group's run after its name and a colon, the runs separated by
semicolons, every item under a group.

```text
Organization: circle.circles, person.people, motion.motions; Work: project.projects, task.tasks; Books: account.accounts, account.periods
```

SQL knows no feat's collections: an item is sound where it is
`feature.collection` of a feature installed, and the shell knows which
collections a feat owns. A feature the org installed since the layout
was last arranged, which neither it lists by an item nor it knew then
(`circle.known`, the features installed as it was arranged, its entry
carrying them as `installed` and those that waited as `waiting`),
waits at the root's end in a default group, `New` (`circle.waiting`),
listed whole, which the shell draws as its feat's items, until the
arranger places them; no other circle shows it. A feature that owns no
collection, as policy, membership and employment, has no item, and the
layout lists nothing of it.

`circle.listed(listing)` reads a listing into its rows, each item's
position its place in it from 0; `circle.spelt(listing)` writes it
canonically, spaced as above. A **group** has an id it keeps,
`circle.feature_group`, beside its name and place, and a menu item of
the layout is a row of `circle.feature` under its group by id. An
arrangement names groups by their names; `circle.grouped(listing)` gives
each its id: a group of that name already, its own; else the group
whose name the listing drops that shares the most items with it, the
first in the layout on a tie, so a group renamed keeps its id; else one
minted from its name, `circle.slug` (`Work two` is `work-two`, a
number after it where that is taken). `circle.lay(listing, ids,
installed)` writes the layout so: each group named and placed, each
item under its group in its place; an item it leaves out leaves every
circle's hiding of it, a group it leaves out every circle's showing of
it; and the features installed are those it knows.

Every other circle keeps only rows of the layout: `circle.shown`, a
group it shows, by the group's id, and `circle.hidden`, a menu item it
hides, kept as the item moves to another group. A circle drops what
it does not show, never moves or renames it. `circle.features(circle)`
spells what a circle shows as one listing: the root's, the whole layout
and the default group after it; another's, the items of the groups it
shows but those it hides, in
the layout's order, under the groups' names; empty where it shows none.
`circle.showing(circle)` reads the same as rows, and `circle.layout()`
spells the layout as arranged, without the default group, as an
arrangement's `was`. So two circles showing an item show it in the
same group, in the same place; a renamed group keeps every circle's
choice of it; a removed one drops its rows; and an item moved to
another group shows where its new group is shown, unless the circle
hides it.

All of it is decided under one power, `arrange-features`, over the
circle a write concerns, the root's for the layout, as a mandate's scope
covers it ([authority](#authority)); so unlike `amend-circle`, which
another circle holds over a circle's name, purpose, procedure and roles
(`motion.decides`), a circle holding `arrange-features` over itself
chooses what it shows.

- **At once**, by whoever holds `arrange-features` over the circle by a
  mandate on a seat, such as a lead's on their own circle (`{scope:
  own}`): the layout by `circle:feature:arrange`, a circle's group by
  `circle:group:show`, its menu item hidden by `circle:item:hide`
  and a feature enabled by `circle:feature:enable`. Core's
  guard on every op with a power checks the power, by the circle the
  payload names: a lead of Brand switching a menu item of Web is refused,
  the refusal naming `arrange-features`, Web, the mandate Brand's lead
  holds over Brand alone, and a lead's seat in Web or the assembly's
  motion as what would allow it.
- **By motion**, citing a passed motion of a circle holding
  `arrange-features` over the circle as a collective mandate
  (`circle.arranges(decider, subject, day)`): the layout by
  `circle:circle:arrange`, a group by `circle:circle:show`, a menu
  item hidden by `circle:circle:hide-item` and a feature enabled by
  `circle:circle:enable`. The deciding circle is the circle itself where
  it holds it over itself, as `{scope: own}`, another where its mandate
  names the circle, or any where it names none, as the assembly's, which
  arranges the root's layout in Lanterne. `circle.arranger(subject,
  day)` names the one a proposal goes to: the circle itself first, then
  the others by id, the assembly last. Membership-motion registers the
  `arrange-features`, `show-group`, `hide-item` and `enable-feature` actions and judges
  them at the proposal and again as they are written
  ([membership-motion](../../../grafts/membership-motion/index.md)).

An arrangement replaces the whole layout, so a motion adopted later
overwrites an instant save made between its proposal and its close; its
entry carries the layout it replaced, so the log keeps what it
overwrote. A circle's write is one row: a group shown or not, a menu
item hidden or not, a feature enabled or not, never the whole listing. Its handler takes the circle's
lock, no key lock, before its submit takes the log's head, as an
arrangement takes the root's and a close every circle its motion's
actions name (`hold`), so a close and a write at once take the circle
and the head in one order; a deadlock no order rules out, as an
arrangement dropping a group while a circle's write of it waits, is
rolled back by Postgres and run again whole by the write layer, the
row then refused for its group gone; then it reads what the
row was, `was`, which its entry carries; a write
that changes nothing, as one whose `was` went stale, is refused, and the
fold compares `was` as it compares an arrangement's. So writes of one
row are ordered, since two opposite ones do not commute, and writes of
two rows need no order between them
([conflicts](../../../../../_corpus/doc/conflicts.md)).

`circle.listing_flaw(circle, listing, was, waiting)` judges a layout:
arranged at the root, which another circle never is; each entry a menu
item of a feature installed, never a feature, which it names the items
of, none twice, each under a group named, each group's items listed
together, and a change from `was` or from what the layout knows: a
listing spelt as `was` is sound while a feature waits in the default
group (`waiting`, `circle.waiting()` before it), since arranged it
knows that feature, so one leaving a waiting feature's items out of the
menu dismisses it alone; with none waiting it changes nothing, and is
refused. `circle.arranged` judges a layout written, by either op,
against what its entry says it was, the group ids, the features
installed and the features waiting it gives. `circle.row_flaw(circle, group)` judges a
group's row: of a circle there is that is no root, which shows the
whole layout, and of a group the layout has; `circle.item_flaw(circle,
item)` a menu item's the same way, of an item the layout lists;
`circle.showed` and `circle.hid`
judge a row written, by either op, as its entry says it is. The layout
folds by `circle.fold_arrange`, from the layout the entry says it was
and the features it says waited, compared among the features it says
were installed alone, so a build installing a feat since folds the log
as the build that wrote it did; its groups by the ids it gives; a row
by `circle.fold_show` and `circle.fold_hide`.

A circle **enables** a feature by its own setting, one row of
`circle.enabled_feature` a feature, apart from what it shows: the root
too enables only what its rows say, and a circle is made enabling none.
The features a circle may enable are those the guard judges,
`circle.judged()`: every one installed but core's three, the motion
feat and membership. `circle.enabled(circle, feat)` reads the row,
`circle.enables(circle)` spells a circle's as one list in the order of
their names. A row changes under `arrange-features` over the circle,
as a group's does: at once by `circle:feature:enable`, or by motion by
`circle:circle:enable`, one row a write, its entry carrying the row and
what it was (`was`), ordered on that row as a group's is;
`circle.enable_flaw(circle, feature)` judges the row and
`circle.enabled_as` the write, and it folds by `circle.fold_enable`.
Hiding a feature, or not showing its group, never changes what a
circle's writes may do, nor does enabling one change what it shows.

A feature's write in a circle that has not enabled it is refused: one
guard, `circle.enabling`, on every op a feat or a graft registers a
power for, attached as each registers it, as the power's guard is
([guards](#guards)). A feat's write needs its feat enabled in the
circle of its record, a graft's every feat it joins but membership
(`circle.concerns(op)`, by the owner its power is registered under),
each in the circle of its own end. The guard reads those circles from
the notary's `cella.owning(op, payload)`, the set the power's guard
judges ([who may act](../../grafts/circle-person/index.md#who-may-act)):
first the circle of the record the write concerns, the payload's, or
the record's own where its slice registered how to read it, as a body's
save or a comment's; then the circle of each record a graft's link
binds past it, each with the power that end's feat names over its
records. A feat the op concerns is judged in the circle of each end
whose power it names over its records (`cella.reading`), and every
other in the circle of the record the write concerns: a filing,
project-task's, needs task enabled in the task's circle and project in
the project's, so a task of Web's filed under a project of Ops's is
refused while Ops enables no project, as `project-task:task:file binds
a record of ops: project is not enabled in ops, which enables task:
enabling project in ops (enable-feature, arrange-features) would allow
it`, and let once Ops enables it, whatever Web enables of projects. An
op that binds nothing judges every feat it concerns in its record's
one circle. Every handler names its record's circle in the payload:
every powered write of a feature it judges names its
record's circle, read from the record, or written there, inside the
write's transaction, never as the client's request gives it, a task's
move the task's, an invoice's sending the invoice's; and every graft's
write with a power names the
circle of the feat's record it attaches to, read as it writes, the
invoice's for a client's billing or a project's charge, the task's for
an assignment or a filing, the project's for a client's link, a placing or
a share, the expense's for a receipt or a rebilling, the worker's for a
record on their file or a candidacy, the member's for a record on
theirs, the version's for a reading, the meeting's for attendance, the
motion's for a proposal considered and the entry's for one carried
over, the root's, as every entry is. The graft's own row keeps the
root's ([SQL](../../../../../_corpus/doc/architecture/sql.md)). That
circle is also the one the power guard judges the write over
(`circle_person.owning_circle`), as none of these ops registers how to
read it from the record: a mandate scoped to Web covers assigning a
task of Web's, and one scoped to the root or to another circle does
not. Where the record is not there, the write names no circle, and the
graft refuses it, by its trigger or its guard.
Membership is exempt as core's collections are: it is the org's
register, its roll of members, which every circle uses as it uses
core's people, so neither its own writes nor a graft's joining it need
it enabled, and Lanterne enables it nowhere: placing members on a
project, assigning a task, recording attendance, reading a document or opening a
candidacy in Web needs what it joins of Web's, never membership there.
Core's own writes are never refused by it, nor the motion feat's own,
since a circle decides by motion whatever it enables, its features
among them: the motion stays open to every circle, and what a motion does is
refused as its effect, by the effect's own feat. A feat's own write
of a record that is the root's by design, such as a file's upload, an
entry's post or a worker's hire, names no circle, and its feat
registers its op so, by `circle.register_rootward` in its own
migration (`circle.rootward`): it is let by the guard whatever the
root enables. Any other write naming no circle is refused, naming its
op and that its handler names the circle of the record it writes; a
write naming a circle there is not is not refused by it, what else is
wrong with it being the other guards'. Disabling a feature
keeps its rows: they read as before, and only a new write in that
circle is refused. Refused, it names the feature, the circle and what
the circle enables, and that enabling the feature there would allow it:
with project disabled in Web, a project of Web's is refused as
`project is not enabled in web, which enables contact, document,
expense, file, invoice, meeting, task, timesheet: enabling
project in web (enable-feature, arrange-features) would allow it`.

A **retired** feat is built read-only ([installing](#installing)): the
same guard refuses every op of a feat it concerns that the org retired
(`circle.retired()`), before it judges what the circle enables, in
every circle and whether or not the write names one, so a graft that
retired with the feat is refused too, naming it. Refused, it names the
feat and, as what would fix it, a motion reinstating it: with task
retired, a task's move, or its assignment, membership-task's, is
refused as `task is retired: a motion reinstating task (install-feat,
install-feats) would allow it`. A reaction of a retired slice is
refused the same way, so it is forgone as any refused effect is, and
its cause stands unless it requires it. Its evolve and its folds stay,
so the log replays its entries, and its rows read as before: its
collections, its pages and its queries still answer. The shell's
collection and item reads name the feats retired (`retired`, circle's
api), and the pages draw no form of a slice joining one: a retired
feat's collection offers no New and moves no card, its record's page
draws no action, its threads still read, and a graft retired with it
adds none to a live feat's page. Core's own writes and the motion feat's are
never refused by it, as none of them can be retired.

The layout is the org's, read by everyone in it; a circle's rows are
the structure's, read by whoever reads it ([who reads
it](#who-reads-the-structure)).

The sidebar shows what the circle the member is in shows, the
assembly's where their cookie names none, in the layout's order and under its
groups, and nothing else of the org's collections but the Inbox and
Activity ([the shell](../../libs/ui/index.md#components)): what a circle does
not show is missing, never moved. Its api's `lenses` reads each circle
the member reads with its features spelt as one listing, and the
shell's read spells each as the menu items it shows, a feature listed
whole as the collections its feat owns (`itemised`), so the sidebar
draws one entry an item, whichever feat provides it.

## Views

A circle keeps views of its own of a collection: what a viewer's own
view holds, its address's parameters as one spec, its layout, its
conditions, its grouping, its order and its fields, saved to the circle
by `circle:view:save` (`server/drivers/pg/015-view.sql`) at once by whoever holds
`arrange-features` over it by a seat, the power its features and its
icon are arranged under, which Lanterne's default bundle grants every
circle's lead. Its handler adds a view of its own id, never changing
another, so the write is confluent; its entry carries the circle, the
collection, the name, the spec and whether it is published, which its
fold, `circle.fold_view`, inserts as the entry says, and its guard,
`circle.viewed`, refuses a circle there is not, a view of no collection,
one with no name and one with no spec. A spec its form sends that is no
JSON object, unparseable, a list or a scalar, reaches the guard as
none, never as an empty one: the handler saves no row for it, since the
table holds only objects, so the member reads the guard's refusal, not
the table's check. A circle's views are a tab of
the collection after its presets for every member in that circle
([views](../../libs/ui/index.md#components)). One the circle publishes, a
dashboard or a report, is the org's too: in the assembly it is a tab of
its collection for every member, who may pin it to the sidebar, and its
address opens it from any circle. A view is a read's shape and never its
rows: it reads its own circle's rows wherever it opens, by a condition
on the collection's circle and across circles, through the collection's
one query and the reads that exist, no aggregate, analytical contract
or report kind of its own, so row-level security and the disclosure
policies bound what each reader sees of it, and nothing says how many
rows it leaves out. An unpublished view is its circle's: those who sit
in the circle read it, and those whose mandates for `arrange-features`
cover it; a published one every member of the scope reads too. A
view is not proposed by motion, renamed or removed yet; a save makes a
new one.

## Settings

`circle.setting` is the registry of settings
([settings](../../../../../_corpus/doc/architecture/policies.md#settings)): each a
name, its default and the slice that registered it by
`circle.register_setting`, each a switch, `on` or `off`, the first slice to
register a name owning it: the same slice registering it again changes
its default, and another is refused, even the later of two registering
it at once, and told to take another name; and
`circle.setting_value`, each circle's value of each that a rule it
adopted set, on the rule's days until it is revoked.
`circle.setting_of(circle, name)` reads the circle's value on the
verdict date, else the assembly's, the org's, since circles never
nest and the assembly is the root, else the default.

A rule marking `setting` sets one: `{setting: reactions}` and `{value:
off}` in its wording, and perhaps the circle it is for, `{circle:
web}`, the circle adopting it where it names none; only the assembly
sets another circle's. Lanterne's Web would adopt:

```text
In Web, comments take {setting: reactions} {value: off}
```

Circle-policy copies it into `circle.setting_value` in the write that
adopts it, as it copies open books' values
(`circle_policy.setting_from`, which `circle_policy.mandate_from`
calls, by `circle.set_setting`), and `circle.withdraw` revokes it as the rule
ends or is replaced. A rule naming a setting no slice registered, a
value neither `on` nor `off`, a circle it may not set or any other
value is refused as it is adopted, saying what is wrong
(`circle_policy.setting_flaw`); one whose days meet those of a rule
setting the same setting for the same circle, not revoked, is refused
unless it replaces that one, saying which, and a motion carrying two
for the same setting and circle whose days meet is refused at its
proposal (`motion.circle_asks`). The first setting is
`reactions`, on by default, which core circle's own migration
registers, since core body has no SQL, and every feat's threads read.
A slice reads a setting by `circle.setting_of`, and each setting with
the rule that set it and who did by `circle.settings(circle)`, never
`circle.setting_value`, which `sql-check` refuses outside core circle
and its core grafts.

Each circle's settings page, `/settings/rules/<id>`, shows each setting
with its value and where it comes from, and its Save proposes the rule
that changes it
([membership-motion](../../../grafts/membership-motion/index.md)).

## Schema

`circle` (`core/feats/circle/server/drivers/pg/`): `circle.circle`, `circle.role`,
`circle.grantee` and `circle.mandate`, as in the
entities above, `circle.law`, the one function reading the law's legal
mandates ([legal mandates](#legal-mandates)), `circle.own`, the registry of how each op reads whose
its record is, by op ([whose a record is](#whose-a-record-is)),
`circle.batch`, a batch mandate's key, source and
slices by its mandate, the key unique ([mandates](#mandates)),
`circle.disclosure`, open books' values by the rule
that marks them, `circle.electorate`, who counted on the motion that
adopted each policy, by the policy ([open books](#open-books)), and
`circle.publication`, the parts of the structure
the publication publishes, `circle.particulars`, the org's
particulars, and `circle.setting_value`, a circle's value of a setting
of `circle.setting` ([settings](#settings)), and `circle.human_only`, the
commands the assembly's rules keep from agents, by each command's id
([human-only
commands](../../../../../_corpus/doc/architecture/agents.md#human-only-commands)),
each on its rule's days until it is revoked, and
`circle.feature_group` and `circle.feature`, the org's layout, its
groups by id and its features by feat, each one's positions distinct, and
`circle.shown` and `circle.hidden`, each circle's rows of it
([features](#features)), keyed by the circle and the group or the feat; a role's `holders` is a positive count or none. Every circle and every role is a grantee, and so are each circle's
members, `members:` and its id, their rows made
by a trigger as the circle or the role is, beside the one built-in row
for the members of every circle, `members:*`, and the one for `person`,
so a circle and a role never
share an id, nor take `person`'s, and a mandate's `grantee` is one foreign key, as its
`issuer` is; its `parent` is a mandate, so the mandates form a forest
by it, and `circle.chain(mandate)` reads a mandate's chain from its root
down to itself, each with its grantee and its issuer. A mandate's
`limit` and `budget` are `cella.amount`s in the
currency the row carries, which `circle.issue` takes
from the policy's cap, and a cap in words (`circle.cap`) writes, and each
names the policy that grants it, one a policy, but for a circle's copy
of the default bundle, which names none and its `template` instead, the
template's mandate it was copied from ([the default
bundle](#the-default-bundle)). A circle has no parent
and no place: one circle only is the assembly, a unique index holding
it so, and `circle.assembly()` names it. `circle.circle` is what every
record's owning circle keys into: each table of a feat or a graft has a
`circle` column, a foreign key into it, which defaults to
`circle.assembly()`, the root, where a write names none
([architecture](../../../../../_corpus/doc/architecture/sql.md)). Triggers keep a
mandate's grant fixed and a revocation standing,
raising SQLSTATE `09000`. The app role and the guards role,
`cella_guards`, may select; the app role holds no insert, update or
delete on mandates, which change only by circle's own
functions, `circle.issue`, `circle.copy` and
`circle.revoke(mandate, day)`,
each running as its owner, declaring its audience and callable by the
app role alone, so no write grants or ends authority by a row of its
own ([trust](../../../../../_corpus/doc/trust.md#one-server)). A mandate is in force on a day from its `from`,
before its `until` and before its `revoked`; `circle.holds(circle,
power, day, about)` asks whether a circle holds a collective mandate in
force for a power on a day over the circle `about`, one whose grantee is
the circle and whose scope covers `about`,
`circle.sovereignty(ending, adopting)` why the assembly would not keep
one for `adopt-policy` in force on the verdict date with no `until`
once the policies `ending` end
and the mandates `adopting` are granted ([authority](#authority)), and
`circle.bundle(day)` names the default bundle on a day: every mandate
of the template in force then, on a role every circle has (`*`) or on
the members of every circle, scoped `own` (`circle.templated`), by id, the template a new circle's copy is
issued from; `circle.furnish(circle, day)` issues a circle its copy of
it, `circle.copy(circle, template)` one mandate of the copy, and
`circle.copies(circle)` names a circle's copies, each by its id and its
template ([the default bundle](#the-default-bundle)). A mandate,
open books' values, a publication, the particulars and a
setting's value are written
by the circles' own writes alone, which circle-policy calls as a policy
is adopted and ends: `circle.issue`, `circle.disclose`,
`circle.publish`, `circle.particularise` and `circle.set_setting` each make one by the policy's id and the values it
marks, `circle.batch_terms` a batch mandate's terms by its mandate and what it
marks, and `circle.withdraw(policy, day)` revokes what a policy granted
on a day, its mandate with every
mandate issued under it by `circle.revoke`.

## Seats

Who is in which circle, and who holds which role: a circle's members,
people and roles, and a person's tenures of roles, and the seats read
from them (`007-seat.sql`). Any person may hold a role or be a member
of a circle, member of the org or not; whether a seat counts on a day
is core's to say, as membership says the assembly's asks an active
membership ([who may act](../../grafts/circle-person/index.md#who-may-act)).

- `circle.member`: a member of a circle, by circle id, and either a
  person, by address, or a role, by id, with no foreign key into a
  feat, and `since` and `until`. A role that is a member of a circle
  seats whoever holds it there (the double link); a `*` role seats its
  holder of every circle.
- `circle.tenure`: a person's time in a role, by `holder` address,
  `role` id and the `circle` it is held in, the role's own or, for a
  `*` role, the working circle, with `since` and `until`. A tenure of a
  role in a circle that is not its own is refused, and so is one that
  would make more holders of the role in the circle at once than its
  `holders` (`circle.capped`, raising SQLSTATE `09000`), so a handover
  ends one tenure on the day the next begins. At once is on one day:
  the cap counts, on each day the tenure spans, the tenures of the role
  in the circle that run that day, itself among them, and refuses only
  where some day's count passes `holders`, never for tenures that
  overlap it on different days. Of two holders at most, one from
  January to February and another from March to April leave room for a
  third from January to April. The refusal names the first day the cap
  would be passed and the cap, so a later `since`, or an earlier end to
  a tenure running that day, fixes it. The cap reads the role under its
  row's lock (`FOR NO KEY UPDATE`), taken before it counts, so two
  tenures of one role written at once, and a tenure and an amendment of
  the role's cap (`role.amend`'s append updates the same row), are judged one after
  the other: the second waits for the first to commit or roll back, then
  counts what it committed. The circle feat's tests hold it from two
  sessions: two tenures of a role capped at one, written at once, of
  which exactly one is accepted, and a tenure written while a motion
  lowers the role's cap to one.
- A tenure may name the record it is held for, `held`, a Ref
  (`<kind>/<id>`) of a kind a slice keeps (`cella.lets_refer`), one of
  another kind refused by `circle.capped`, naming the declaration that
  would allow it. One role then serves every record of its kind, a
  tenure for each, as a role template, as a `*` role serves
  every circle: one role, and a tenure of it naming each record, never
  one role per record. Core knows no project: what a role held for a
  record is for, and the kind it is held for, are the slice's that
  registers it, and core names none. Its cap counts the tenures held for
  one record, so a role capped at one is one holder a record. A tenure
  naming a record sits beside the circle's membership,
  never in its place: it shows in `circle.seat` in its circle with its
  role, and holds its role's mandates alone, a mandate on its role scoped
  `held` covering that record alone ([mandates](#mandates)); it seats
  its holder on none of the circle's motions (`circle.seated`) and holds
  none of the mandates granted to the circle's members, which a seat in
  the circle holds. A tenure naming none, and every mandate scoped as before, read
  as they always have. One seated and ended on one day held its role on
  no day, its `until` its `since`, as a tenure replaced the day it was
  seated leaves it.

- A slice declares the role its tenures naming a record are held in, a
  role template, once, in its migration, by `circle.register_role`
  (its id, its name, its duty and its cap, `holders`), as it registers
  a setting by `circle.register_setting`: a `*` role, every working
  circle's, so a tenure of it is held in the
  circle of the record it names. The first slice to register an id
  owns it, kept as the role's `owner`: the same slice registering it
  again changes its name, its duty and its cap, another is refused, and
  so is an id a motion made a role of, even the later of two registering
  it at once, and told to take another id. No motion changes a role a slice
  registered: membership-motion refuses
  its amendment, at the proposal and as it is written; an org grants it mandates
  by motion as it grants any role's, and it holds none of its own. A
  slice's SQL never writes `circle.role`, which `writes` refuses outside
  core circle and its core grafts, as it refuses any table a slice does
  not own.
- Both draw their ids from one sequence, so a seat's id names one row
  of either. One with no `since` was held before the records began; an
  ended one keeps its row with `until`, so who sat where on a past day
  reads back.
- `circle.seat`, a view: where each person sits, read from the two and
  never stored, by `circle`, `member` (the person), `role`, `since`,
  `until` and `held`, the record a tenure is held for, none on any other
  row. A person member sits as such, with no role; a tenure
  seats its holder in its circle with its role; a tenure of a role that
  is a member of a circle seats its holder there too, with no role, for
  the days the two overlap, so the role's mandates reach no further than
  they do, but for a tenure held for a record, its holder's role for
  that record alone, which the role's membership of a circle seats
  nowhere. This last row has no id of its own. It reads as its reader,
  so it shows what the members and the tenures let them read.
- `circle.seated(circle, day)`: the people seated in a circle on a day,
  from which the motion feat fixes a motion's roll.
- `sitting(db, person, from, until)` (`./api`): the circles a person
  sits in on any day of a span, the assembly first, which a form offers
  as the circles a record may be worked for, and `offering` (`./models`)
  puts the one the record's own circle names first where they sit in
  it, as the week of time offers a project's circle.
- `spans(db, person)` (`./api`): every circle a person has sat in, in
  the same order, each with its seats' spans, and `sittingOn`
  (`./models`) the circles of those sat in on a day, so a form whose day
  changes offers that day's circles with no read of its own, as a
  project's Time form does.
- `lenses(db, person, day)` (`./api`): every circle the person reads,
  those they sit in on the day first, then the rest, each marked
  `sits`, which the org selector offers as the circle the member is in
  ([the circle you are in](../../../../../_corpus/doc/architecture/the-shell.md#the-circle-you-are-in));
  for a person who reads no circle, as one who is no member reads none
  ([who reads it](#who-reads-the-structure)), the assembly alone, its
  id and name as `circle.applied()` gives them to whoever may apply,
  and the features it shows.

The app role and the guards role may select, the app role what [the
structure's reading](#who-reads-the-structure) lets it; the app role may insert a
  member, through `seat.add`, and end one, through
`seat.remove`, and a role's membership of a circle, through
`role.seat`, and end it, through `role.unseat`. It holds no insert,
update or delete on `circle.tenure`: those writes seat and end a tenure
only by circle's own functions, `circle.seat_tenure(id, holder, role,
circle, held, since)` and `circle.end_tenure(id, until)`, each running
as its owner, declaring its audience and callable by the app role
alone, the cap's trigger judging each as it would a row the app wrote.
A tenure held for a
record is seated and ended by core's published tenure write,
`seatingHeld(tx, { circle, member, role, held })` and
`unseatingHeld(tx, …)` (`./api`), called from the handler of the slice
that declares its role, inside that slice's write and under that
command's own power, its entry the slice's, citing no motion; no
command of circle's carries one, so a seat a motion gives names no
record. Its entry carries what it seated and ended under `tenures`,
`{ seated: [{ seat, circle, member, role, held }], ended: [seat] }`,
by circle's own keys, which the slice's handler returns from each call;
core folds it by `circle.fold_tenures`, which the slice's own fold of
its op calls, seating and ending each again by its seat id on the
entry's day,
 and circle's evolve reads it as `tenured` and `unseated`
where the shell names the op (`Holds`), as it reads an admission's
seat (`Admits`).
A person is made a member of a circle inside another slice's write by
core's published circle membership write, `joining(tx, { circle,
member })` (`./api`), from the verdict date, a plain member with no
role, under that command's own power, its entry the slice's, citing no
motion. An admission makes the admitted a member of the root circle so,
by a motion of whatever circle or by none: its entry carries the seat
and the root's id, `{ seat, circle }`, which `circle.fold_admitting`
folds into `circle.member`, and circle's evolve reads as `seated`
(`Admits`). A circle membership so made is ended on a day by core's
published write that ends one, `parting(tx, { seat, until })`
(`./api`), inside another slice's write as `joining` is: the plain
circle membership by its seat id ends on the day named, one ending
sooner left as it is, so the leaving of a worker ends their working
circle's on the day after their last. A slice whose write makes or ends
one so carries it under `members`, `{ joined: [{ seat, circle, member
}], parted: [{ seat, until }] }`, by circle's own keys, which its
handler returns from each call; core folds it by `circle.fold_members`,
which the slice's own fold of its op calls, each joined from the
entry's day and each parted on the day it names, and circle's evolve
reads it as `seated` and `unseated` where the shell names the op
(`Joins`): employment's hire and leaving
([employment](../../../feats/employment/index.md#the-working-circle)).
 Lanterne's members and
tenures are seeded, the lead role's seat in coordination among them.

## Authority

Authority flows down the mandates, from the assembly. Every mandate has
an issuer, the circle whose motion adopted its policy, and every
mandate the assembly did not issue has a parent: a mandate its issuer
holds as a whole, a collective mandate, for the same power. So the
mandates form a provenance tree by `parent`, and what is under a circle
or a role is what it issued, never where it sits. The assembly holds
every power inherently, the org's members being its sovereign: a
mandate it issues is a root, with no parent, and the founding motion
issues the first of them from the legal form. Any other circle issues
a mandate only under one it holds: coordination grants Web's lead
`approve-expense` under the `approve-expense` the assembly granted
coordination, and may grant none while it holds none.

To issue, the assembly needs no mandate above it; to use a power by
motion, it needs a collective mandate of its own, as every circle does,
so ending its `suspend-member` stops it suspending members. Through its
`adopt-policy` it grants itself again any power it ended, so that one
it always keeps: `circle.sovereignty` says why the assembly would hold
no collective `adopt-policy` mandate in force on the verdict date, with
no `until` and never revoked, once a write or a motion is carried out,
one whose `from` is a later day keeping nothing until then, so a
replacement leaves no day without one; and `circle_policy.sovereign`, on
every write that adopts, replaces or ends a policy, refuses one that
ends or replaces a policy granting such a mandate (`circle.sovereign_by`)
and leaves it without one. A motion of the assembly ending its last such mandate,
or replacing it with one that lapses or that applies only from a later
day, is refused at its proposal and again as it is written, the
refusal saying that the assembly would lose the power to adopt policies
and that adopting another in its place, in the same motion, keeps it.

A mandate is narrower than its parent: it grants the same power; its
cap is no wider, so where the parent is capped it limits a write by at
most the parent's limit or budgets the same period by at most its
budget; its scope is no wider, any under a parent on the whole org,
and under one on a circle a scope that resolves to the same circle,
each compared as it resolves and never as it is written: `own` resolves
to the grantee's circle, a circle itself, the circle a role belongs
to or the circle whose members it names, and on a role every circle
has (`*`) or the members of every circle to each circle it is held in,
so it is no wider only than a parent on the whole org or another `*`
role's `own`. Web's `own` `manage-project` lets Web grant its own
lead's `own` one, but not Brand's lead's, which covers Brand; and a
grant scoped `own` to Web's lead under a parent scoped `{scope: web}`
is the same, not wider; and `held` resolves as `own` does, so it is no
wider than an `own` or a circle it resolves to, since the record a
tenure is held for is one of the circle it is held in, while under
`held` only `held` is no wider; `holder`, whose records may be of any
circle, is no wider only than a parent on the whole org or another
`holder`, and under `holder` only `holder` is no wider, said "its
holder's own records". A scope that is wider says how each
resolves: Brand's lead's `own` covers "own (brand's)", wider than its
parent, which covers "own (web's)" alone; its
term is no
longer, from no earlier and until no later than the parent's; and its
procedure, where it states one, is no looser
than what the parent's chain asks, which the motion feat checks, since
core knows procedures by name alone. The parent is found as the policy is adopted,
`circle_policy.parent_of(policy)`: the first of the issuer's mandates for the
power, standing on the day the policy applies, that the new one is
narrower than, or else the first it holds for the power, so a refusal
says how the new one is wider. It reads the policy's values through
`circle.parent_for(issuer, power, limit, budget, per, scope, from,
until)`, which finds the same for values no policy holds yet, so the
motion feat judges a grant before it is proposed by the SQL that finds
its parent as it is adopted. A grant from a circle that holds no
mandate for its power, or one wider than all it holds, is refused. A role every
working circle has (`*`) is the assembly's to grant, so its mandates
are roots; a legal mandate, the law's, is in none of it. A power exercised "by
motion" is a collective mandate, held by a circle and used only through
a motion of that circle.

## Revocation

Revoking a mandate revokes everything issued under it. Ending a mandate
policy, or replacing it, revokes its mandate and every mandate below it
in the provenance tree, on the same day, in the write that ends or
replaces it: `circle.revoke(mandate, day)` walks the tree down from it
(`circle.under`) and revokes each that still stands then, returning
them, the mandate first, so the write submits each it revoked. When the
assembly ends coordination's `approve-expense`, Web's lead's, issued
under it, is revoked the same day, and a Web expense its lead approves
after is refused. A mandate already revoked, or expired, by that day is left
as it is; one to be revoked later has its day brought forward, the one
change a revoked mandate allows. The policies of the mandates revoked
below stay in the register, their mandates granting nothing, and a
motion of their own circle may still end them.

A handover revokes nothing: the role holds the mandate, and a change of
tenure changes who holds the role, never what it holds.

## Lifecycle

| Thing | States |
|---|---|
| circle | created, by a motion, with the default bundle in force that day → dissolved |
| mandate | granted, as its policy is adopted → revoked, as its policy ends or is replaced, or as a mandate it is issued under is revoked, or expired at `until` |
| legal mandate | in force from its `from` → ended by the `from` of a row superseding it, or at the `until` the law fixed; a repeal supersedes it with a row granting nothing |
| tenure | held → ended; a handover ends one and begins the next, and ends no mandate |
| member of a circle | a person or a role, from → until |

## Founding

An org's root circle comes in with its founding, the log's first entry
([founding](../../../grafts/membership-motion/index.md#founding)), and
circle publishes its part of it: `found` (`circle:circle:found`)
writes the root, the one assembly, by the id and display name the
founders set, with its purpose and the procedure it decides by, and
seats each founder in it as a plain member from the founding day, as
an admitted member comes to be one (`circle.fold_admitting`), so a
mandate the founding's policies grant to the members of the root
circle, as open books does, is each founder's. Where the template
the founders started from makes them
([templates](../../../feats/motion/index.md#templates)), it makes
each circle beside the root, deciding by consent as every circle is
made, with the founders the founding seats in it, and installs the
feats it names, an install refused where an install by motion on a
org that has none would be (`circle.install_flaw`); its entry carries
them under `circles` and `installs`, which its fold writes after the
root and evolve reads as a creation, its seats and an install
(`beside`). It is
circle's own code and SQL, folded by its own fold, `circle.fold_root`;
the founding's write runs its state and logs its payload inside its
own, as an application runs the motion feat's proposal, and the
founding's fold calls circle's, so the notary spans circle's schema as
it settles. `found` is a part of the founding's write
(`membership-motion:scope:found`) and never a write of its own: settled
alone, its guard, `circle.roots`, refuses it, whatever the log holds,
saying it is a part of the founding and to found the org through
`membership-motion:scope:found`, so no root comes in but with the
founding's other parts and under its guard. Inside the founding's
write, a founding being the log's first entry, its state reads the log
empty before it writes, and refuses a log that holds one. It issues the root no copy of the default
bundle, which a creation issues: the bundle is a policy, and the
founding's first policies come with its motion. Every other circle is
created by a motion.

Its request, `{ circle, name, purpose, procedure, founders }`, is
public ([V. Evolution](../../../../../_corpus/doc/architecture/axioms.md#v-evolution)):
the founding composes it, so it only expands, fingerprinted member by
member in `apps/org/public.json`.

`_tests/found.test.ts` (`cella test slice circle`) refuses `found`
settled alone on an empty log, leaving it empty; founds an empty
scope's root and its seats through a wrapping write, as the founding's
write runs it; refuses it on a log that holds an entry, by its guard
and, run inside another write, by its state, each leaving no row, and
refuses a founder named twice and a root with no founder; and folds the founding's entry into a fresh scope,
and replays it by evolve, row for row.

## Commands

| Action | Label | Why |
|---|---|---|
| `POST /api/circle/create` | ordered | a new circle, by motion |
| `POST /api/circle/amend` | ordered | a circle's name, purpose or procedure, by motion |
| `POST /api/circle/arrange` | ordered | the org's layout, at the root, by motion |
| `POST /api/circle/feature.arrange` | ordered | the org's layout, at once, by whoever holds `arrange-features` over the root |
| `POST /api/circle/show` | ordered | a group a circle shows or not, by motion: one row, from what it was |
| `POST /api/circle/hide-item` | ordered | a menu item a circle hides or not, by motion: one row, from what it was |
| `POST /api/circle/enable` | ordered | a feature a circle enables or not, by motion: one row, from what it was |
| `POST /api/circle/install` | ordered | feats, or a category, the org installs, by motion: what was installed changes what the layout knows |
| `POST /api/circle/group.show` | ordered | a group a circle shows or not, at once, by whoever holds `arrange-features` over it |
| `POST /api/circle/item.hide` | ordered | a menu item a circle hides or not, at once, by whoever holds `arrange-features` over it |
| `POST /api/circle/feature.enable` | ordered | a feature a circle enables or not, at once, by whoever holds `arrange-features` over it |
| `POST /api/circle/role.make` | ordered | a new role in a circle, by motion |
| `POST /api/circle/role.amend` | ordered | a role's name, duty or cap, by motion |
| `POST /api/circle/seat.add` | ordered | who holds which role |
| `POST /api/circle/seat.remove` | ordered | who holds which role |
| `POST /api/circle/role.seat` | ordered | where a role's holders sit |
| `POST /api/circle/role.unseat` | ordered | where a role's holders sit |
| `POST /api/circle/icon` | confluent | a circle's icon, at once, by whoever holds `arrange-features` over it: the last writer wins |
| `POST /api/circle/view.save` | confluent | a view of a collection the circle keeps, at once, by whoever holds `arrange-features` over it: each save a view of its own id |
| `found`, from the founding | ordered, `first` | the root and its founders' seats, once, in the log's first entry |

A mandate has no action of its own: it is granted and revoked by the
motion feat's `motion:policy:adopt` and `motion:policy:end`, both
ordered, which the motion feat extends with circle-policy's `granting`
and `revoking`. Creating a circle places it nowhere: circles never nest.

- A mandate's grant and revocation change what a role may do. A
  revocation takes effect at its receipt: a write received after it is
  refused; a share already granted runs out on its own.
- **create** makes a circle, by the motion it cites: its id, name and
  purpose, deciding by consent until a motion changes its procedure,
  beside every other and inside none. It commits the circle and the
  default bundle in force on the verdict date (`circle.bundle`) as the
  circle's own copy, a mandate to the circle's role for each of the
  template's, so its members read its records and its roles act on
  them from that day.
  Ordered, since the same motion's later actions seat people in it.
- **found** makes the root and seats its founders, inside the founding
  ([founding](#founding)); a call of it is all or nothing, as the
  founding is.
- **amend** changes a circle's name, its purpose or its procedure, by
  the motion it cites, each from the verdict date; its id never
  changes, so every record, mandate and seat it owns stays its own. It
  commits what it changed and what it was. Ordered, since the
  procedure it sets decides the motions put to the circle after it.
- **arrange** replaces the org's layout by the listing given, at the
  root, by the motion it cites, ordered as what a motion carries is;
  and **feature.arrange** the same at once, citing no motion, by the
  actor's own `arrange-features` over the root, ordered too, since two
  arrangements of the whole layout do not commute. Both commit the
  listing, the ids its groups keep, the layout it replaced, as
  `circle.layout()` spells it, the features installed as it is
  arranged, `installed`, which the layout then knows, and those that
  waited in the default group, `waiting` ([features](#features)).
- **show**, **hide-item** and **enable** set one row of a circle's, a
  group of the layout it shows or not, a menu item it hides or not and
  a feature it enables or not, by the motion each cites; **group.show**,
  **item.hide** and **feature.enable** the same at once, by the actor's
  own `arrange-features` over the circle. Each commits the row and what
  it was, read under the circle's lock; ordered on that row, since two
  opposite writes of one row do not commute, and never over the whole
  listing.
- **role.make** makes a role in a circle, or a `*` role every working
  circle has, by the motion it cites: its name, duty and cap, and its
  id, which the motion's proposal took from its name: in lower case,
  its accents dropped and ø, æ, œ, ß, ł, đ and þ spelt o, ae, oe, ss, l, d and
  th, each run of anything but a letter or a digit one hyphen, with
  `-2`, `-3` and on after it where a circle or a role already holds
  that key or an earlier action of the motion makes it; a name with no
  such letter takes `role`. Where a circle or a role has taken the id
  since, the make is refused, never given another; its entry carries
  the id, which its fold inserts. It holds nothing until a motion grants
  it a mandate. **role.amend**
  changes a role's name, its duty or its cap, from the verdict date;
  a field the motion leaves out stays as it was, and a cap it gives as
  none lifts the role's, so the role is uncapped from that day; its
  entry carries the cap as given, none too, and its fold sets it so.
  Its id, its circle, its tenures and its mandates stay. Both are
  ordered, since the same motion's later actions seat people in the
  role and a cap counts the seats on the day.
- **message**, a post to the channel, is planned, not built, so it is not
  declared ([commands](../../../../../_corpus/doc/architecture/commands.md)): messages are to merge in any order.
- **seat.add** and **seat.remove** begin and end a tenure, where they
  name a role, or a person's membership of a circle, where they name
  none, and so change who may use the powers a mandate grants. A
  handover is a motion ending one tenure and beginning the next, in that
  order, since the role's cap counts both on the verdict date; every
  mandate stays on the role, and every seat the role brings, as the lead
  role's in coordination, moves to the new holder. Spending writes read
  seats through `circle_person.may`, so they are ordered.
- **role.seat** makes a role a member of another circle, from the
  verdict date, so whoever holds the role sits there, with no role, for
  the days their tenure runs: the holder of a later tenure sits there
  with no seat of their own, and one whose tenure ended no longer does.
  **role.unseat** ends that membership on the verdict date and leaves
  every tenure of the role standing. Both change who sits where, and so
  who reads and votes there, so they are ordered.
- **icon** sets or clears a circle's own icon, a cosmetic setting, and
  **view.save** saves a view of a collection to it ([views](#views)),
  each at once by the actor's own `arrange-features` over the circle;
  confluent, since the last icon written stands and each view saved is
  one of its own id.

Every command, a circle's, a role's and a seat's, the layout's two
arrangements, the rows' six settings, the icon and a view's save, takes
a list of items and answers one shape, `Called`
([plural calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`. An arrangement replaces the whole layout, so a call of
several applies all or none. What a motion carries stands or falls
together, so a call of a circle's, a role's or a seat's commands, each
item citing its motion, applies all or none, as a call of rows by
motion, `show`, `hide-item` and `enable`, does; the same rows at once, `group.show`,
`item.hide` and `feature.enable`, are each their own row, so their
caller chooses per call whether a call of several applies all or none
or each one its guards let stand, all or none where it does not say.
An icon and a view are each their own, so a call of several applies
each one its guards let stand. A call of several is one entry, signed
once, of one op: its items all cite a motion, or none does; a call of
one is the entry it always was, as a passing motion's close, whose
effects write one item at a time, calls each action it carries out.
Its commands answer no query by id: circles, roles and seats are read
by their collections, and the views a circle keeps by theirs
(`kept`). Circle is held by `tools/calls.mjs`, so `feat-check`
refuses a command of it whose api function takes one item or answers
one write's outcome.

The icon's and a view's forms declare their fields beside their
readers, in `server/api/forms.ts`, and a command's flags, and its body
in the description, are those fields
([rest](../../../../../_corpus/doc/architecture/shells.md#rest)): an icon's
`icon` (a text, empty for none); a view's `collection`, `name` and
`spec` (its spec as one JSON object, a text), each required, and
`published` (`true` or `false`). So `cella circle icon --help` lists
them, and a flag or a field none declares is refused before anything
is signed. Circle is held by `tools/forms.mjs`.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `circle:circle:amend`, `circle:circle:arrange`, `circle:circle:create`, `circle:circle:enable`, `circle:circle:found`, `circle:circle:hide-item`, `circle:circle:install`, `circle:circle:show`, `circle:feature:arrange`, `circle:feature:enable`, `circle:group:show`, `circle:item:hide`, `circle:role:amend`, `circle:role:make`, `circle:role:seat`, `circle:role:unseat`, `circle:seat:add` and `circle:seat:remove`.

## Powers

| Action | Power or check | Lanterne |
|---|---|---|
| a mandate policy adopted or ended | `adopt-policy` or `end-policy`, collective mandates: the cited motion adopts or ends it, and carried | the assembly or coordination, by motion |
| create | `create-circle`, a collective mandate: the motion it cites creates this circle | the assembly, by motion |
| found | none: its check is `first`, the log's first entry, before any policy grants a power | the root, before the log |
| amend | `amend-circle`, a collective mandate: the motion it cites changes this circle so | the assembly, by motion |
| arrange | `arrange-features`, a collective mandate covering the root: the motion it cites arranges the org's layout so | the assembly, by motion |
| feature.arrange | `arrange-features`, a mandate on a seat covering the root | none in Lanterne: the assembly arranges it by motion |
| show, hide-item, enable | `arrange-features`, a collective mandate covering the circle: the motion it cites sets this row so | the circle itself, by its own motion, for every circle but Hiring, whose coordination does; the assembly any |
| install | `install-feats`, a collective mandate covering the root: the motion it cites installs these feats | the assembly, by motion |
| group.show, item.hide, feature.enable | `arrange-features`, a mandate on a seat covering the circle | a circle's lead, their own circle's |
| role.make, role.amend | `amend-circle`, a collective mandate: the motion it cites makes or changes this role so | the assembly, by motion |
| message | `discuss`, held in the circle | the circle's members |
| seat.add | `seat-member`, a collective mandate: the motion it cites gives this seat | the assembly, admitting a member; coordination, seating one in a working circle, and the assembly in coordination or itself |
| seat.remove | `seat-member`, a collective mandate: the motion it cites ends this seat | as seat.add |
| role.seat | `seat-member`, a collective mandate: the motion it cites seats this role in this circle | as seat.add: coordination, a role in a working circle, and the assembly, a role in coordination |
| role.unseat | `seat-member`, a collective mandate: the motion it cites ends this role's seat | as seat.add |

A circle is created by the motion it cites, a `circle` action of a
motion of a circle holding `create-circle`: the guard that judges it is
membership-motion's, which joins the motion, that the cited motion
creates this circle with the name and purpose it gives, and that the
entry names the bundle in force that day. The same motion may seat
people in it by its later actions, whose proposal reads the circle an
earlier action creates as one there is.

A circle is amended by the motion it cites, an `amend-circle` action
of a motion of a circle holding `amend-circle` that may decide about
it (`motion.decides`), which membership-motion's guard judges at the
proposal and again as it is written: the circle is one there is; a
name given is not blank and no other circle's; a procedure given is
one in force on the day, built in or a policy's (`motion.decides_by`);
and it changes something. It changes no feature: an amendment giving
features is refused, naming `arrange-features`. Each refusal names the
circle, the value it read and what would fix it.

A circle's features are arranged by the motion it cites, an
`arrange-features` action of a motion of a circle holding
`arrange-features` over it (`circle.arranges`), the circle itself
among them, which membership-motion's guards judge at the proposal and
again as it is written: the motion's circle holds the power over the
circle, and the listing is sound (`circle.listing_flaw`). Or at once,
by a holder's own write, which core's guard on every op with a power
and `circle.arranged` judge. Each refusal names the circle and what
would fix it, the circle that holds the power over it among them.

A role is made and changed the same way, by a `role` or `amend-role`
action: the role's circle is one the motion's circle may decide about,
and a `*` role is the assembly's alone; a new role names no id: the
proposal gives it the one its name gives, which the guard checks; a name given is not
blank and no other role's in its circle; a cap is a positive count or
none, and not below the tenures of the role running on the day, a
cap given as none lifting it and a cap left out reading as the role's
own. Each refusal names the
role, the value it read and what would fix it.

A seat is given and ended by the motion it cites: the guards that judge
it are membership-motion's, which joins the motion, that the cited
motion gives or ends this seat, one that counts
(`circle_person.counts`): in the assembly an active member's and
elsewhere any person's whom membership has not suspended or let go;
that it carried is the motion feat's. An admission gives one, the new member's in the
motion's circle in its `member` role; a `seat` or `unseat` action
names any other.

A role is seated in a circle, and unseated, by the motion it cites, a
`seat-role` or `unseat-role` action naming the circle and the role,
which membership-motion's guards judge at the proposal and again as it
is written: the circle and the role are ones there are; the role is
not the circle's own, whose holders sit there by their tenures, so a
role of one circle is seated only in another, and a `*` role, held in
every working circle, in any; a role sits in a circle once, so a
second seat while one runs is refused; and ending one names a seat the
role holds there. Each refusal names the role and the circle, and what
would fix it. Circles and roles have no end of their own, so none is
refused for having ended.

A mandate's policy is carried by a motion: it cites it, which the
motion feat checks asks this, was put to a circle
that may decide it and that holds the collective mandate for the
power, and that it carried, and which
`membership-motion` carries out when it passes.

## Guards

The guards that read a policy are circle-policy's, since the circles
know no policy ([its doc](../../grafts/circle-policy/index.md#guards)):

- `circle_policy.grants`, which the motion feat attaches to `motion:policy:adopt`:
  a mandate policy the write adopted has its mandate, to the grantee,
  for the power, capped, scoped and on the days its values and its
  policy say; the mandate of the policy
  it replaces is revoked by the day it applies, and with that mandate
  every mandate issued under it (`circle.outlives`, the first still
  standing, as a reason); and no policy of another kind has one; a
  disclosure rule has its values in `circle.disclosure`, and a
  publication its parts in `circle.publication`, the particulars
  their values in `circle.particulars`, and a human-only rule exactly
  the commands it marks in `circle.human_only`, on its days, and those
  of the rule it replaces are revoked the day it applies.
- `circle_policy.revokes`, which the motion feat attaches to `motion:policy:end`:
  the mandate, the disclosure values, the publication, the
  particulars or the human-only commands of a policy the write ended are
  revoked by the verdict date, and with the mandate every
  mandate issued under it, down its provenance tree (`circle.outlives`).

The circles' own:

- `circle.enabling`, which the circles attach to every op a feat or a
  graft registers in `cella.power`, by a trigger on it as each
  migrates: each feature the op concerns (`circle.concerns`), a feat's
  own, every feat a graft joins, but core's, the motion feat's and
  membership's, the org's register, is
  enabled in the circle of its own end (`circle.enabled`): of each end
  whose power it names over its records (`cella.owning`,
  `cella.reading`), else of the record the write concerns; else the
  first that is not, the circle and what it enables, as a reason, an
  end's saying first that the write binds a record of that circle; a
  payload naming no circle is refused, naming the op, unless its feat
  registers it the root's by design (`circle.rootward`)
  ([features](#features)).
- `circle.narrows`, which the motion feat attaches to both: after the
  write, every mandate standing on the verdict date, in force or yet to
  be, is a root the assembly issued, or is issued under a parent its
  issuer holds, standing with it, and is narrower than it
  (`circle.overreach(day)`, the first that is not, as a reason, and
  `circle.wider`, how a mandate's values are wider than a parent's, its
  scope and the parent's each compared as it resolves, `own` to its
  grantee's circle ([authority](#authority))). A
  grant from a circle holding no mandate for its power, or wider than
  every one it holds, is refused; so is a write that leaves a mandate
  standing under one that no longer stands, which `circle.revoke`
  revokes with it ([revocation](#revocation)).
- `circle.roots`, on `circle:circle:found`: circle's part of a founding
  is never settled alone, whatever the log holds: `circle's part of a
  founding, the root and its seats, is never a write of its own: it is
  written inside the founding's write, the log's first entry. Found the
  org through membership-motion:scope:found.`

Each guard's conditions are circle's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): a
row's write, a group shown, a menu item hidden or a feature enabled,
says its value and what it was, each a boolean, that differ, and leaves
the circle's row as it says; one whose two are the same changes
nothing, and is refused by one of two rules, by the value it says, so
its words say the row as it stands, "the circle ops shows the group
books so already" where it says true and "the circle ops does not show
the group books so already" where it says false; a view's save names a circle there is, its
spec an object, and says whether it is published; an install gives its
feats and what was installed, each a list, and a retire those and the
grafts retiring with them. A flaw a motion's proposal judges too
(`row_flaw`, `item_flaw`, `enable_flaw`, `install_flaw`,
`retire_flaw`), an install's or a retire's feats against the catalogue
and the org's installs, a retire's grafts against those joining its
feats, and a view's collection and name, each a pattern, are rules
`sqlOnly`, written by hand at their place, so the proposal and the
write are judged by one SQL. The guards stay hand-written SQL, the
authority, and each says its rule's words, its reason and its fix with
the values it read: the circle by its id, the group, the menu item or
the feature by its name, the names an install or a retire carries, and
what a flaw function found, in brackets after its rule's reason, so a
refusal reads the same in the preview and from the notary, and a
handler's refusal by a rule fills the same words from its state. The
driver, `server/drivers/pg/rules.ts`, lists each guard circle
registers, `circle.showed`, `circle.hid`, `circle.enabled_as`,
`circle.viewed`, `circle.installs` and `circle.retires` with the
columns their rules read, `circle.arranged` and `circle.enabling`
`sqlOnly`, each over several records and no `SELECT CASE`, and
`circle.roots` `sqlOnly`, reading no term at all, since it refuses
circle's part of a founding settled alone, whatever it carries.
`_tests/conformance.test.ts` (`cella test conformance circle`) holds
each guard's `WHEN`s equal to its rules compiled and its `THEN`s to
their words, and refusing and allowing as `decide` does over generated
states, by the same rule and in the same words. `circle.narrows` is
the motion feat's to attach.

## Handlers

A mandate's grant and revocation, `granting(tx, policy)` and
`revoking(tx, policy)`, are circle-policy's
([its doc](../../grafts/circle-policy/index.md#handlers)).

Every handler loads, decides, evolves and appends
([handlers](../../../../../_corpus/doc/architecture/code.md#handlers)): it
loads what the command names through the port, as evolve holds it, with
the actor and the verdict date, reads the command as the domain event
its entry will be, evolves what it loaded by circle's evolve
(`shared/models/evolve.ts`), judges it by circle's rules, on the payload
and the state evolve leaves, and appends it (`appending`,
`server/handlers/evolving.ts`). A rule's refusal comes before evolve's,
in the rule's reason and fix. The guards still judge each write as the
notary settles it: what the rules over several records say, a role's
cap and a motion's carrying it are theirs alone. A circle or a role an
amendment or an icon names is loaded first as its actor reads it,
before the write's transaction, under every row-level policy they read
by ([reading](#reading)): one not there, or one they cannot read, is
refused in the same words, so a refusal never tells that it exists.

- `amend`, `arrange`, `show`, `hideItem`, `enable` and `amendRole` each
  write the write its builder in -ing makes (`amending`, `arranging`,
  `showing`, `hiding`, `enabling`, `remaking`), which a graft may
  extend in its transaction as it writes it: membership-motion keeps
  what each change its motion carries out replaced inside that change's
  own state ([its doc](../../../grafts/membership-motion/index.md#schema-of-the-roll)).
- Every command's function takes a list of items and maps its builder
  over them, one write an item, which core's db runs as one call
  (`call`, [db](../../libs/db/index.md)), all or nothing as its label
  declares, and answers `Called`. Each is named for its op as
  `tools/calls.mjs` names it: `create`, `amend`, `install` and
  `retire`; `found`; `makeRole` and `amendRole`; `addSeat` and `removeSeat`;
  `seatRole` and `unseatRole`; `icon` and `saveView`. `arrange`,
  `show`, `hideItem` and `enable` are each of the op its items' motion
  names, the motion's where each cites one, the holder's at once where
  none does, and `arrangeFeature`, `showGroup` and `enableFeature` are
  the same functions by the holder's ops' names.
- `found` (ordered, `first`): its write, `founding` in `./api`, whose
  state and payload the founding's write runs inside its own, reads the
  log empty, a log holding an entry refused, and loads the root it names under its lock, a circle there
  already refused; reserves a seat's id for each founder from the
  seats' sequence, a founder named twice and a root with none refused;
  evolves the root from none, an assembly with the name, purpose and
  procedure given, and each founder seated in it as a member from the
  verdict date; and appends them, the root by circle's own function,
  `circle.found_root(id, name, purpose, procedure)`, running as its
  owner, declaring its audience and callable by the app role alone,
  which makes the one assembly only on an empty log where none is: the
  app role inserts a circle by its id, name and purpose alone, so no
  write but the founding makes the root. It submits `{ root: { circle, name,
  purpose, procedure, seats: [{ seat, member }] } }`, under `root`, so
  the founding's payload carries it beside the other slices' parts.
- `create` (ordered): loads the circle the cited motion names, an id a
  circle holds refused there, evolves it by the id, name and purpose
  the motion gives and appends it, then issues it its own copy of the
  bundle in force on the verdict date (`circle.furnish`), mandates,
  which evolve leaves out; it commits them with the motion. The
  membership-motion graft carries it out as a passing motion's `circle`
  action.
- `amend` (ordered): loads the circle as its actor reads it, an
  amendment of none, or of one they cannot read, refused there, then
  again under its lock on the write's transaction; its entry's `was` is
  each term it changes as loaded there, and a circle's version is its
  name, purpose and procedure as loaded, so an amendment over a circle
  another changed since changes no row and is refused.
- `arrange` (ordered): loads the org's layout under the root's lock,
  every circle's shown groups and hidden items with it, and the ids
  its groups keep (`circle.grouped`); evolves it into the listing and
  appends it, laid as `circle.lay` lays it, what it drops of every
  circle's rows dropped with it. A listing `circle.listing_flaw`
  refuses, or a circle that is no root, appends nothing, for the guard
  to refuse it in its words.
- `show`, `hideItem` and `enable` (ordered on their row): load the
  circle's row under the circle's lock, the group or the menu item it
  names held against an arrangement dropping it, its entry's `was`
  the row as loaded; evolve it, judge it and append it. Where the
  circle, the group or the item is none, each appends nothing, for the
  guard to refuse it in its words (`circle.row_flaw`,
  `circle.item_flaw`, `circle.enable_flaw`).
- `install` and `retire` (ordered): load the org's installs, with the
  feats the names name and, for a retire, the grafts joining those
  installed (`circle.named`, `circle.joints`); evolve the feats
  installed, a retired one reinstated, or retired on the verdict date,
  and append each only where its install is still as loaded. Their
  guards judge the names and that the motion carries them.
- `icon`: loads the circle as its actor reads it, one there is not, or
  one they cannot read, refused there, then again on the write's
  transaction, and appends its icon, the last write winning.
- `saveView`: loads the circle and appends the view evolve made, by an
  id of its own; a spec that is no object is refused by circle's rule
  before it, and a view to a circle there is not appends nothing, for
  `circle.viewed` to refuse in its words.
- `makeRole` and `amendRole` (ordered): load the role the command
  names. A making loads none, on the write's transaction, and its
  append inserts the role evolve made, an id a circle or a role has
  taken since refused (`circle.free`); an amendment loads the role as
  its actor reads it, before the write's transaction, an amendment of
  no role, or of one they cannot read, refused at the load, and its
  entry's `was` is each term it changes as loaded. A role's version
  is its name, duty and cap as loaded, so an amendment over a role
  another changed since changes no row and is refused.
- `addSeat` (ordered), and `seating`, its state alone, which a passing
  close runs in its own transaction for each member it admits: reserve
  the seat's id from the seats' sequence, evolve a tenure of the role it
  names, or a membership of the circle where it names none, from the
  verdict date, and append it, and commit its id, circle, member, role
  and the motion it cites. A role's cap is judged by its guard alone
  as the append inserts the tenure (`circle.capped`), so two tenures
  written at once wait on each other.
- `removeSeat` (ordered): loads the person's tenure of the role in the
  circle running on the verdict date, or their membership of it where
  it names no role, evolves its end on that day and appends it, and
  commits the same, a seat of none where none runs. A seat's version is
  its running, so the end of one another write ended since is refused.
  The membership-motion graft carries out the seats a passing motion
  gives and ends, as its reaction to the close.
- `seatRole` and `unseatRole` (ordered): reserve, or load, a membership
  of the circle whose member is the role, evolve it from the verdict
  date or its end on it, and append it, touching no tenure; each
  commits its id, circle, role and the motion it cites. The
  membership-motion graft carries them out as a passing motion's
  `seat-role` and `unseat-role` actions.

They reach the database only through the `Circles` port
(`server/ports/`, [ports and
drivers](../../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: `load` reads a circle as its reader reads it,
`role` a role as the connection it is opened on reads, and `by` the
actor and the verdict date; `circle`, `layout`, `row`, `installs` and
`seats` load what a write names on its transaction, each as evolve
holds it with the actor and the verdict date; `append` writes what
evolve left of it; `furnish` issues a circle made its copy of the
bundle; and `hold` holds the circles a write is about to touch. Its pg
driver, `server/drivers/pg/circles.ts`, holds their SQL; the api binds
each handler to it, so `seating(tx, input)` and `hold(db, circles)`, as
the grafts call them inside their own transactions, take no port.

## Code

Circle is laid out ([laid
out](../../../../../_corpus/doc/architecture/package.md#laid-out)): its
package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`,
each file in its layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the circle, its seats, its actions, its rules, its evolve and a mandate's cap in words; `./models` |
| `server/ports/` | interfaces | `Circles`, what its handlers need of storage |
| `server/handlers/` | handlers | the circle's, the role's, the seat's and the layout's writes, each a call of items, `seating` and `hold`, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Circles` port over `circle.*`, its reads of `circle.*` and its rules' guards |
| `server/api/` | api | its slice and forms, each handler bound to the pg driver; `./api` |
| `client/components/` | components | `Chain`, `Roles`, `Structure` and `View`, and a mandate's cap and scope in words |
| `client/api/` | bindings | the handles of its `circles` and `mandates` collections, in `collections.ts`, by which other slices extend or list them and its views mount them, and its page's tabs, `circlesTabs`, by which a block names the tab it sits in; a mandate's cap in words, `cap`, is its public models', in `shared/models/words.ts`; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `circles` and `mandates` collections, the page of each and a circle's card, which the shell mounts by spec; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Folds

Each action that writes core's circles says how its entry applies to
the state before it (`server/drivers/pg/011-folds.sql`,
[folds](../../../../../_corpus/doc/architecture/commands.md#folds)), at version 1:

- `circle:circle:create` (`circle.fold_create`) inserts the circle by
  the id, name and purpose its entry carries, and the copies of the
  bundle it carries, and refuses where the default bundle in force on
  the entry's day is not the one its copies were made from.
- `circle:circle:found` (`circle.fold_root`, `server/drivers/pg/018-found.sql`)
  inserts the root its entry carries under `root`, an assembly by the
  id, name, purpose and procedure it names, and each founder's seat in
  it by its id, a member of the circle from the entry's day. The
  founding's own fold calls it.
- `circle:circle:amend` (`circle.fold_amend`) changes the circle's
  name, purpose and procedure to those its entry carries; it refuses
  where a term its entry says it was is not the circle's.
- `circle:circle:arrange` and `circle:feature:arrange`
  (`circle.fold_arrange`) replace the circle's features by the listing
  its entry carries; each refuses where the features its entry says
  they were, as spelt, are not the circle's.
- `circle:feature:enable` and `circle:circle:enable`
  (`circle.fold_enable`) set whether the circle enables the feature
  its entry names; each refuses where what its entry says the row was
  is not the circle's.
- `circle:circle:install` (`circle.fold_install`) installs the feats
  its entry names, `feats`; it refuses where the installs before it
  are not those its entry says, `was`, naming both.
- `circle:seat:add` (`circle.fold_seat_add`) inserts the seat by the id
  its entry carries, from the entry's day: a tenure of the role it
  names, or a membership of the circle where it names none, so a seat
  id a write rolled back took is never taken again.
- `circle:seat:remove` (`circle.fold_seat_remove`) ends the seat its
  entry names on the entry's day; one naming no seat, `0`, ends none.
- `circle:role:seat` (`circle.fold_role_seat`) inserts the membership
  of the circle whose member is the role, by the seat id, circle and
  role its entry carries, from the entry's day.
- `circle:role:unseat` (`circle.fold_role_unseat`) ends the membership
  its entry names on the entry's day; one naming no seat, `0`, ends
  none.
- `membership:member:admit` (`circle.fold_admitting`), by a motion or
  none, makes the admitted a member of the root circle by the seat id
  and circle its entry carries, from the entry's day, as `joining`
  made them one, a plain member with no role.
- An entry of another slice carrying `members` (`circle.fold_members`,
  called by that slice's own fold) makes each circle membership it
  joined from the entry's day and ends each it parted on the day it
  names, as `joining` and `parting` made and ended them.

What a policy's adoption and end write here, circle-policy folds
([its doc](../../grafts/circle-policy/index.md#folds)).

The roles and the circles a scope begins with are the founding's, whose
entry carries them with every other row it wrote, so a fold of
Lanterne's log holds them from its first entry
([folds](../../../../../_corpus/doc/architecture/commands.md#folds)).

Circle's evolve (`shared/models/evolve.ts`) makes the same state from
the same entries ([layers and
state](../../../../../_corpus/doc/architecture/getting-there.md#layers-and-state)):
`event` reads each entry of the folds above as a domain event, `evolve`
applies it to the state before it, and `replay` evolves a log in order
from the circles, roles, seats and layout its founding carried
(`carried`), each event upcast from the version its entry was written
at, as the notary stamped it (`$v`), to the latest before evolve sees
it ([domain events over
time](../../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)).
Every event is at v1, its version registered for each of circle's ops
by `cella.lets_version` beside its fold, in `011-folds.sql` to
`018-found.sql`. The root is made by its founding, `rooted`, an
assembly with the procedure it names, each founder seated in it as a
member from the entry's day. A circle is made by its creation and amended, each term
its entry carries none of kept; a role is made and amended, a cap
carried as none lifting it; a seat, a role's membership and an
admitted member's circle membership each begin on the entry's day, and a removal
or an unseating ends one there, none where its entry names no seat;
and an arrangement makes the layout the listing it carries, as
`circle.listed` reads it, its groups by the ids it gives and the
features it says were installed known, every circle's showing of a
group it leaves out and hiding of an item it leaves out dropped. A
circle's own rows follow its writes: a group shown or not, where the
circle and the group are there; a menu item hidden or not, where the
circle and the item are; a feature enabled or not, where the circle
is; its icon set or cleared, none changed where the circle is not; and
a view saved by the id its entry carries. An install installs the
feats its entry names, reinstating a retired one, and a retire keeps
each feat it names with the entry's day; the grafts a retire names
retire with their feats as the build joins them, so evolve holds none
of them. As the folds do, evolve refuses an amendment or an
arrangement of what is not there, or that says it was other than it
is; a show, a hide or an enable whose row was not what its entry says;
an install or a retire whose feats installed and not retired before
it are not those its entry says; and a view of a circle there is not,
or by an id taken. An admission is no op of circle's: evolve seats
from what one carries by circle's own keys, `seat`, `circle` and
`member`, whatever entry the shell hands it (`Admits`), so circle
names no other feat's op, and evolves it as a seat added, a plain
member with no role. The admission's entry carries only its own slice's
versions, since a feat registers versions for its own ops alone, so
that seat is made at its latest, as an `erased` a replay makes from an
erasure is. What a creation's copies of the default
bundle issue, its mandates, and the grantees a circle, its members or a
role brings are left out.

Replay equality holds it to its folds
([replay equality](../../../../../_corpus/doc/architecture/getting-there.md#replay-equality)):
`against` (`server/drivers/pg/replay.ts`) compares what evolve holds
with `circle.circle`, `circle.role`, `circle.member`, `circle.tenure`,
`circle.feature_group`, `circle.feature`, `circle.known`,
`circle.shown`, `circle.hidden`, `circle.enabled_feature`,
`circle.installed_feat` and `circle.view`, a view's spec as JSON whose
keys the fold orders, row for row, naming each row on
one side alone or unlike its other, in every e2e scenario folded and in
circle's slice test, which folds a fixture log by the SQL folds and
replays it by evolve. Every handler writes by it ([handlers](#handlers)),
its append what evolve leaves. The registry of
ops the root's by design, `circle.rootward`, is written by migrations,
never by an entry, so no evolve makes it.

## Invariants

Core's circles own:

- circles never nest: no circle has a parent, and one circle only is
  the assembly;
- a mandate is a root the assembly issued, or is issued under a parent
  its issuer holds and is narrower than it (`circle.narrows`);
- a mandate's grantee is one circle, one role, one circle's role or the
  members of a circle or of every circle, by one key, never a person;
- a mandate caps its power with a `limit` per write or a `budget` over a
  period, never both;
- a mandate is its policy's values, on its policy's days; its term has
  `from` before `until`; a revoked mandate stays revoked, from its day
  or an earlier one;
- no mandate stands under one revoked: revoking a mandate revokes every
  mandate issued under it, the same day;
- a tenure is of a role in its own circle, or of a `*` role in a
  working circle, and no more hold a role in a circle at once than its
  cap.

What it does not own: whether a seat counts on a day and so who may use
a power (the membership feat), and who may vote on a circle's motions: the roll, those seated in the circle
when a motion is proposed as its procedure says, and the count of
those on it whose seat counts, are the `membership-motion`
graft's.

## What it does not know

Core's circles know no members, motions, accounts or policies: a
mandate names its policy by id alone, and what reads the register is
core's graft joining the circles to it, circle-policy. Templates of roles for
common org shapes, colleges of a multi-stakeholder org and mandates
requested by another scope (rung 5) build on these entities later.

## Shell

The `circles` collection, the assembly first and the others by name, as
a gallery of cards by default, and its structure drawn as the mandates
link the circles, never as a tree: each circle with the circles that
issued what it and its roles hold, and those it issued to. A circle's
page, its header's crumb its id, opens on its purpose, as the record's
own words, then its roles summarised, each with its duty, in a panel (it
keeps no body and is laid out as `panels`, [record page
layout](../../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)); its
Roles tab lists its roles, those every working circle
has among them, each with its duty and the circle it is of, and under
them the seats membership fills them by. Its four tabs are this core's
to choose: Overview, Roles, Policies, the policies in force, which
motion fills, and Settings, its terms and the roles a motion makes,
which membership-motion fills, and the mandates granted to its roles
and to it, which motion lists beside the form that grants, changes and
revokes them; a tab no slice fills is not shown. Its
projects, motions, meetings and every other collection whose rows name
it are jumps in Related, each counting the rows of the circle the
member is in, as the collection it lands on reads them, so in the
assembly a working circle's page jumps only to what the assembly owns
of it, and in that circle to its own. Its header offers "View as this
circle", which puts the member in it and returns to the home page,
and "Stop viewing as this circle" where they are in it already, which puts
them back in the assembly, whose own page offers neither then; the org
selector lists the circles the member sits in, and the one they are in, so any
other circle is entered from its page here.

The `mandates` collection is a page of Settings, in its Organization
group, since a mandate is a permission and no feature a circle uses;
no menu item names it. It lists every mandate, by power, with its
grantee, cap, scope, issuer and whether it stands on the verdict date;
its issuer is a column of the `circle` kind, the circle's id drawn as
its name, so a view filters the mandates by the circle that issued them.
Every page that shows a mandate says it in the same words: a role, a
circle, an issuer and the circle a scope covers by name, never by id; a
cap as `cap` in `client/components/words.ts` says it, "up to 1 200,00 € a write" or
"within 1 000,00 € a month", an amount as `models/format.ts` writes
one; and what it covers as `covers` says it, the whole org, its own
circle or a circle by name. The feat's `./bindings` shares `cap`, so
motion's and membership's pages say a cap in the same words.
A mandate's page, `/mandates/<id>`, as the shell addresses an item,
shows where its authority comes from: its sentence, grantee, power,
caps, scope, days and procedure, whether it stands, is yet to be, or
is revoked or expired, and since when, and its chain, read by
`circle.chain(mandate)`, from the root the assembly issued down to the
mandate, each link with its grantee, its issuer, its cap and its
scope, and how it narrows the one above: a smaller cap, a narrower
scope, a later start or an earlier end; each link's own page names
the motion that adopted its policy, as circle-policy gives it. Under it, what was issued under it (`circle.under`),
each linking to its own page, which its revocation would revoke the
same day. The chain is the structure's, read by whoever reads the
structure ([who reads it](#who-reads-the-structure)): a member reads
every link, from the root, and a non-member opens no mandate, not even
one on a role they hold, which is not found for them. A link the reader
does not read is left out: the chain then starts at the highest link
they read, under a line saying the links above it are withheld, which
no reader meets while the mandates are read whole or not at all; and
only a link issued under no mandate, its parent none, is called the
root, the assembly's. It names roles and circles, never who holds
them. A grantee's name links to its circle, its issuer to
its own, and the motion to its page; a link of the chain and a mandate
under it opens its own page.

A circle's page has a Settings tab, a `Settings` form ([settings](../../libs/ui/index.md#settings)) of its name, its purpose and its procedure, from those in force, and below them its roles, each its name, duty and cap, and Add a role…. None saves directly: an edit, as it commits, opens the dialog proposing an `amend-circle` or `amend-role` motion of the circle that decides about it, the assembly unless another holding `amend-circle` may (`motion.decider`), its reason the guard's, why no write of the reader's changes it. A role's cap emptied proposes lifting it, the `amend-role` motion giving its cap as none. Add a role… opens a dialog composing a new role whole, its name, duty and cap, its id taken from the name as it is proposed, proposed as one `role` motion of that circle.

Each circle has a features page in Settings, `/settings/features/<id>`,
which its Settings tab links to under its terms: `Settings` forms
([settings](../../libs/ui/index.md#settings)) of the two things a circle
says of its features, apart ([features](#features)): what its sidebar
shows, and what it enables. At the root the first is the org's layout,
drawn as an arrangement: its groups in order, each an accordion of its
menu items, and the default group of those installed since it was last
arranged. Where an item sits is all there is to say of it, with no
toggle: it is dragged, by the pointer or the keyboard, along the tree,
into a group or out of one; a group is dragged as a whole, its heading
renames it, and New group makes one to drag items into. Every other
circle's page draws the root's layout as it stands, in its order and
under its groups' names, which only the root's arrangement changes
(`circle.listing_flaw`): a switch on each group, whether the circle
shows it, and on each menu item of a group it shows, whether it hides
it. Below, on every circle's page, a switch on each feature the guard
judges (`circle.judged()`) says whether the circle enables it; showing a
feature enables nothing, and enabling one shows nothing. A reader
holding `arrange-features` over the circle by a seat, as its lead, saves
each drop and each switch at once, and the field wears no icon. For
anyone else the change joins the changes to propose to the circle whose
motion arranges them (`circle.arranger`), the circle itself where it
holds the power over itself, never the assembly for that alone, as one
action each, `arrange-features` carrying the layout as arranged,
`show-group`, `hide-item` or `enable-feature`, its title saying what it
changes; the icon beside the field names that circle and its tooltip
says why their own write changes nothing ([features](#features)), and
the dialog proposing the basket shows each change with its marks. Once
the motion passes the page reads the new state. The Settings tab says which circle arranges them. Membership-motion serves it
([membership-motion](../../../grafts/membership-motion/index.md#shell-of-the-roll)).

Who sits in a circle is the membership feat's, which names people.
Proposing to grant a mandate to one of its roles or to it, or to
change or revoke one, is the motion feat's, a seat in it membership-motion's: the page's writes propose, and the
close of a passing motion carries them out. A mandate's page, while it
stands, changes or revokes it the same way, by the motion feat's
Change… and Revoke….

Its pages and blocks draw only the UI core's own components: "View as
this circle" is the UI core's `ViewAs`, posting the shell's own `/lens`
route, never a raw form of its own. No raw element, no `class=`, no
`phosphor-svelte` and no `Intl` of its own. A mandate's state's tone is
its own map, `tones` in `models/circle.ts`, never a literal in a
block's markup.

## Who builds on it

Every feat and graft reads core's circles; those that extend them:

- `circle-policy`, core's graft joining them to the register: a
  mandate, open books' values and the publication as a policy
  is adopted and ends, and a mandate's page's sentence and motion.
- the membership feat: whether a seat counts on a day, and so who may
  use a power, `may` and `over`, the authority every read
  asks; a circle's seats on its page, and a person's on theirs, with
  every power they hold and by what.
- the motion feat: mandates as the policies its circles adopt and end,
  and whom a circle's motion decides about.
- the meeting feat: a meeting's circle, and how a circle meets.
- `membership-motion`: the seats a motion gives and ends, and its roll.
- `membership-project`, `membership-timesheet`,
  `meeting-membership`: a power covers what its mandate's scope
  does, for projects, timesheets and meetings; the months waiting on a
  member's approval, in their inbox.


## Lanterne

| Circle | Purpose |
|---|---|
| Assembly, the assembly | every member, one vote: statutes, admissions, accounts and surplus |
| Coordination | weekly: pipeline, staffing and anything that crosses circles |
| Web, Brand, Marketing, Operations | the working circles |
| Clients | client relationships: briefs, proposals, renewals and care after launch |
| Hiring | recruitment, onboarding and the path to membership |
| Care | wellbeing, workload, conflict and peer support |
| Tools | the studio's own stack: hosting, accounts, licences and internal tooling |

No circle sits in another: coordination is the working circles' by the
mandates the assembly issued it, not by a place above them. Clients,
Hiring, Care and Tools look after the org itself and have no lead;
each person sits in three to five circles, the assembly among them for
a member ([the fixture](../../../fixtures/lanterne/index.md#people-and-circles)).

Each circle enables every feature it holds records of, as the founding
left them ([features](#features)); core's, motions and membership need
none:

| Circle | Features |
|---|---|
| General assembly | every feature installed: meeting, project, task, timesheet, document, file, contact, account, transaction, report, import, invoice, bill, expense, payslip, returns, employment |
| Coordination | meeting, project, timesheet, document, task, expense |
| Web | project, task, timesheet, document, file, contact, meeting, invoice, expense |
| Brand | project, task, timesheet, document, file, bill, expense, meeting, contact, invoice |
| Marketing | project, task, timesheet, document, contact, expense, meeting, file, invoice |
| Operations | timesheet, document, contact, account, transaction, report, import, invoice, bill, expense, payslip, employment, meeting, project, task |
| Clients | meeting, project, task, timesheet, document, contact, expense |
| Hiring | meeting, task, timesheet, document, employment, project, expense |
| Care | meeting, task, timesheet, document, project, expense |
| Tools | project, task, timesheet, document, file, expense, meeting |

Every circle but Hiring holds `arrange-features` over itself, `{scope:
own}`, so its own motion arranges its features; coordination holds it
over Hiring, `{scope: hiring}`; and the assembly over every circle,
from the founding. Each circle's lead arranges their own circle's at
once. These are m-2026-018's, the assembly's, of 20 June 2026.

| Role | Power | Cap |
|---|---|---|
| The members of `ag` (every member) | `edit-contact`, `edit-document`, `edit-task`, `invite-member` | — |
| Manager (Camille, in `ag`, 2024–2028) | `commit` | 20 000 € limit |
| Manager | `approve-expense` | 2 000 € limit |
| Manager | `set-budget` | 50 000 € limit |
| Manager | `approve-bill` | 5 000 € limit |
| Manager | `approve-payroll`, `manage-project`, `approve-time` | — |
| Treasurer (Julien, in `ag`) | `approve-time` | — |
| Finance (Julien, in `operations`) | `pay-supplier`, `reimburse-expense` | 3 000 € limit |
| Finance | `record-entry`, `issue-invoice`, `record-receipt`, `record-bill`, `close-period`, `prepare-payroll`, `pay-payroll` | — |
| Circle lead (`*`) | `approve-expense` | 1 000 € budget, a month |
| Circle lead | `send-quote` | 15 000 € limit |
| Circle lead | `set-budget` | 15 000 € limit |
| Circle lead | `manage-project`, `approve-time` | its own circle |
| Circle lead | `schedule-meeting`, `keep-minutes` | its own circle |
| Circle lead | `arrange-features` | its own circle, by m-2026-018 |
| Manager | `schedule-meeting`, `erase-personal-data` | — |
| Secretary (`*`: Julien in the assembly, Malik in coordination) | `keep-minutes` | its own circle |
| Print buyer (Sofia, in `brand`, since 12 October 2026) | `approve-bill` | 1 200 € limit, Brand's bills |
| The members of every circle (every seat, in its circle) | `propose`, `discuss` | — |
| The members of every circle | `read` | its own circle; and the assembly's |
| The members of `ag` | `read`, open books | — |

A cap of "its own circle" is the mandate's scope, `{scope: own}`: a
lead runs, approves the time of and keeps the minutes of their own
circle alone. The print buyer's names Brand, `{scope: brand}`, so it
covers Brand's bills alone. Every other mandate marks none and covers
the whole org, so the manager's `manage-project` and the treasurer's
`approve-time` cover every circle's, and finance pays a Web supplier
as it pays any.

The manager, the treasurer, finance, a circle's lead and a circle's
secretary are each held by one person at a time (`holders` 1). Every
member is a plain member of `ag`, by no role, Paul until 30 November
2025. Each holds their role by a tenure, Camille
hers as manager from 20 June 2024 until 20 June 2028; the lead role is
a member of coordination, so each working circle's lead sits there by
their tenure, and Camille sits there as a member.

| Circle, by motion | Power |
|---|---|
| Assembly | `admit-member`, `suspend-member`, `exclude-member`, `adopt-policy`, `end-policy`, `approve-distribution`, `adopt-document`, `seat-member`, `create-circle`, `amend-circle`, `arrange-features` |
| Coordination | `adopt-policy`, `end-policy`, `adopt-document`, `seat-member`; `approve-bill`, 3 000 € limit; `arrange-features`, its own and Hiring's |
| Operations | `adopt-policy`; `approve-bill`, 2 000 € limit; `arrange-features`, its own |
| Web, Brand, Marketing, Clients, Care, Tools | `arrange-features`, its own |

| Granted to, by the founding motion | Power |
|---|---|
| The members of every circle | `keep-devices`, `keep-agents`, `upload-file`, `file-record`, `mark-read`, `record-import` |
| The members of `ag` | `draw-account`, `spread-capital`, `mark-attendance`, `save-report` |
| The members of Web, Brand, Marketing and Operations, each | `log-time`, `claim-expense` |

| Legal mandate of `scop-sarl-fr`, adopted by no motion | Power |
|---|---|
| Every person the org knows, over their own | `keep-profile`, `erase-own-data`, `withdraw-membership`, `post-approved` |
| The members of every circle, over their own | `apply-membership` |

Each but the legal mandates is a mandate policy. All but four are the
assembly's, adopted with the statutes by the founding motion,
m-2021-001, on 1 March 2021, and in force since, and each mandate among
them is a root, the assembly its issuer. The four are the bills':
coordination's `approve-bill`, Operations' `approve-bill` and
`adopt-policy`, and the print buyer's `approve-bill`, which three later
motions adopted, the assembly's, coordination's and Operations', and of
which only coordination's is a root. They are the one chain three
mandates deep, each narrower than the one above:

| Mandate | Issued by | Under |
|---|---|---|
| Coordination's `approve-bill`, up to 3 000 € a write | the assembly, m-2026-008, 20 June 2026 | none, a root |
| Operations' `approve-bill`, up to 2 000 € a write, and its `adopt-policy` | coordination, m-2026-009, 28 September 2026 | coordination's `approve-bill`, and its `adopt-policy` |
| The print buyer's `approve-bill`, up to 1 200 € a write, Brand's bills | Operations, m-2026-010, 12 October 2026 | Operations' `approve-bill` |

A circle decides about no role of its own, so Brand's print buyer is
granted by Operations, which keeps the suppliers, and not by Brand.
Two motions stay open on the verdict date, each past its deadline of
24 October with consents and no objection, for whoever closes them:

- m-2026-013, coordination's, grants the finance role `approve-bill` up
  to 1 500 € a write, under coordination's own; its close makes a second
  mandate under the same root.
- m-2026-014, the assembly's, ends coordination's `approve-bill`; its
  close revokes Operations' and the print buyer's under it the same day
  (`circle.revoke`), and finance's if m-2026-013 closed first, so the
  manager, whose own is a root, approves every bill alone again.

On the verdict date Sofia, the print buyer, is refused each way a
mandate refuses a write: recording a bill, `record-bill`, a power she
holds by no mandate; approving Imprimerie du Parc's paper, Brand's
1 440 €, over her 1 200 €; and approving Atelier Lumen's rent, 1 080 €
and the assembly's, a record of a circle her mandate's scope does not
cover.
Lanterne's default bundle is what the founding motion grants the
members of every circle and the lead and secretary roles, and
m-2026-018 the lead, so a
circle the assembly creates has its members read its records, its lead
run its projects, approve its time, schedule its meetings and arrange
its features, and its secretary keep its minutes, from the day it is
created. Lanterne keeps open books: the founding
motion grants the members of `ag` `read` on every circle's records, so a
member of Brand reads Web's expenses, while Inès, employed and seated
in Web, Care and Tools, reads theirs and the assembly's, and not
Marketing's. Its
disclosure rule is the founding motion's last, with the defaults above,
so a member reads a month's payroll or a project's time only where at
least five people are in it and no one or two make most of it, unless
a power of theirs reads every row of it.
Of the working circles, Operations alone holds a collective mandate
beyond arranging its own features, and only to grant the roles of the
others what it holds: a motion of Web decides by its text alone, or
arranges Web's features, and one carrying any other action is refused
at its proposal until a circle holding one grants Web a collective
mandate for it.

## Analytics

Core's circles publish no [analytical contract](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts): a shared view is read whole by every reader of a report, and the structure is its members' alone ([who reads it](#who-reads-the-structure)), so a view that showed the circles, roles, mandates, seats or open books' values to the analytics shell would show them to a person who is no member. A report reads open books' values in force through the port's reader, `circle.disclosed` ([the port](../analytics/index.md#the-reader)), not through a view.
