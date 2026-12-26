+++
title = "circle-person"
updated = 2027-01-02
+++

Core's graft joining the circles to the people, two of org's core feats
that know nothing of each other
([core grafts](../../../../../_corpus/doc/architecture/feats.md#core-grafts)).
Every person and every device names its owning circle, `circle`, as
every record does, and is read by it ([owning
circle](../../../../../_corpus/doc/architecture/sql.md)); the people
([person](../../feats/person/index.md)), knowing no circle, name it as text,
and this graft binds it to the circles ([circle](../../feats/circle/index.md))
and puts the people's tables under the circles' row-level policies. And
it holds who may act ([who may act](#who-may-act)), since that reads
the seats and the people both.

## Schema

`circle_person` (`server/drivers/pg/`), its own schema, named for it as every graft's
is:

- `001-circle-person.sql`: `person.person.circle` and
  `person.device.circle` each a foreign key into `circle.circle`, and the
  assembly's by default (`circle.assembly()`), so a person entered or a
  device enrolled with no circle named is the assembly's; and the
  people's tables under row-level security, enabled and forced, with the
  policies the circles put a slice's table under as it is made
  (`circle.scoped`, [reading](../../feats/circle/index.md#reading)): a person
  and a device under `circle`, read by their owning circle. The circles' event trigger passes the people's schema by, as it
  does the register's (`circle.cored`), and `cella migrate` fails a run
  that leaves one of its tables outside them (`circle.unsecured`).
- `002-authority.sql`: who may act, below, and the agents' operators,
  above, `circle_person.operator`, under `circle` as the circles' event
  trigger puts a table naming its owning circle; the agents' mandates,
  `circle_person.agent_mandate`, under `circle` too, and core's agent
  check that reads them ([the agent's mandate](#the-agents-mandate));
  the support mandates, `circle_person.support_mandate`, under `circle`
  too, which `holds` reads ([support mandates](#support-mandates));
  `circle_person.standing`, `circle_person.owning`,
  `circle_person.binding` and `circle_person.unbound`, registries, each
  under `registry` as the circles' event trigger puts it.
- `004-mandate.sql`: the agent's mandate's three commands, their power,
  guards, folds and versions, and its published query,
  `circle_person.agent_mandates` ([the agent's
  mandate](#the-agents-mandate)).
- `005-support.sql`: the support mandate's two commands, their guards,
  folds and versions, and its published query,
  `circle_person.support_mandates` ([support
  mandates](#support-mandates)).
- `006-agent.sql`: bringing an agent in, its command's power, guard,
  fold and version ([bringing an agent in](#bringing-an-agent-in)).

It binds the column and secures the tables, and alters nothing else of
the feats it joins: `cella check feats` lets a core graft joining the
circles alter a table of a core feat it joins only to put it under
row-level policies or to bind its `circle` to its owning circle
(`tools/_tests/core.test.mjs`).

## Agents

An agent is a person of kind `agent` ([person](../../feats/person/index.md#agents)),
and every agent has an operator, who answers for it and bounds it
([agents](../../../../../_corpus/doc/architecture/agents.md#every-agent-has-an-operator)):
a person, a role or a circle, which are the people's and the circles',
so it is kept here.

- `circle_person.operator`, one row per agent: the agent, its owning
  circle, its operator, exactly one of `person`, a person of kind
  `person`, and `grantee`, a role or a circle, each a foreign key, the
  keys a slice may hold, and `added`, the day the write that brought it
  in was made, null for an agent a test stages around the notary. Its
  trigger (`circle_person.operates`) refuses a row whose agent is no
  agent, or whose person is an agent, saying so, SQLSTATE `09000`. Only
  the write that brings an agent in writes it ([bringing an agent
  in](#bringing-an-agent-in)). Beside
  core's row-level policy, its `own` policy lets an agent read its own
  row, so the shell its session writes through names its operator.
- `circle_person.operator_of(agent)`: the agent's operator as a write
  names it, `person:<address>`, `role:<id>` or `circle:<id>`, or null for
  a person, or an agent with none.
- `circle_person.unoperated(actor, power, cents, about, day)`: why an
  agent's operator does not give it the power over a record of the
  circle `about` on the day, or null where it does, or where the actor
  is no agent. A legal mandate is never an agent's, being a person's
  alone (`lawful`); a power held by a mandate passes only where the
  operator gives it: a person operating it holds it too (`refused`); a
  role operating it is granted it by a mandate in force covering the
  record's circle, within its limit; a circle operating it issued the
  mandate the agent holds it by. A power held by a mandate over a record
  of a circle its agent's mandate's scope does not cover is refused
  before them, by `unscoped` ([the agent's
  mandate](#the-agents-mandate)). An agent with no operator uses no power
  at all. Its reasons name the role or circle that operates the
  agent and what would fix it, never a person: a person operating one is
  "its operator, a person".
- `circle_person.answers(actor, agent, day)`: whether the actor answers
  for the agent's operator on the day: the person operating it; a holder
  of the operating role, by a seat in it that counts; a seat of the
  operating circle that counts. An agent never answers for another.
  `circle_person.answers_for(actor, operated, day)` asks the same of an
  operator as a write names it, `person:<address>`, `role:<id>` or
  `circle:<id>`, before any agent has it; `answers` asks it of the
  agent's own.
- `circle_person.acting(actor, power, cents, about, day)`: `refused`,
  then `unoperated`: what `empowered` and `judged` answer, so an agent
  previews what the notary will say.
- `circle_person.unnamed(actor, payload)`: why an agent's payload names
  no `operator`, or another than `operator_of` says, or null where it
  names its own or the actor is no agent; it names no person.
- `circle_person.human`, core's agent check on every command
  ([below](#human-only-commands)), refuses an agent's write `unnamed`
  refuses, whatever its command, a power or none, as a vote and an
  action a motion cites have none, so every entry an agent makes names
  its operator as it stood on the verdict; `write` names it
  (`Deps.operator`, [db](../../libs/db/index.md)), which the web shell hands
  it from this graft's api, `operating`, for an agent's session, so an
  agent writes through `/api` as a person does. It refuses, too, every
  command of an agent `unmandated` refuses, its renewal among them
  ([the agent's mandate](#the-agents-mandate)). `circle_person.empowered`,
  below, then judges a power with its operator's, by `acting`; a vote's
  and a cited action's are the motion feat's to bound by the operator,
  as it alone reads the roll and what a motion cites (`motion.operated`,
  [motion](../../../feats/motion/index.md#guards)).

The operator's own powers are read on the verdict date, as the agent's
are: a role's tenure ending changes who answers for its agent, not what
the agent may do, and a mandate revoked from the role is revoked from
its agent the same day.

## Bringing an agent in

Whoever would answer for an operator brings its agent in, by one
command, `circle-person:agent:add`: a person of kind `agent`, at an
address no one holds, with its name and its operator, exactly one of a
person of kind `person`, a role or a circle, named as `operator_of`
names one, `person:<address>`, `role:<id>` or `circle:<id>`, in the
request's and the payload's `operated`, never `operator`, which core's
db keeps for the operator of an agent writing
([db](../../libs/db/index.md)). The payload names the agent's owning
circle, `circle`, as every record's does, the assembly's where the
request names none, and its operator is the actor where the request
names none, the request restated so, so the actor signs what the
payload carries. Its row and its operator's are then what its mandate
and its device are kept by, by the same people.

| Command | Who | What it does |
|---|---|---|
| `circle-person:agent:add` | whoever answers for the operator it names on the verdict date, as `answers` reads it of an agent that exists (`answers_for`): the person it names being the actor, a holder of the role by a seat that counts, a seat of the circle that counts; never an agent (`circle_person.adds`) | enters the agent by person's published write (`entering`), its kind `agent` and its owning circle the payload's, by its id, never person's table, and writes its `circle_person.operator`, `added` the day; an address taken already, by a person or an agent, is refused, and so is an owning circle named by anything but the id of one there is, its name among them |

It needs `keep-agents`, the mandate that keeps an agent's mandate and
device, which an org grants (Lanterne: the members of every circle). It is ordered: an agent's address is unique in the scope, and
who answers for its operator is read on the verdict date
([conflicts](../../../../../_corpus/doc/conflicts.md#the-verdicts)). It
is plural and not atomic, each agent its own. The agent's name is
personal data, kept as every person's is, in the vault, its entry
committing to it (`person.person.name`), so it never enters the log
([trust](../../../../../_corpus/doc/trust.md)).

Its guard comes from its rules, `shared/models/rules.ts`, compiled to
its `WHEN`s and its refusals' words, which its conformance test holds
equal to them and judging alike over generated states. In the order
it tries them, it refuses an agent's write, an add naming no operator,
an add after which the address holds no agent operated as it names
and added that day, which a taken address leaves, and an actor who does
not answer for the operator, naming who does as the mandate's refusals
do (`answerer`), "the person operating it", "a holder of" a role, "a
seat of" a circle, never a person. Its entry, `{ agent, circle,
operated, name }`, the name as its commitment, folds by its slice's
fold, `circle_person.fold_add`, which enters the agent by person's
`person.fold_agent` and writes its operator, `added` the entry's day,
and makes two domain events at version 1: its own, `added`, which
`shared/models/evolve.ts` evolves into the same operators, and person's
`entered`, which person's evolve makes from what the entry carries. Its handler,
`server/handlers/agent.ts`, loads who holds the address, the operator
named and whether the actor answers for it through its port,
`server/ports/`, its driver `server/drivers/pg/operators.ts`; decides
by its rules over the state the write would leave, refusing in their
words before anything is written; evolves the operator from none; and
appends, entering the agent through `entering` and putting its operator.

The web shell serves it at `POST /api/circle-person/add`, and the
people collection offers it from New, a create form, `Agent`, beside
an invitation and a hire, as anyone holding `keep-agents` sees it: the agent's name, its address, its operator,
the viewer where it names none, and its owning circle, a select of
the circles the viewer reads, posting the circle's id, the assembly
where none is chosen, which the extension's `about` offers
(`client/components/Add.svelte`).

## The agent's mandate

An agent writes only under its agent's mandate: its operator's grant of
authority to act at all, short-lived, renewed by the agent itself and
revoked by its operator ([every agent has an
operator](../../../../../_corpus/doc/architecture/agents.md#every-agent-has-an-operator)).
Its key has no end date; what ends is the mandate. It is no mandate of
a policy's (`circle.mandate`), which grants a power: an agent's powers
are still its seats', bounded by its operator's
(`unoperated`), and this says only whether it may write on the verdict
date, and over which circle's records.

- `circle_person.agent_mandate`, one row per agent: its owning circle,
  `circle`, the agent's own; the `agent`; its `scope`, a circle, or null
  for the whole org; its `term`, the whole days it holds past the day
  it is granted or renewed, 1 to 7, 1 by default; `granted` and
  `renewed`, those days; `until`, exclusive, as every mandate's: the
  first day it no longer holds, its last grant's or renewal's day plus
  its term and one; and `revoked`, the day its operator revoked it, from
  which it holds no more. A new grant replaces the row, a past
  revocation with it. Its trigger, `circle_person.lapses`, refuses a row
  for a person of another kind, and a renewal of a mandate past its end
  or revoked, SQLSTATE `09000`: only a new grant restores it, so a key
  that was taken cannot keep a mandate its operator let run out. Beside
  core's row-level policy, which opens it to its owning circle's
  readers, its `own` policy lets an agent read its own, to renew it
  before it ends.
- `circle_person.unmandated(actor, day)`: why the actor may not write on
  the day by its agent's mandate, or null where it may or the actor is
  no agent: it holds none, or one past its end, or one revoked by the
  day, the reason naming the day and that its operator granting it
  again would allow it, never a person. Core's agent check,
  `circle_person.human`, asks it of every command an agent makes, its
  renewal among them, so a lapsed mandate cannot renew.
- `circle_person.unscoped(actor, about)`: why the agent's mandate does
  not cover a record of the circle `about`, or null where it does: one
  scoped to a circle covers that circle's records alone, and `about`
  null asks of no record. `unoperated` asks it first, so a scoped
  mandate refuses a power held by a mandate over another circle's
  records. Its reason names the
  circles, never a person.

Three commands keep it, each ordered against a revocation, so a grant or
a renewal made before one does not survive it, plural and not atomic,
since each agent's mandate is its own (`shared/models/commands.ts`). Each
needs `keep-agents`, "to grant, renew and revoke the mandates of the
agents they answer for", an open default every legal form offers, which
Lanterne grants the members of every circle and Telar and Kiln the
members of their root circle with their statutes
([legal mandates](../../feats/circle/index.md#legal-mandates)); whose agent it is, its
guard judges:

| Command | Who | What it does |
|---|---|---|
| `circle-person:mandate:grant` | whoever answers for the agent's operator on the verdict date (`answers`), never an agent (`circle_person.grants`) | sets its scope and term, from the day, and clears a past revocation; a term over 7 is refused |
| `circle-person:mandate:renew` | the agent itself, signed by its own key, which proves it holds the key; no person signs (`circle_person.renews`) | moves `until` to the day plus its term and one, only while its mandate is in force |
| `circle-person:mandate:revoke` | whoever answers for the agent's operator (`circle_person.revokes`) | marks `revoked` the day, so the agent's next write that day is refused |

A refusal names who keeps the mandate as a role or a circle, "the
person operating it", "a holder of" a role, "a seat of" a circle
(`circle_person.answerer`), never a person. Each command's entry folds
by its slice's fold (`fold_grant`, `fold_renew`, `fold_revoke`), and
makes a domain event at version 1, `mandated`, `renewed` and
`withdrawn`, which `shared/models/evolve.ts` evolves into the same
mandates; its handler, `server/handlers/mandate.ts`, loads the agent and
its mandate through its port, `server/ports/`, evolves them by the
write's event and appends what evolve leaves, its driver
`server/drivers/pg/mandates.ts`.

The web shell serves them at `POST /api/circle-person/grant`, `/renew`
and `/revoke`, on an agent's page in the people collection, by the forms
`grant`, `renew` and `recall`, since the page's own `revoke` is a
device's. Its query `mandates`, `GET
/api/circle-person/mandates?agent=<address>`, reads the published view
`circle_person.agent_mandates`, each agent's mandate with the verdict
date it is read on as `today`, which the agent reads of its own and its
circle's readers of theirs; `cella mcp` reads it to renew its agent's
mandate before it ends ([the MCP
shell](../../shells/mcp/index.md#the-session)).

## The agent's device

An agent signs with its own device key, which the operating system's
keystore keeps where the agent runs and `cella mcp` names as it starts
([the keystore](../../shells/mcp/index.md#the-keystore)); whoever
answers for its operator enrols it, as a person's current key enrols
their own next one, since an agent has no key of its own to enrol by,
and revokes it, as a person revokes theirs from another of their own.
The keystore's key is Ed25519, and its enrolment names it so, `alg
ed25519`; the notary verifies the agent's signatures by the algorithm its
line names ([signatures](../../../../../_corpus/doc/signatures.md#a-devices-algorithm)).

| Command | Who | What it does |
|---|---|---|
| `circle-person:device:enrol` | whoever answers for the agent's operator on the verdict date, never an agent (`circle_person.enrols`, by `unanswered`) | enrols the key it names, in hex, in the algorithm it names, `alg`, `ed25519` or `p256`, an enrolment naming none or a key not of that algorithm refused, under the agent's address, on the day and by no device, its label `cella mcp` unless it names one, by person's published write (`enrolling`); a key enrolled already, to anyone, is refused |
| `circle-person:device:unenrol` | as an enrolment (`circle_person.unenrols`) | revokes the agent's device the key names on the day, by person's published write (`revoking`), so the keyring refuses the next write it signs and every session it would open; a key that is not the agent's, or revoked already, is refused |

Each is ordered, as every enrolment and revocation is, plural and not
atomic, and needs `keep-agents`, the mandate that keeps an agent's
mandate. Since an agent answers for no one, a key that was taken
enrols, and revokes, no other. An enrolment's entry names the agent, its
owning circle and the key, its label as a commitment, and folds by
person's `person.fold_enrolling`, its domain event person's `enrolled`;
a revocation's names the agent, its circle, the key and the day, and
folds by `person.fold_revoke`, its domain event person's `revoked`; each
at version 1, which person's evolve makes from what the entry carries.
Their handler is `server/handlers/device.ts`. The web shell serves them
at `POST /api/circle-person/enrol` and `/unenrol`, on an agent's page, by
the forms `enrol` and `unenrol`, since the page's own `revoke` is a
person's of their own device and the mandate's revocation is served at
`/revoke`.

## Support mandates

A support mandate lets a named outside person, someone at a support
organisation, act in one circle as one role does, for a few days, by a
motion of the org ([operations](../../../../../_corpus/doc/architecture/shells.md#who-may-run-it)).
There is no backdoor and no shared credential: the person signs every
write with their own device key, as anyone does, and every write is an
entry of the log naming them. Their key has no end date: what ends is
the mandate, as an agent's ([the agent's mandate](#the-agents-mandate)).

- `circle_person.support_mandate`, one row per person, since a person
  holds one support mandate at a time, one role in one circle: its
  owning circle, `circle`, the circle the role is held in, with no
  default, since support is never held in the assembly; the
  `person`, by address; the `role`, one of the circle's own or a `*`
  role; the support `organisation`, by name;
  `granted`, the verdict date of the motion that grants it; `until`,
  exclusive, as every mandate's, after `granted` and at most 30 days on;
  and `revoked`, the day a motion ended it, from which it holds no more.
  A new grant on the same circle and role replaces the row, a past end
  with it, so a motion granting it again renews it, before its end or
  after; one naming another circle or role is refused while the first
  holds, until a motion ends it or its day passes. Its trigger,
  `circle_person.outside`, refuses a row for an agent, SQLSTATE `09000`:
  support is held by people. Beside core's row-level policy, which opens
  it to its circle's readers, its `own` policy lets its holder read their
  own.
- `holds` reads it beside the seats: while it is in force, and the
  person's seat in its circle would count (`counts`), its holder holds
  the mandates the role holds there, each with that circle as the circle
  it is held in, as a tenure of the role would give them, and each
  clamped to that circle, `within`, as `reaches` judges for `may`,
  `covered`, `uncapped` and an agent's operator alike: a mandate of the
  role scoped over every circle reaches by support that circle's records
  alone, and one scoped over another circle reaches none. So what it
  reaches is the role's mandates and their scopes within its one circle,
  no more: a role the
  org makes holding `read` alone is read-only diagnostics, one holding
  the powers it gives an admin, admin. It is no seat: it puts its holder
  on no roll and in no `circle.seat`, so they vote on nothing, and it
  gives them none of what is granted to the circle's members, or to
  every circle's, since it is no circle membership. `may`,
  `covered` and the authority every read asks follow from `holds`, so
  what a support person reads and writes past what the law gives them is the role's
  and no more, and from the day it ends, nothing.
- `circle_person.support_flaw(circle, person, role, until, day)`: why a
  support mandate on those terms is not sound on the day, or null: the
  circle is one there is and not the assembly, whose seats are members'
  alone; the person is one the org knows and no agent; the role is the
  circle's own or a `*` role; the person holds no
  support mandate on the day in another circle or role; and `until` is a
  day after `day` and at most 30 days on. Its reasons name the circle, the
  role and the days, and never the person.
- `circle_person.support_unheld(circle, person, role, day)`: why no
  support mandate on those terms holds on the day to end, or null.

Two commands keep it, each citing the motion that carries it, under the
collective mandate a seat is given by, `seat-member`, so whichever
circle may seat people in the circle may grant support there; both are
ordered, since they change who may act, and atomic, since what a motion
carries stands or falls together (`shared/models/commands.ts`):

| Command | What it does |
|---|---|
| `circle-person:support:grant` | grants the person the role in the circle, from the verdict date until the day the motion names, the organisation they act for beside it; `circle_person.supports` judges the terms by `support_flaw` on the verdict date and that this write granted it so |
| `circle-person:support:end` | ends it on the verdict date, so its holder's next write that day is refused; `circle_person.unsupports` judges that one held and this write ended it |

That a motion carries each, and that its holder is no active member,
since a member acts by their seats, is membership-motion's to judge, as
it carries them out: its `support` and `end-support` actions
([membership-motion](../../../grafts/membership-motion/index.md#support)).
Each is an effect of a passing motion's close, in its transaction and
citing it, which the notary allows since membership-motion registers
both to follow `motion:motion:close` (`cella.lets_follow`).
Each command's entry folds by its slice's fold (`fold_support`,
`fold_unsupport`) and makes a domain event at version 1, `supported` and
`unsupported`, which `shared/models/evolve.ts` evolves into the same
support mandates; its handler, `server/handlers/support.ts`, loads the
mandate through its port, evolves it by the write's event and appends
what evolve leaves, its driver `server/drivers/pg/supports.ts`. Two
motions granting one person support at once take their turns: the load
first takes the person's lock for the rest of its transaction
(`pg_advisory_xact_lock`), so the second reads, and `support_flaw`
judges, what the first committed, and refuses it while the first holds;
and the write itself replaces the person's row only where they hold no
support mandate in another circle or role on the day, so a grant that
reached it unjudged is refused too, never written over the first.

Its query `supports`, `GET /api/circle-person/supports?circle=<id>`,
reads the published view `circle_person.support_mandates`, each support
mandate with the verdict date it is read on as `today`, which its
circle's readers read, and its holder their own. A person contact
brings an outside person in ([contact](../../../feats/contact/index.md)),
but no write enrols their first device yet, so a support person signs
only with a device the org already knows.

## Human-only commands

Which commands only a person makes is the org's, a rule its assembly
adopts by motion ([human-only
commands](../../../../../_corpus/doc/architecture/agents.md#human-only-commands)),
copied into the circles' `circle.human_only` as it is adopted
([circle-policy](../circle-policy/index.md#human-only-commands)); whether
the actor is an agent is the people's, so the refusal is kept here.

- `circle_person.reserved(actor, op, day)`: why the actor may not make
  the command `op` on the day, or null: it is an agent, and a rule in
  force then makes the command human-only (`circle.human_only_by`). Its
  reason names the command and the rule, and says what would fix it, a
  person making it or a motion of the assembly ending the rule, never a
  person.
- `circle_person.human`, core's agent check, the guard on every
  command, each registered with its fold, a power or none, as a vote has
  none: `unnamed` for the entry's actor and payload
  ([agents](#agents)), then `unmandated` for its actor on the verdict
  date ([the agent's mandate](#the-agents-mandate)), then `reserved` for
  its actor and command on the verdict date. It attaches to every
  command folded before this graft migrated and, by its trigger on
  `cella.fold` (`circle_person.attach_human`), to every one after;
  `sql-check` lets this graft alone register it so.
- `circle_person.judged` asks `unmandated` first, then `reserved`, so an
  agent previews the same refusal before it makes the write.

Cella keeps no command from an agent of its own: an org that adopted no
such rule refuses an agent nothing here.

## Who may act

Whether a seat counts on a day, and so who may use a power: the seats
and the mandates are the circles'
([circle](../../feats/circle/index.md#seats)), the people the people's ([person](../../feats/person/index.md)), the
law's legal mandates the register's, read through the circles
([legal mandates](../../feats/circle/index.md#legal-mandates)), and what
reads both is here, in core, so no feat outside it holds the authority
and removing one changes no other slice's authorization.

- `circle_person.register_standing(fn, owner)`: a kind of person, a feat
  of the app, registers what bars a seat of its people in
  `circle_person.standing`: `fn`, `(person, circle, day) → text`, why the
  seat does not count on the day, naming no person, or null where it
  bars none. Membership registers `membership.standing`: the assembly's
  seats are its active members', and no seat counts of someone it has
  suspended or let go ([membership](../../../feats/membership/index.md#seats)).
- `circle_person.unseated(person, circle, day)`: why a seat in the
  circle does not count on the day, or null where it counts: the person
  is no one the org knows (`person.known`), or the first reason a
  registered standing gives. A scope where no kind of person registers
  one bars no seat of a person it knows.
- `circle_person.counts(person, circle, day)`: the seat counts, no
  reason barring it. `circle_person.sits_in(person, circle, day)`: they
  hold a seat in the circle on the day, and it counts; the guards that
  know the circle an action concerns ask it.
  `circle_person.counted(person, circle, day)`: whether the seat counts,
  as `counts` says, judged as its owner past the row-level policies on
  the people and what each kind of person registers, saying whether and
  never why; a read showing a circle's seats as its reader asks it of
  each, so a meeting's roll drops a member who has left, been excluded
  or is suspended whoever reads it
  ([meeting-membership](../../../grafts/meeting-membership/index.md#circles)).
  This graft registers `counts` with circle by
  `circle.register_counting`, so `circle.inside()`, who reads the
  structure, reads the members the root circle counts on the verdict
  date ([circle](../../feats/circle/index.md#who-reads-the-structure)).
- `circle_person.floored(day)`: the people whose own figures keep each
  feat's floor under open books' disclosure rule standing on the day:
  every person the org knows who is not in the electorate of the motion
  that adopted it (`circle.electorate`) and has not opted in
  (`person.person.discloses`), none where no rule stands
  ([open books](../../feats/circle/index.md#open-books)). It runs as its
  owner, declared shared, since the analytics port's reader asks it for
  every reader and writes the names into a run, which returns none, and only
  the app may call it, so no reader reads who is on it.
- `circle_person.may(actor, power, cents, about, day)`: the actor holds,
  on the day, a seat that counts whose role, or whose circle's members
  or every circle's, have a mandate in force for the power, not revoked
  by the day, whose scope covers `about`, the owning circle of the
  record a write concerns (`circle.covers`, [core's
  scope](../../feats/circle/index.md#mandates)), within its `limit` when the
  write carries an amount. A mandate marking no scope covers every
  circle's records; one on a circle (`{scope: web}`) that circle's
  alone; one on `own` those of the circle of the seat it is held by, so
  a lead's covers their own circle and no other; one on `held` no
  circle's records, only the one record the tenure it is held by is held
  for, as an end a write binds (`held_for`); and one on `holder` no
  circle's records, only a record whose person, `whose`, as its op
  registers it, is the actor, so `may(actor, power, cents, about, day,
  whose)` with no `whose`, as every read asks it, finds none. Circles never nest, so
  a power held in one circle reaches no other by where it sits; the
  record's circle grants nothing by itself, and a seat in it nothing
  without a mandate. It takes a legal mandate the actor holds
  (`lawful`) the same way, by its scope alone, so a person with no seat
  holds what the law gives them over their own. `about` null asks of no record and any mandate for
  the power answers it, as a key's reach and the log's disclosure ask.
  A `budget` is not checked: it needs the spend over its period
  tracked.
- `circle_person.holds(person, day)`: the mandates in force the person
  holds on the day by their seats, each with the circle of the seat it
  is held by: on every seat that counts and has begun and not ended, its
  role's, and those granted to the members of its circle or of every
  circle ([the members of a
  circle](../../feats/circle/index.md#the-members-of-a-circle)), which
  every seat in the circle holds beside its role's, so a member with no
  role still holds them, each person alone and once for every circle
  they are a member of: a person's own circle membership, a tenure's or
  a role's that is a member; a tenure held for a record holds its role's
  alone, never its circle's members', since it is no circle membership
  ([seats](../../feats/circle/index.md#seats)); a mandate on a circle's role, a `*` role as
  held in one circle ([circle](../../feats/circle/index.md#schema)), is
  held by a seat in that role in that circle alone, and one on a
  circle's members by a seat in that circle alone. A mandate of the
  default bundle's template, on a `*` role or the members of every
  circle scoped `own` (`circle.templated`), is held by no seat: each
  circle holds its own copy of it, on its circle's role or its members,
  from the day it was created ([the default
  bundle](../../feats/circle/index.md#the-default-bundle)). Beside the
  seats, a support mandate in force holds its role's mandates in its
  circle, as a tenure of the role would, where the person's seat there
  would count, and never those of its circle's members, since it is no
  circle membership ([support
  mandates](#support-mandates)), each clamped to that circle, `within`,
  null for a seat's; and `record`, the record the seat's tenure is held
  for, a Ref, null for any other seat or a support mandate. Beside the
  seats and the support mandates, each mandate in force granted to
  `person` ([person](../../feats/circle/index.md#person)) is held by
  every person core's person knows on the day (`person.known`) who is
  no agent (`circle_person.agent`), with no seat, `circle` null, so its
  scope alone says what it reaches; it never votes, a roll counting
  seats. No org may grant one (`mandate_flaw`), so what the law gives
  `person` comes from `lawful`, below. `circle_person.reaches(scope, held, within, about[, holder,
  whose])` says whether a mandate so held reaches a record of `about`:
  one scoped `holder` where its holder is the record's person, `whose`,
  in any circle, clamped to `within` as any, and no record where either
  is null; any other as `circle.covers` says from the circle it is held
  in, clamped to `within`. Whether a seat counts
  is judged once for each circle among the seats that hold a mandate,
  never for a seat holding none, as a tenure held for a record of a
  role no mandate names, so the project tenures a person holds, however
  many, add nothing to the authority every read asks. It is the one
  place the seats and mandates are joined: `may` and `covered` ask it,
  `why_not` and expense-membership's `allows` read the same mandates,
  and a person's page lists it,
  so nothing lists a mandate `may` would not grant, or leaves out one it
  would.
- `circle_person.held_for(actor, power, cents, record, about, day)`:
  the actor holds the power over the record `record`, a Ref, of the
  circle `about`, by a mandate scoped `held` they hold (`holds`) on a
  seat whose tenure is held for that very record in that circle, within
  its `limit` for `cents`. Such a mandate covers that record and no
  other, not even another of the same circle: a role's mandate scoped
  `held` lets a holder whose tenure is held for record A bind A, and no
  record of A's circle besides. Only an end a write binds is
  judged by it (`unbound`): it opens no row to read, and no write over
  its own record.
- `circle_person.covered(actor, power, day)`: the owning circles whose
  records the actor's mandates for the power cover on the day, by the
  same seats and mandates as `may`: every circle for one marking no
  scope, the seat's circle for `own`, the circle it names for any
  other. With `may` and `owning_of` it is the authority every read asks
  (`cella.authority`, which this graft registers): on the verdict date
  it says in which circles the reader holds `read`, or a power a feat
  names as reading its rows in `cella.reading`
  ([reading](../../feats/circle/index.md#reading)), and it finds no legal mandate
  and no mandate scoped `holder`, which covers no circle's records.
- `circle_person.lawful(person, day)`: the legal mandates in force the
  person holds on the day, the law's beside the seats', as the circles
  read them (`circle.legal`): one granted to `person` where core's
  person knows them (`person.known`), and one granted to the members of
  the root circle or of every circle by a circle membership of theirs
  that counts there on the day (`counts`); never an agent's, and never
  by a support mandate, which is no circle membership. Each has no
  seat's circle, so its scope alone says what it reaches (`reaches`),
  each its holder's own, so it opens no one else's rows. `may`,
  `uncapped` and `why_not` read it beside `holds`, and a person's page
  lists it, with the law it states; it reads the law, which every
  reader reads ([legal mandates](../../feats/circle/index.md#legal-mandates)).
- Whose record each of core person's ops concerns, which person may not
  register itself, since it names no other core feat's schema
  (`server/drivers/pg/008-own.sql`, by `circle.lets_own`): a profile's
  edit and a disclosure concern the person the payload names, a
  forgetting the subject its erasure names, and an enrolment the address
  the device is for; a revocation names only its device's key and
  registers none ([person](../../feats/person/index.md)).
- `circle_person.register_owning(op, fn, owner)`: a slice registers in
  `circle_person.owning` how an action of its reads the owning circle of
  the record it concerns from the record itself: `fn`, `(payload) →
  text`, the circle of the record the payload names by its id, read
  from the record's own table, or null where there is none. Every op
  with a power on a record that exists registers one, so its power is
  judged over its record's own circle and never over one a handler, or
  a payload crafted and signed, put in its payload: every body's save,
  `<feat>.owning`, and every comment's post, resolve and react,
  `<feat>.owning_comment`, which reads the circle of the record the
  comment is on; every other op on a feat's record, as archiving a
  project, moving a task or approving an expense, by the feat's
  resolver of its record, a graft's own op by its own resolver, which
  reads the record through its feat's published query, and an op of
  the account feat's that the account-membership grafts handle, as a
  draw or a repayment, by theirs, which read the member's capital
  accounts as the handler does. Core's person registers none, using no
  other core feat, so this graft registers its ops on a person and a
  device (`owning_person`, `owning_device`) beside its own on an agent
  (`owning_agent`). An op making a record, or whose record is a circle
  or keyed by one, registers none and is judged over the circle its
  payload names; `tools/owned.mjs` lists which, each with why, and
  `cella check flows` refuses any other op with a power registering
  none and not the root's by design, naming it, and a listed op that
  registers one. `cella test e2e owned` holds the list equal to what
  the database registers, and that each resolver reads a record's own
  circle whatever circle its payload names. A body's guard on its contributors reads the same
  function ([body](../../libs/body/index.md#the-live-session)).
- `circle_person.register_binding(op, member, fn, power, owner, kind)`:
  a graft registers in `circle_person.binding` each end its action's
  link binds past the record it writes: `member`, the payload's member
  naming that end's record by its id; `fn`, `(id) → text`, the owning
  circle of that record, or null where there is none; `power`, the power
  that end's feat names over its records; and `kind`, where it names one,
  the kind of record at that end as its Ref is written, so the end's
  Ref is `<kind>/<id>` and a mandate scoped `held` on a tenure
  held for it covers it (`held_for`). A payload leaving `member` out or
  null binds no record at that end; one naming a list there binds each
  record it names, in its order, and an empty list none, as
  `circle_person.bound` reads them for `owning_of` and `unbound` alike.
  project-task's filing binds the project it files a task under, and
  task's creation the project a task is made in, each by
  `manage-project`; contact-project's and contact-invoice's links the
  contact they name by `edit-contact`; expense-project's rebill and
  invoice-project's link the project they file onto by `charge-project`,
  its kind `projects`, so a project member's mandate scoped `held`
  covers the project they hold the role for; expense-file's attach the
  receipt it stores by `upload-file`; and account-transaction's carry each
  account it opens, a list, by `carry-books`. An op registering none
  binds nothing past its own record. `sql-check` refuses every graft's
  op with a power that registers no end and is not declared to bind
  only a member, by `register_unbound`, with no exception; that an op
  registers every end it binds no tool sees.
- `circle_person.register_unbound(op, member, owner)`: a graft declares
  in `circle_person.unbound` each payload member of its action naming a
  member of the org, which is no end, as a person is: the action is
  judged over its own record's circle alone, never the member's.
  membership-task's assignment declares its `member`, and so do
  document-membership's reading, meeting-membership's marking and
  recording of attendance, and employment-membership's candidacy its
  `member` or `worker`, each writing a record of its own in the circle
  of the version, the meeting or the contract it is of. A graft
  declares the member of a feat's op it guards the same way, as
  account-membership does of a member's own freeze, its `holder`, and
  account-membership-transaction of a draw's and an associate's own
  withdrawal's `member`, and employment-timesheet and
  membership-timesheet of a time entry's `member`, a worker or a member
  alike, each declaring it as its own: a declaration is keyed by its op,
  its member and the graft declaring it.
  Core's guard reads none of it; it is the graft's word that the op
  binds nothing past its own record but a member, which `sql-check`
  reads, refusing a member declared of an op that is neither its graft's
  op with a power nor a feat's op with a power one of its graft's guards
  is on ([permission
  propagation](../../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
- `circle_person.hosted`, on every socket's command (`server/drivers/pg/003-hosted.sql`),
  as blob's `blob:attachment:attach`, which names no power of its own:
  the actor holds the power the record's own feat names for it, as
  `cella.host` reads it, over the record's owning circle as its feat
  finds it, on the verdict date, by a seat's mandate covering that
  circle (`may`), or by one scoped to its holder over a record of their
  own, the person it concerns, the record's subject, passed as `whose`:
  a socket's command has no guard of the host's to check that, so this
  one does, saying so in words naming no one. A record of a kind no feat
  plugs, or none there is, is refused, saying so; otherwise `refused`
  says by what mandate, missing or exceeded, and what would fix it
  ([sockets](../../notary/index.md#sockets)).
- `circle_person.empowered`, on every action in `cella.power`, with
  `hosted` the guards that read a permission's scope: the actor holds
  power on the verdict date over every circle the write changes or binds
  ([permission propagation](../../../../../_corpus/doc/architecture/grafts.md#permission-propagation)),
  each by a mandate covering it, a seat's or the law's (`may`): the action's power over the record the write concerns,
  for the amount the payload names in the action's `amount` field, and
  the power each end it binds names over that end's record, with no
  amount. A limit or a budget is in the org's base until
  foreign exchange is built, so an amount in another currency, the
  payload's `currency`, is refused before any limit is compared,
  saying so and what would do, and allowed only by a mandate
  with no cap (`uncapped`), judged with no amount. The circles it judges
  are `circle_person.owning_circles(payload)`'s, a set of each circle
  with the power asked over it: the record's own first, then each end
  the action binds (`circle_person.binding`), in the order of their
  payload members' names. The record's own is
  `circle_person.owning_circle(payload)`'s: where the action's slice
  registered how to read it from the record, what that reads, and the
  payload's `circle` is never read; a write that reads no record there
  is refused, saying so. An op its feat registers the root's by design
  (`circle.rootward`) concerns the root's, the assembly's, whatever
  circle its payload names. Otherwise, for a write making a record or
  one whose record is a circle or keyed by one, the payload names it,
  `circle`, as its handler writes it there, and one naming none
  concerns the root's. An end's is what its
  function reads of the record its payload names there, and a write
  binding a record that is not there is refused, saying so; an end its
  payload names nothing at is not in the set. An op that binds nothing keeps its one circle, a
  set of one. `circle_person.owning_of(op, payload)` resolves the set
  for any op: the authority's `owning`, which the notary asks before it
  opens an entry to a holder of its power, opening it only to one who
  holds each power of the set over its circle, so a mandate opens the
  entries of the writes it covers and no others
  ([reads](../../notary/index.md#reads)). It judges the set in order and
  refuses at the first circle the actor lacks its power over; refused
  over an end, its reason says first that the write binds a record of
  that circle. An end whose binding names its `kind` is let too by a
  mandate scoped `held` the actor holds by a tenure held for that very
  record in that circle (`held_for`), and by none held for another
  (`circle_person.unbound`).
  The scope's own write, `cella.by_scope()`, it holds: the notary lets
  the scope's key sign only an op a slice lists in `cella.scope_acts`,
  a motion's close at its deadline alone, and that slice's guards hold
  it by the terms of what it acts on, never by a mandate, since the
  scope holds none
  ([the scope's own action](../../notary/index.md#the-scopes-own-action)).
  Refused, it
  names the mandate missing or exceeded and what would fix it, read by
  `circle_person.why_not(actor, power, cents, about, day)`, with the
  values it read: where the actor holds the power by a mandate on a seat
  that does not count, that mandate and why the seat does not
  (`unseated`), one granted to a circle's members named as the members
  in that circle ("the members in web") and its end as a circle
  membership's, which a circle membership of that circle again would
  allow; where by a mandate whose limit the amount exceeds, that
  mandate, its role and circle, its limit and the amount, and that a
  motion of its issuer raising the limit, or someone holding a mandate
  up to the amount, would allow it; where by a mandate whose scope does
  not cover the record's circle, that mandate, what it covers and the
  record's circle, one scoped `held` the record its tenure is held for
  alone, and that a tenure of its role held for the record the write
  binds would allow it; where by a mandate scoped `holder` on a record
  that is not the actor's own, that mandate, that it covers its
  holder's own records alone and that the write concerns another
  person's, or no one's, naming neither, and that a mandate covering
  the record's circle would allow it; where they held one that is revoked or expired by
  the day, that one and since when; where they hold none, the power,
  and the roles that hold it in the record's circle, with the circle
  whose motion grants it, or, where no role holds it, the circles whose
  members hold it, each mandate and its issuer, and that a circle
  membership of one would allow it. It names roles, circles and
  mandates, never a person. Each feat and core registers the power its actions need in
  `cella.power`; this graft attaches its guard to every op listed, then
  and later, as the motion feat attaches its own to `motion.cites`. A
  write with no power, or whose power is in `motion.cites`, a
  collective mandate's, gets no such guard. No slice checks a scope
  again: a project's, a month's and a meeting's circle are read here,
  from the payload their writes name. What it answers once the payload
  names its amount is `circle_person.refused(actor, power, cents, about,
  day[, whose])`: null where `may` grants it; else `why_not`'s reason,
  which names a legal mandate by its id and its law ("legal mandate
  scop-sarl-fr:keep-profile, the law's by GDPR art. 16") and a
  holder-scoped one's refusal on another person's record in words naming
  no one, and then, for an agent, `unoperated`'s (`acting`). Each of
  them takes `whose`, the person the write's record is of as its op
  registers it (`circle.whose`, [whose a record
  is](../../feats/circle/index.md#whose-a-record-is)), which `empowered`
  reads from the payload and passes on, or the actor for an op its
  slice registers as its actor's own (`circle.lets_actor_own`,
  `circle_person.whose`), whose feat's guard keeps "their own" until its
  payload names its person, `tools/whose.mjs` listing each such op a
  holder-scoped mandate covers, and null for an op registering neither,
  which a holder-scoped mandate reaches none of, so a mandate scoped `holder`
  covers the write where it is the actor's own; an end a write binds
  under the op's own power is judged as the record's own, with the same
  person, so a holder-scoped mandate binds it only where the write covers
  the actor's own record, as marking one's own reading binds the version
  read and attaching a receipt to one's own expense binds that expense;
  an end under another power concerns another record, whose person only
  the op's registration says (`circle.whose`), so the legal
  `post-approved` binds no entry of an approval registering none.
- `circle_person.judged(op, about[, payload])`: the same judgement asked before the
  write, as a guard refuses as early as its terms are known ([early and
  actionable](../../../../../_corpus/doc/architecture/guards.md#early-and-actionable)):
  what `empowered` would answer the reader (`cella.reader()`) for the
  op over a record of the circle `about` on the verdict date, by
  `acting`, an agent's operator judged with it, with no amount, since what an amount exceeds is judged once
  it is given; null where it would let it, or where no such guard
  attaches to the op. `about` null asks of no record, so a record naming
  no circle is judged by whether the reader holds the power at all.
  Given the payload the write would carry, it judges each end the op
  binds too, as `empowered` does, and answers the first refusal, and
  reads whose its record is from it (`circle.whose`), so a
  holder-scoped mandate covers it as it would the write; with none, as a
  page asks of the writes it offers, the record is taken as the reader's
  own, so a holder-scoped mandate offers the write, and the notary judges
  whose it is once the payload names it. It
  runs as its owner, reading the seats, the mandates and what bars a
  seat whole as the guard does as the guards role, and judges the reader
  alone: a scalar, it says only what making the write would say to
  them. A record's page asks it of every write its collection offers in
  one read (`Judge`, which membership serves), and draws a write that is
  its one button and refused unavailable, with the reason as its tooltip;
  a collection's page asks it of the same writes over every circle its
  rows drawn name, in one read too, and each record's menu draws a write
  so refused unavailable, with the reason ([the UI
  core](../../libs/ui/index.md)).

Its ten guards, who may act, who may act on a socket's command, core's
agent check, who grants, renews and revokes an agent's mandate, who
enrols and revokes its devices, and what grants and ends a support
mandate, are the authority the notary reads, so every condition of
theirs is SQL's alone; its eleventh, who brings an agent in, comes from
its rules. Its package, `@cella/org-graft-circle-person`, at its own
folder, is laid out as every feat's is, and holds its rules in
`shared/models/rules.ts`: those of `circle-person:agent:add`, which
its pg driver, `server/drivers/pg/rules.ts`, lists `circle_person.adds`
from, compiled, with the columns each field is read from, and the
rest. Of the ten, three attach to
commands as they are registered, `circle_person.empowered` on every op
with a power, `circle_person.hosted` on every socket's command and
`circle_person.human` on every command, and the driver lists them
`sqlOnly`, with why ([guards
from rules](../../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)):
their words are `refused`'s, `acting`'s and `reserved`'s, which
`circle_person.judged` says to the reader too, so the preview and the
notary read one SQL. The other seven guard their own commands, and
their conditions are its rules, each `sqlOnly`, declared once as data in
`shared/models/rules.ts`, in the order the guards try them: an agent
named, and the actor answering for its operator, by
`circle_person.unanswered`, for a grant, a revocation, an enrolment and
an unenrolment; a term of 1 to 7 days; the agent renewing its own; a
mandate there is to revoke; a support mandate's terms, by
`circle_person.support_flaw`, and one there is to end; and each write
leaving what it says. The driver lists `circle_person.grants`,
`renews`, `revokes`, `enrols`, `unenrols`, `supports` and `unsupports`
on their commands, with the columns their words read, and each `THEN`
says its rule's words, its reason and its fix with the values it read:
the term, the device by the first 16 characters of its key, the role
and the circle, and what a flaw function found, in brackets after its
rule's reason, never a person. A handler's refusal before anything is
written, of a write naming no agent, a term past 7, a renewal by
another, a revocation of no mandate, unsound support terms or an end of
none, says the same rule's words, filled from what it loaded.
`_tests/conformance.test.ts` (`cella test conformance
circle-person`) holds every guard it registers listed, the `WHEN`s of
`circle_person.adds` its rules compiled, in order, and judging as
`decide` does over generated states, by the same rule, each of the
seven's `WHEN`s at its rules' places, every guard's `THEN`s its rules'
words, and replays a fixture log holding each of its domain events at every
version through its upcaster chain into its evolve.

Its tests are the membership feat's (`counts.test.ts`, `may.test.ts`,
`holds.test.ts`, `rights.test.ts`, `why-not.test.ts`, `agents.test.ts`), which run it with
membership's standing registered; its own, run by `cella test slice
circle-person`, among them `_tests/agent.test.ts`: an agent brought in
operated by a person, by a role and by a circle, each signed by one who
answers for its operator, its person of kind `agent`, its name in the
vault and its operator's row as the write named it; one brought in by
someone who does not answer for the operator it names, by an agent, and
at an address a person or an agent holds already, each refused, naming
no person; and the log its adds wrote folds and replays to the same
operators, row for row; `_tests/mandate.test.ts`: an agent holding no
mandate writes nothing, and its operator's grant lets it; a grant or a
revocation by someone who does not answer for its operator is refused,
naming no person, while a holder of its operating role answers; a term
over 7 is refused; the agent renews its own mandate by its own key
before its end, and a person's renewal is refused; past its end its
write and its renewal are refused, and the trigger refuses a renewal
written directly; a revoked mandate refuses its next write and its
renewal; a scoped mandate refuses a power over another circle's records;
and the log its commands wrote folds and replays
to the same mandates, row for row (`replay.ts`); and
`_tests/support.test.ts`: a support mandate gives its holder the role's
mandates in its circle and no seat, no power of its circle's members and no
other circle's, a mandate of the role scoped over every circle or over
another circle reaching through it only its own circle's records, by
`may`, `covered` and `uncapped` alike; a second grant in another circle
or role is refused while the first holds, and the same terms renew it;
past its end, or once ended, it gives nothing; terms in
the assembly, for an agent, in a role of another
circle, or past 30 days are refused, naming no person; and its log folds
and replays to the same support mandates. And the e2e scenarios on
Lanterne, `mcp` and `support` among them ([the MCP
shell](../../shells/mcp/index.md#tests)).

## Calls

Circle-person declares eight commands, each plural: an agent brought
in, the agent's mandate's grant, renewal and revocation and the agent's
device's enrolment and revocation, each label naming `atomic: false`,
and the support mandate's grant and end, each naming `atomic: true`, as
what a motion carries is. It exports `./api` beside `./models`: its
writes, `addAgent`, `grantMandate`, `renewMandate`, `revokeMandate`,
`enrolDevice`, `unenrolDevice`, `grantSupport` and `endSupport`, each
taking a list and answering `Called`; its queries, `mandates` and
`supports`; `operating`, an agent's operator as its writes name it;
`against`, `supported` and `operated`, its replay equality; and its
slice, which the web shell mounts ([plural calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).
It exports `./app` too, its client side, which the web shell mounts:
the people collection's New form that brings an agent in.

Each form declares its fields beside its reader, and a command's flags,
and its body in the description, are those fields
([rest](../../../../../_corpus/doc/architecture/shells.md#rest)): the New
form's `address` and `name`, each required, `operated` (a person's
address, `role:<id>` or `circle:<id>`, none for whoever brings it in)
and `circle` (none for the assembly); on an agent's page, a grant's
`scope` (a circle's id, none for the whole org's) and `term` (a
number of whole days); an enrolment's `key`, required, and `label`; an
unenrolment's `key`, required; and a renewal and a recall none, their
record the agent. So `cella circle-person grant --help` lists them, and
a flag or a field none declares is refused before anything is signed.
Circle-person is held by `tools/forms.mjs`.
