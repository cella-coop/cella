+++
title = "Commands"
updated = 2027-01-01
+++

# Commands

Every change to the records is a command: one change, voting and closing
included, that an actor signs as an attempt, or that a passed motion
carries, and that passes the guards before it takes effect. Whoever signs
is an actor, by their address (`cella.actor()`): a person, the one kind
built. An agent, an AI, is a person of kind `agent` with an operator
who answers for it, holding no more than its operator gives it
([agents](agents.md)); a service, automation, is held as an agent is.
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
verdict. The labels and the path each takes are in [trust](../trust.md).

A command's payload names the state it sets, never a delta from the
one before: a reaction says whether it is on or off, a move names the
place an item goes to, a status names the status, a save carries the
whole text. Sending it twice is the same as once, so a retry is safe,
and the kit's write path sends a first post that got no answer once
more ([immediate intent](code.md#immediate-intent)). That first post commits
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
([signatures](../signatures.md)).

A command's payload names the owning circle of the record it concerns,
`circle`, as its handler reads it from the record or writes it there,
inside the write's transaction, never as the client's request gives it,
a request naming another refused as not what its member signed
([signatures](../signatures.md)): a project's writes name the project's,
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
power by a mandate whose scope covers that circle, a seat's or the law's
(`circle_person.may`, its scope below). No slice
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
([circle](../../../apps/org/core/feats/circle/index.md#the-members-of-a-circle)).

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
that ([motion](../../../apps/org/feats/motion/index.md#circles)).

**A mandate's scope is a condition on its permission**: the resources it
covers, never a place in a tree. A mandate policy may mark it, a circle
(`{scope: web}`, Web's projects, meetings and time) or the circle its
holder holds the role in (`{scope: own}`), or its holder's own
(`{scope: holder}`), a record whose person is the one using it, and
one that marks none covers the whole org; it is copied into
`circle.mandate.scope` with the rest. One guard reads it on every command, core's
`circle_person.empowered`, by `circle_person.may(actor, power, cents, about,
day)` against the record's owning circle, `about`, which the write's
payload names, and core's `circle.covers`: Web's lead, whose mandates
are on their own circle, runs Web's projects and approves Web's time
and is refused Brand's, and the manager's, on the whole org, cover
every circle's records. Ownership grants nothing by itself, and a seat
in a circle nothing over its records without a mandate
([who may act](../../../apps/org/core/grafts/circle-person/index.md#who-may-act)).
Reading reads the same scope: a mandate for `read`, the read group's
power, which no command needs, lets its holder read every record its
scope covers, and one for a power a feat names as reading its rows
those of that feat's, so Web's lead reads Web's time and not Brand's
([SQL](sql.md)). Lanterne grants the members of every circle `read` on
their own circle and on the assembly, so a seat in Marketing reads
Marketing's records and the assembly's, the whole org's, and not
Web's, unless it is a member's: Lanterne keeps open books, `read`
granted to the members of the assembly over every circle.

**Each mandate is issued under a parent mandate and is narrower than
it.** Its issuer is the circle whose motion adopted its policy, and its
parent a mandate that circle holds as a whole for the same power, so
the mandates form a provenance tree by `parent`: what is under a circle
or a role is what it issued, never where it sits. A mandate is narrower
than its parent, the same power, a cap no wider, a scope no wider (any
under one on the whole org, under one on a circle that circle alone),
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
([circle](../../../apps/org/core/feats/circle/index.md#authority)), and
`motion.passes_down` one stating a procedure looser than the one
its parent's chain asks ([requirements](policies.md)).

**A mandate's grantee is one circle, one role or the members of a
circle**, by one key: every circle and every role is a grantee, and so
are each circle's members (`members:web`) and every circle's
(`members:*`), `circle.grantee`, the supertype in circle's core that a
mandate's `grantee` references, so circles, roles and members share one
namespace of ids. A person never holds a mandate directly: they hold a
role by a tenure, and are a member of a circle, and the role or the
circle's members hold the mandate, so
`circle_policy.mandate_flaw` refuses a mandate policy that names a person
([circle](../../../apps/org/core/feats/circle/index.md#entities)). A procedure's
parties, the roles that vote and veto and the circle it consults, are
grantees by the same key, `motion.party`
([motion](../../../apps/org/feats/motion/index.md#schema)).

**What the law prescribes is a legal mandate**: a power the law of the
org's legal form gives, as the GDPR a person's keeping and erasing of
their own data or the Code de commerce a member's withdrawal, which the
form's pack enacts as a row of `policy.legal` (`policy.enact`, from its
migration), its grantee `person`, the members of the root circle or the
members of every circle, its power, its scope, the holder's own, the
days the law is in force and the law it states. Its issuer is the law,
no circle: no motion adopts, replaces or ends it, nothing is issued
under it, and every org of the form holds it from its founding while
the law stands, a change in the law a row superseding the old from its
`from`. The circles know no policy, so they read the law through one
function core's circle-policy registers (`circle.legal`), and core's
circle-person says who holds one on a day, `circle_person.lawful`:
`person`'s every person core's person knows (`person.known`), the
members' each person a circle counts as its member, never an agent.
`circle_person.may` takes a legal mandate as it takes a seat's, judged
by its scope alone, so a person with no seat holds what the law gives
them over their own all the same ([circle](../../../apps/org/core/feats/circle/index.md#legal-mandates)).
The SCOP SARL's pack enacts `withdraw-membership`, `erase-own-data`,
`keep-profile` and `post-approved` to `person` and `apply-membership` to
the members of every circle; each pack enacts only what it cites a law
for ([legal forms](../forms.md)).

Every other power over what is one's own is a mandate the org grants,
to the grantee it chooses: the pack offers it as an open default, a
mandate default whose wording names no grantee ("Those the org grants
it to hold {power: keep-devices}, …"), and the founding motion, or a
later one, names whom it is granted to (`policy.open`,
[policy](../../../apps/org/core/feats/policy/index.md#sql)). A person
keeps their devices (`keep-devices`) and the mandates of the agents they
answer for (`keep-agents`), uploads a file (`upload-file`), files a
record of their own (`file-record`), marks a text read (`mark-read`)
and records an import (`record-import`); a member draws on their account
(`draw-account`), spreads what they owe (`spread-capital`), marks their
attendance (`mark-attendance`) and saves a report (`save-report`); an
employee logs, corrects and submits their own time (`log-time`) and
claims their expenses (`claim-expense`). Each is scoped to its holder
(`{scope: holder}`), but `upload-file`, which writes a file of the org's
and no one's record. An op of such a power whose payload names its
person registers it (`circle.lets_own`), and core's guard judges whose
the record is; one whose payload names only its record's id, or whose
record the write itself makes, registers no person yet but registers
its record as its actor's own (`circle.lets_actor_own`), and core's
guard takes its record as the actor's (`circle_person.whose`), its
feat's guard that the record is the actor's standing until its payload
names its person. `cella check feats` refuses an op a holder-scoped
mandate covers that registers no person, but those `tools/whose.mjs`
lists, each with why and each registered as its actor's own, a list
that only shrinks. A holder-scoped mandate reaches no record of any
other op registering no person, and a motion adopting one over a power
such an op needs is refused (`circle_policy.mandate_flaw`).
Lanterne grants the first six to the members of every circle, the next
four to the members of `ag`, and `log-time` and `claim-expense` to the
members of Web, Brand, Marketing and Operations, each
([circle](../../../apps/org/core/feats/circle/index.md#legal-mandates)).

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
([circle](../../../apps/org/core/feats/circle/index.md#seats)).

**Any person may hold a seat.** A seat is a person's place in a circle,
member of the org or not, and only the assembly's seats ask an active membership:
`circle_person.counts(person, circle, day)`, core's, says whether a
seat counts on a day: the person is one the org knows, and no kind of
person bars the seat by what it registers (`circle_person.standing`),
membership the assembly's but where it says the person is active, and
any other circle's where it has suspended them or let them go. A scope
without membership bars no seat of a person it knows. A worker who is
no member sits in their working circle, by a
motion of a circle holding `seat-member` as any seat is given, and holds that
circle's mandates there, those granted to its members among them. A seat is how
someone takes part in a circle; a worker logs their time by the
mandate their working circle's members hold, a member there by their
hire
([who may act](../../../apps/org/core/grafts/circle-person/index.md#who-may-act)).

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
([the roll](../../../apps/org/feats/motion/index.md#the-roll)).

No command is allowed by omission: every command declares the power it
needs. One that cannot is the log's first entry, the founding
(`membership-motion:scope:found`), which founds the org once,
before any mandate is adopted: it declares the check `first` instead,
backed by `membership-motion`'s guard registered on it in
`cella.guard`: the log is empty, the form it names is one cella offers
and the one its policies take, and the state it writes is a root that
can decide, one assembly deciding by a procedure a policy in force
there makes, with its signer seated there with a vote
([the first entry](../trust.md#one-server)). A socket's command, as
blob's `blob:attachment:attach`, declares the check `host`: the power
it needs is the one the record's own feat names as it plugs the socket,
which circle-person's guard on every socket's command judges over the
record's circle ([attachments](plugins.md#attachments)). A stance is no check: it
needs the power its procedure gives the seats on the roll, and `cella
check feats` refuses `check: 'roll'`. An invitation's acceptance
(`membership:member:accept`) declares the check `link`: its authority
is the link its invitation made, under `invite-member`, and the
membership feat's guard judges it whole (`membership.accepts`); `cella
check feats` refuses `link` on any other op. What is the actor's own is no
check: it needs the power a holder-scoped mandate grants, and `cella
check feats` refuses `check: 'self'`. Nor is a seat: what a seat allows is its roles' mandates and
those granted to its circle's members, and `cella check feats` refuses `check:
'seat'`; nor is a passed motion, which allows what its circle's
collective mandates grant, and `cella check feats` refuses `check:
'decided'`. A power is backed by SQL: an individual mandate's or a
legal mandate's by a row in `cella.power`; a collective mandate's by a row in
`motion.cites`, to which `motion.register_cite` attaches
the motion feat's guards, that the motion passed on its roll
and that its circle holds the power; and the voting
power by a row in `motion.stance_power`.

`cella check feats` refuses, each with a negative test in
`tools/_tests/powers.test.mjs`: a command that names neither a power
nor a check, `first` with no guard on it, `host` on a command no
core feat offers a socket for, or `link` on any op but the membership
feat's acceptance; a power no SQL registers;
a label and its SQL that name a different power or amount; and a power
that no mandate or collective mandate grants among the policies a
fixture's coop adopts by its closed motions, Lanterne's, nor any legal
mandate a pack enacts, but `vote`, which a procedure gives. So every command someone can take is one an
org can grant, and a fixture shows who holds it. That a guard does
what its check or its power says is its owner's and its tests'. An
command not yet built is not declared: recovering a key from guardian
shares comes with the power it needs and the mandate that grants it
([person](../../../apps/org/core/feats/person/index.md#powers)).

Every critical invariant is enforced twice: the handler checks the
permission and the feat's row-level policies and triggers back it up. An
ordered command is checked a third time by the notary, in a way anyone can
replay from the log. A command's state lands only inside a transaction
that `cella.begin` opened and `cella.submit` settled: the notary's
trigger on every table a feat or a graft makes refuses a row written
outside one, and a begun transaction commits only with its verdict, so
authorisation and logging hold for every state change but a
superuser's ([trust](../trust.md#one-server)). `write` in `@cella/org-db`
begins, writes and submits, and a handler writes through it alone:
`cella check feats` refuses a call of `cella.begin`, `cella.rehearse`, `cella.submit` or
`cella.follow` in the TypeScript of any package but `@cella/org-db`,
and a write of `cella.*` in any but the notary's, the shell's among
them ([writes stay home](graft-placement.md#writes-stay-home)).

## Every power from a mandate

*accepted*: the operator approved it on 26 Dec ("approved"), as its version 12.
The text above this section says what is built, the rights retired by
its sixth increment; this section is the design, whose increments
built it, in the operator's words of 21 Dec:
"should there be any rights? In my opinion everything should be mandate
based. When the law prescribes something, the jurisdiction pack enforces
a special legal mandate", and "defaults will be handled via our upcoming
template systems". It reverses the ruling that rights come from the
legal form and start protected by the extraordinary assembly's procedure
([protected policies](policies.md)). The operator chose its first two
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
no table `circle.right` and no right's path in the guard:
`circle_person.entitled` and `circle_person.rights` retire, and core's
guard on every op with a power, `circle_person.empowered`, asks one
question, whether a mandate the actor holds on the day grants the power
over the record the write concerns (`circle_person.may`), a seat's
(`holds`) or the law's (`lawful`), each judged by its scope. What a right
gives today, a mandate gives: its power, its limit and its days, as
`circle.mandate` already holds them, granted to the members of a circle
or to `person`, with a scope that reaches only what is the holder's
own. An agent still uses only the mandate its operator grants it
([agents](agents.md)).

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
  pack's legal rows name it, which `circle_person.lawful` reads beside
  `holds`.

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
   ([meeting-membership](../../../apps/org/grafts/meeting-membership/index.md#circles)).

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
(`009-standing.sql`), the right `employee` having retired with the
rights; its hire makes the worker a member of the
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
form, grantee, power, scope, limit, `from`, `until` and source. So it
is built, by `policy.enact`; and since circle-person may not read the
register, the circles read the law through one function circle-policy
registers (`circle.register_law`, `circle.legal`), and
`circle_person.lawful`, beside `holds` rather than inside it, reads
those of the org's form in force on the day, those granted to a
circle's members through the circle memberships that count, `person`'s
by `person.known`. The law changing is cella changing:
a release appends a row naming the row it supersedes and the day it does
(`supersedes`, `from`), never editing the old one, so a row's end is the
`from` of the first row superseding it, or the `until` the law fixed
when it was written, and a law repealed with no successor is a row
superseding it that grants nothing. Every org of the form holds the new
row that day, with no write and no vote, and a past day's law reads
again as it stood. `cella check feats` fingerprints each row, field by
field, in `apps/org/legal.json`, as `apps/org/events.json` fingerprints
an event's versions, and refuses one that changes or goes, a
supersession being a new row and never a change; `cella public` records
a new row (`tools/legal.mjs`). It holds the rows now, before launch, as
the events' versions are held.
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
registers no person it reaches none, but an op its slice registers as
its actor's own (`circle.lets_actor_own`, each one `tools/whose.mjs`
lists), whose feat's guard holds the record to the actor, and adopting
a holder-scoped mandate over a power an op needs that registers neither
is refused (`circle_policy.mandate_flaw`); nor any read, which asks of no
person, so `covered` finds none and no holder-scoped mandate opens a
row. It is no wider than a parent on the whole org or another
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
pass what it reads to `may`, `why_not` and the rest as `whose`. Each
slice registers its own ops whose payload names their person: the
member's withdrawal, application and erasure, a person's profile,
disclosure, forgetting and device enrolment, the capital's freeze and
withdrawal, a draw and a spread, a text marked read, an attendance
marked, a candidacy opened, and time logged and submitted. Until the
rights retired, a right covered a write of a registered op only where
its person was the actor, so each of those ops' hand guards of "their
own" retired, but those of an act that is the person's own whatever
mandate grants its power: disclosure, which is the person's consent no
mandate gives, and enrolling a device, withdrawing a membership with
the freeze and withdrawal of capital that follow it, and erasing one's
own data, since whose key or membership it is is identity, not a
power. Their guards keep that the actor is that person
(`person.enrols`, `membership.withdraws`, `membership.erases`,
`account.owns`), so a mandate for `keep-devices`,
`withdraw-membership` or `erase-own-data` over a circle or the whole
org never enrolls, withdraws or erases for another. A profile and a
forgetting are another's only by a mandate that covers them. An op
whose payload names only its record's id, an expense's edit and
submission, a receipt attached or an expense rebilled, a time entry
corrected, a report saved and a device revoked, registers no person,
since the registration reads the payload alone, registers its record
as its actor's own instead (`circle.lets_actor_own`), and keeps its hand guard until
its payload names its person; so do the writes whose record is made by
the write itself as its actor's, an expense captured, a file uploaded
and an import recorded. The books grafts' entries name each account by
its code alone, so whose account an approved entry posts to is read from
the account and registered by none yet: a draw and an associate's
withdrawal are registered by their member instead.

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
each example org's founding motion grants it to, keeping who holds
it today of those a circle counts. Every circle's members include each member, a member of the
root circle, and Telar's one circle is its root:

| Right today | Power | Becomes | Grantee | The law, or the template proposing it | Founding | Scope |
|---|---|---|---|---|---|---|
| person | `withdraw-membership` | legal mandate: worded on every person, since a suspended member withdraws too and the withdrawal ends their org membership on its own verdict date, and held to a member, active or suspended, withdrawing themselves by the membership feat's guard | person | both packs: Code de commerce art. L231-6; Ley 27/1999 art. 17 | Lanterne, Arbor, Kiln and Telar: the law's, adopted by no motion; Ruche: its root circle's members, its pack enacting none | holder |
| none: a mandate today, on the roles that approve | `post-approved` | legal mandate, new: the entry an associate's withdrawal posts, since the withdrawal the law gives is done only once their capital moves to what is owed them; so an associate who has left posts it until it is settled, and no motion ends it, while a member's draw is refused once an org ends `draw-account` | person | both packs, with `withdraw-membership`: Code de commerce art. L231-6; Ley 27/1999 art. 17 | Lanterne, Arbor, Kiln and Telar: the law's, adopted by no motion; Ruche: every circle's members, its pack enacting none | holder: their own account |
| person | `erase-own-data` | legal mandate | person | both packs: GDPR art. 17 | Lanterne, Kiln and Telar: the law's, adopted by no motion; Arbor and Ruche: their root circle's members, their packs enacting none | holder |
| person | `keep-profile` | legal mandate | person | both packs: GDPR art. 16 | Lanterne, Kiln and Telar: the law's, adopted by no motion; Arbor and Ruche: their root circle's members, their packs enacting none | holder |
| employee | `apply-membership` | legal mandate in `scop-sarl-fr`; in `cta-es` a mandate an org grants, a worker coop template's proposal, until a lawyer finds its article | in `scop-sarl-fr` every circle's members, by the circle membership the hire gives while the employment runs; in `cta-es` the org's choice | loi n° 78-763; the template | Lanterne: the law's; Arbor, Kiln and Ruche: every circle's members, by the circle membership each hire gives while the employment runs; Telar: no one, employing no one, until a motion grants it | holder |
| person | `keep-devices` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Arbor, Kiln, Ruche and Telar: their root circle's | none: revoking a device names only its key and registers no person |
| person | `keep-agents` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Arbor, Kiln, Ruche and Telar: their root circle's | none: held to the agents they answer for by circle-person's guards |
| person | `upload-file` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Arbor, Kiln, Ruche and Telar: their root circle's | none: an upload writes a new file of the org's, no one's record, as today |
| person | `file-record` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Arbor, Kiln, Ruche and Telar: their root circle's | holder |
| person | `mark-read` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Arbor, Kiln, Ruche and Telar: their root circle's | holder: their own reading |
| person | `record-import` | mandate an org grants | the org's choice | the base template | Lanterne: every circle's members; Arbor, Kiln, Ruche and Telar: their root circle's | none: recording an import makes a record of its actor's and registers no person |
| member | `mark-attendance` | mandate an org grants | the org's choice | the base template | every example org: its root circle's members | holder |
| member | `save-report` | mandate an org grants | the org's choice | the base template | every example org: its root circle's members | none: a save names only its report and registers no person |
| member | `draw-account` | mandate an org grants | the org's choice | a worker coop template | every example org: its root circle's members | holder |
| member | `spread-capital` | mandate an org grants | the org's choice | a worker coop template | every example org: its root circle's members | holder |
| employee | `log-time` | mandate an org grants | the org's choice | a template with employment | Lanterne: the members of Web, Brand, Marketing and Operations, by the circle membership each hire gives while the employment runs; Arbor, Kiln and Ruche: every circle's members, by the same; Telar: no one, employing no one, until a motion grants it | none: a correction names only its entry and registers no person |
| employee | `claim-expense` | mandate an org grants | the org's choice | a template with employment | Lanterne: the members of Web, Brand, Marketing and Operations, by the circle membership each hire gives while the employment runs; Arbor, Kiln and Ruche: every circle's members, by the same; Telar: no one, employing no one, until a motion grants it | none: a capture makes its record, and an edit names only its id |

So it is built, with what the table leaves out. Each pack enacts only
what it cites a law for: `cta-es` and `society-gb` enact
`withdraw-membership`, `erase-own-data`, `keep-profile` and
`post-approved`; `worker-coop-ca` enacts `withdraw-membership` and
`post-approved`, offering `erase-own-data` and `keep-profile` as open
defaults, which cite no section; `worker-coop-qc` enacts none, citing no
section; and `apply-membership` is a legal mandate in `scop-sarl-fr`
alone. Each row the table marks none, but `upload-file`, is offered
and granted scoped to its holder all the same, since a grant with no
scope would give its power over every record of the org, those of its
ops that register their person among them: an op of it registering no
person, registered as its actor's own (`circle.lets_actor_own`), is
taken as the actor's by core's guard
(`circle_person.whose`), its feat's guard keeping "their own" until its
payload names its person, and `tools/whose.mjs` lists each such op with
why, a list that only shrinks. The founding template generator grants
each open default to the members of the root circle, and the seed's
founding of a fresh scope (`tools/seed/founding.mjs`) to the grantee
the founding motion of the example org of its form names, the members
of every circle where that org names circles the scope lacks.

**An invitation's acceptance needs no mandate: its link is its
authority.** The right `person` granted `accept-invitation` until the
rights retired, and it became no mandate, which is why the table holds no row for it: an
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
counting; `circle_person.holds` gains `person`'s source and the
`members` grantee, and `circle_person.lawful`, beside it, the
`policy.legal` rows, those granted to a circle's members coming through
the circle memberships that count; `may` and `uncapped` ask both. `circle_policy.right_flaw`
retires, and `mandate_flaw` takes `{scope: holder}` and the `members`
grantee, and refuses the law as issuer and `person` as an org's
grantee. The motion feat's refusal to end a right (`motion/010-circle.sql`)
retires with the kind. The hand guards that a record is the actor's own,
as timesheet's "the actor may not log time for another member", retire
into each op's registered person, their words kept as the holder
scope's refusal; those of an act that is the person's own whatever
mandate grants it, a disclosure, a device's enrolment, a withdrawal
with the freeze and withdrawal of capital that follow it, and an
erasure of one's own data, stay, since whose consent, key or
membership it is is identity, not a power.

**What changes in the tests and checks.** The TypeScript preview's
`holds` reads the `members` grantee, `person` and the holder scope from
the same rows, and every ruled slice's conformance test generates actors
who are and are not the record's person, members active and not;
the membership feat's `rights.test.ts` becomes the test of what the root circle's
members hold, holding a suspended and a departed member to nothing by
it. `cella check feats`'s powers check refuses a power no mandate or
collective mandate grants among Lanterne's policies, nor a legal
mandate among the packs', with no right beside them, and `check: 'self'` stays refused, saying it needs a
holder-scoped mandate. `feat-check` refuses an op a holder-scoped
mandate covers in a fixture or a pack with no registered person, but
those `tools/whose.mjs` lists, the powers check
refuses `link` on any op but the membership feat's acceptance, and
`tools/legal.mjs` holds the legal rows append-only by their fingerprints
in `apps/org/legal.json`. `cella test e2e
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
   whose account an approved entry posts to. Built for every op whose
   payload names its person, a right reaching only the actor's own on
   each; the ops naming only a record's id, and the books grafts'
   entries, register none and keep their hand guards, as [whose a record
   is](#every-power-from-a-mandate) says.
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
   `AGENTS.md`. Built: every power comes from a mandate, a seat's or a
   legal mandate `circle_person.lawful` reads through the circles' law
   registry, the packs offering the rest as open defaults the fixtures'
   foundings grant, and the powers check counting the packs' legal
   mandates beside the fixtures' and taking `link` on the acceptance
   alone.
7. The checks: the powers check without rights, the registered person
   for every holder-scoped op, the legal rows' fingerprint; the e2e
   scenarios for withdrawal, erasure and a member's draw re-run under the
   new mandates, among them an associate who has left posting their own
   withdrawal with every mandate its org grants ended, a suspended member
   holding nothing granted to the root circle's members, and a law
   superseded by an appended row, a replay reading the old row before
   the new one's day. The move of the non-legal defaults out of the
   packs into the base template is the template work's, once it lands.
   Built: the powers check counts no right, reading the packs' rows as
   `tools/legal.mjs` does; `feat-check` refuses an op a holder-scoped
   mandate covers that registers no person, but those `tools/whose.mjs`
   lists; `apps/org/legal.json` fingerprints every legal row; core's
   guard judges an end bound under the op's own power as the record's
   own, so marking one's own reading and attaching a receipt to one's
   own expense pass under a holder-scoped mandate, and the preview a page
   asks with no payload takes the record as the reader's own; the seed's
   founding grants each open default to the members of the root circle,
   as the template generator does; and `cella test e2e capital`,
   `privacy`, `finance` and `lawful` hold the withdrawal, the erasure,
   the draw and the law's supersession under the new mandates.
8. The root circle's rename, its own stream: `circle.assembly()`, the
   column and the literals become the root circle's in code, docs and
   settings pages, the org's own name for it staying its display name.

## Folds

A fold is the replay's evolve as the notary runs it today, in SQL
([one evolve, four places](record-changes.md#one-evolve-four-places)); expense's live
write runs its evolve in TypeScript, which replay equality holds equal
to its folds. Every command says
how its entry applies to the state before it: its
**fold**, in its slice's pg driver, a function of the
entry alone, `<schema>.<name>(entry jsonb) RETURNS void`, so the log
folded entry by entry into an empty database rebuilds the scope's
non-personal state ([trust](../trust.md#one-server)). The entry is `{n,
op, actor, date, cause, payload}`, its payload as the log keeps it, each
personal value as its commitment, which the fold writes where the
handler wrote the value by `cella.commits`: it keeps the commitment in
`cella.commitment` and writes the column as erasure leaves it,
`redacted` where it is text or JSON and null elsewhere, since a folded
scope opens no commitment; a number a trigger takes no null in, as a
time entry's minutes, as one, the least it holds. A personal body's
snapshot is such a value, folded by `cella.body_folded`, which keeps its
commitment and leaves the body null
([personal bodies](../../../apps/org/core/libs/body/index.md#personal-bodies)). A fold writes only its
own slice's schema, as its handler does, and another slice's only by the
fold that slice publishes of the write its handler called, as
`transaction.fold_record` posts the entry `record` posted; it reads
nothing but the entry and what its slice's SQL may read. It takes every
id, day and figure from the entry, never from a sequence, which a write
rolled back leaves a gap in, nor from the clock: `cella.verdict_date()`
reads the entry's date while it folds. An imported entry's date, in the
entry a fold reads and for `cella.verdict_date()`, is its effective
date, its record's original date, never the day it was imported
([imports](../../../apps/org/core/notary/index.md#imports)).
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
call's items ([plural calls](record-changes.md#plural-calls)), and folds them one by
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
([updates](../forms.md#defaults)). Its entry states the Refs of the
records it carries in too, read from those rows (`cella.carried_refs`),
which the reference index restates as it is appended, in a fold as in
the source ([references](feats.md#references)). Until launch a log is rebuilt, never
upgraded: migrations are rewritten in place and every database is
rebuilt by `cella db reset` (the operator's ruling of 23 Nov, nothing
is live), so a founding carried in a shape before its tables', a column
missing, as a row's currency, or an amount not in minor units, is
refused, naming its entry and saying to rebuild, never filled with null.
The carried state is an import whose author and date are unknown: the
founding's entry is about every row it carries, so each record has an
origin entry ([imports](../../../apps/org/core/notary/index.md#imports)).

A fold is versioned as a guard is: a changed fold is a new version,
registered beside the old, which stays. `cella.fold (op, owner, version,
fn, since)` keeps each, `since` the first entry after it was registered,
and an entry folds by each owner's version in force at its number, the
newest whose `since` it has reached. So an entry written before a fold
changed folds as it was written, and two engines at different versions
fold one log to the same state; an engine lacking a version an entry is
under refuses to fold it.

`cella fold` folds a database's log into a fresh one migrated as the
scope's ([the CLI](../../../apps/org/core/shells/cli/index.md)), one write per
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
org's text, not personal, so an edit's entry carries its update's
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
