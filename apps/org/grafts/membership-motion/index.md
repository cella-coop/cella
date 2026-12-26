+++
title = "membership-motion"
updated = 2027-01-01
+++

What a motion decides of a membership: admitting someone invited,
suspending a member, reinstating a suspended member, excluding a
member; the seats a motion gives
and ends and the circles it makes ([circles](#circles)); and the
support it grants and ends ([support](#support)). Who may vote
on a motion and whether it passes are the motion feat's ([the
roll](../../feats/motion/index.md#the-roll)). Declared by the
`membership` feat.

## Schema

`membership_motion` (`server/drivers/pg/`) holds one table, `membership_motion.replaced`, what
each change a closed motion carried out replaced ([folds](#folds)); the actions are the motion
feat's, read through its query `motion.actions`, of the kinds this graft registers by
`motion.register_carries`, each with the action that carries it out: `admit` (`member`, `shares`), `suspend`, `reinstate` and `exclude`
(`member`). `membership_motion.action` reads them with the member each
names and, for an admission, the shares as a whole number. The app role
and the guards role, `cella_guards`, may select it. It reads as its reader, as `seating` and `mention` do.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

## Reads

membership-motion reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): motion's `motion.docket`, `motion.actions`, `motion.messages`, `motion.followed`, `motion.votes`, `motion.rolls` and `motion.tallied`, and membership's `membership.roster`, each reading as its reader, as `membership_motion.action`, `seating` and `mention` do, so a reader sees a motion's action only where they read the motion. `membership_motion.replaced` is a link of one end, its motion, so its table reads to whoever reads that end, as core's `circle.linked` would read it: a reader of a closed motion reads what each change it carried out replaced, and it has no other end to show as Restricted ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). Its guards read them too, run as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Guards

- `membership_motion.asks`, on `motion:motion:propose`: each action of
  these kinds names a member it can apply to: someone invited, with
  shares, to admit; an active member to suspend; a suspended member to
  reinstate; an active or suspended one to exclude. Which circle decides it is
  the one holding the collective mandate for it, the motion feat's
  guard `empowers`.
- `membership_motion.admits`, on `membership:member:admit`: the cited motion
  asks to admit this member, with these shares.
- `membership_motion.ends`, on `membership:member:suspend`, `:reinstate` and `:exclude`:
  the cited motion asks this of this member.
- `membership_motion.mentions`, on `motion:message:post`: each handle a
  message mentions names one member, by `membership_motion.named`: the
  member whose address it is, or for a handle with no `@` whose address
  starts with it; a handle naming no one, or two, is refused.
  `membership_motion.mention` reads who each message mentions. A handle
  names a member, and a member is no end, as a person is, so the graft
  declares `motion:message:post`'s `mentions` members
  (`circle_person.register_unbound`): a mention binds nothing, and core's
  guard on the power judges `discuss` over the motion's circle and over
  no mentioned member's ([permission
  propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
- `membership_motion.closes`, on `membership:member:admit` as an effect
  of a close: the member it admits is one the motion asks to admit,
  holding the shares it asks, and made a member of the root circle,
  whatever the motion's circle, as the membership feat's `admitting`
  makes them one (`membership.admitted`, the membership feat's guard).

The admission, suspension, reinstatement and exclusion cite their motion: this graft registers
them by `motion.register_cite`, with their powers, `admit-member`,
`suspend-member`, a reinstatement's too, since the circle that suspends
lifts a suspension, and `exclude-member`,
and the motion feat's guard `motion.carried` holds each to a motion that
closed and passed on its roll; that each admission seats its member is this graft's
too ([circles](#circles)). Where the cited motion is none, or has not
closed and passed, that is `motion.carried`'s to say, so `closes`,
`ends` and the guards of the seats and circles a motion carries say
nothing of it (`membership_motion.uncarried`), and that reason comes
first. A member's
withdrawal, and their erasure once they have left, are their own, by the
law's legal mandates, no motion's, so neither is this
graft's ([membership](../../feats/membership/index.md)).

Each guard's conditions are membership-motion's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
cited motion is there, and the seat, circle or role the write left is
there and as it should be on the day; a motion that has not carried is
each such rule's other way to hold, so no guard has a `WHEN` that lets
the write stand; and a founding is the log's first entry, of a form
cella offers, started from no template or one of that form, with one
assembly, by a closed motion of it. Those over
several records or authority are `sqlOnly`: that the cited motion's
actions ask what the write carries out, whose seat counts and who may
decide, the terms `role_terms`, `amend_terms`, `make_terms` and
`remake_terms` judge, and a founding's policies, procedure, founders
and signer. Every guard on `motion:motion:propose`, `mentions` and
`puts` is `sqlOnly` whole, each a `SELECT` over several records.
`admits` and `closes`, both on an admission, each name their own rules;
`admits`' is the cited motion there, with no other way to hold. Each
guard of a write a motion carries says its rule's words, its reason and
its fix with the values it read, a `sqlOnly` rule's among them: the
cited motion by its id as the payload names it, the seat by its number,
the circle, the role, the feats and the shares, the day, the counts of
founders, and the flaw a reading function finds (`role_terms`,
`amend_terms`, `make_terms`, `remake_terms`, `arrange_flaw`,
`install_root_flaw`, `circle_person.unseated`), and never a person; so a
refusal reads the same in the preview and from the notary: `motion
m-2026-012 does not seat the member in ops as treasurer. Cite the motion
that seats the member there.` The driver,
`server/drivers/pg/rules.ts`, lists each guard the graft registers, with
the columns its rules read or why it is SQL's alone, and
`_tests/conformance.test.ts` (`cella test conformance
membership-motion`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does, in the same words, over generated states
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

The founding (`membership_motion.fold_found`, `server/drivers/pg/018-folds.sql`,
[folds](../../../../_corpus/doc/architecture/commands.md#folds)) from its terms
carries each slice's part of it under `parts`, by the slice's name,
and the fold hands each part to that slice's own fold as the entry's
payload, in the order its handler ran them: `circle.fold_root`,
`person.fold_founders`, `policy.fold_founded`, circle-policy's
`circle_policy.fold_granting` for each first policy, as an adoption's
fold grants it, `membership.fold_founders` and `motion.fold_founding`.
Each part carries the ids its slice's write took, the mandates its first
policies grant among them, and each fold writes those ids and refuses a
result other than its part's, naming both, never numbering from a
sequence: a founding `founds` refused after its policies granted their
mandates leaves `circle.mandate`'s sequence past them, and a founding after
it folds to the same mandates all the same. A mock org's founding carries every row of
the state it held before its log instead, which `cella.fold_log`
applies before the fold runs; a founding that carries neither refuses
to fold. An
application (`membership_motion.fold_apply`) proposes the motion its
entry carries by the motion feat's `motion.fold_proposal`, after the
membership feat's fold has the applicant, which fixes its roll as a
proposal's fold does. An admission a
carried motion makes names the circle and the seat its entry carries,
which core's circles fold.

A settled `circle:circle:amend`, `:arrange`, `:show`, `:hide-item`,
`:enable` or `circle:role:amend` naming the motion that carried it
keeps what it replaced in `membership_motion.replaced`
(`membership_motion.fold_replaced`, `server/drivers/pg/019-replaced.sql`), after core's
circles fold the change, by the same `membership_motion.keep_replaced`
the close's `carried` writes in each change's own state.

### Evolve

Its evolve, `shared/models/evolve.ts`, makes what its folds make of its
own rows ([one command](../../../../_corpus/doc/architecture/record-changes.md#one-command)):
from each of those six changes, read by the graft's own keys of the
change's payload, `motion`, `role` or `circle`, `group`, `item` or
`feature`, and `was`, its domain event `replaced`, which keeps one row
for the first change of a motion's to a circle's or a role's group,
item or feature, and none for a later one, nor for a change naming no
motion or carrying no `was`. The change itself is core's circles'
evolve's to make, from the same entry, and an application's motion the
motion feat's, from the proposal its entry carries; this evolve makes
neither. The founding's rows of `membership_motion.replaced` are where
`replay` starts. `replaced` is at version 1, stamped on each of the six
changes' entries (`cella.lets_version`, `019-replaced.sql`) and
fingerprinted in `apps/org/events.json`; `_tests/conformance.test.ts`
replays a fixture log through its upcaster chain. Replay equality
compares each row with `membership_motion.replaced`, every column but
its circle, the motion's, which no change names
(`server/drivers/pg/replay.ts`, `against`): `_tests/evolve.test.ts`
(`cella test slice membership-motion`) on a fixture log, and every e2e
scenario folded (`_e2e/fold.ts`) on its own
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

None of its own but the founding: a close that admits, and the
suspensions, reinstatements and exclusions a passing motion carries
out, are carried by its close, so they are `membership-motion`'s; an
application, a proposal, a put and a close change the membership and
motion feats only by calling their published writes, `applying`,
`proposing` and `closing`, and keep no row of the graft's. What follows
each in the books, the member's capital subscribed, frozen and
withdrawn, is the reaction of the grafts joining `membership` to the
books (`account-membership`, `account-membership-transaction`), each an
effect citing the admission or the exclusion in the close's
transaction, the subscription one the admission requires; this graft
never reads it.

Where it writes its own state it loads, decides, evolves and appends,
as expense's grafts do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)).
A change of core's circles a close carries out (`server/handlers/carried.ts`,
`keeping`), once core's own handler has made it, loads the rows the
motion's changes kept (the `Motions` port's `replaced`), reads the
payload its entry logs as `replaced`, evolves it on them and appends
the row evolve made (`keep`), or none where an
earlier change of the motion's kept that row; a row is kept once, so
its append checks no version, and a change refused and forgone rolls
its row back with it. The founding (`server/handlers/found.ts`) from
its terms runs each slice's part of a founding, the write that slice
publishes, inside its own, as an application runs the motion feat's
proposal: core's circle's, person's and policy's, then the membership
and motion feats', in that order, each loading, deciding and appending
by its own code and logging its payload under its name, and once
policy's has adopted the first policies, core's circle-policy's
`granting` for each, in the motion's order, which grants what it grants
as the motion feat's adoption has it grant, logged under
`circle-policy`; a founding
naming no founding motion is refused before any runs, as is one whose
motion carries an action of any kind but a policy, a circle, an
amendment of the root's procedure or an install; each policy action
goes to policy's part on its own terms, its kind, wordings, protection
and the default it names, if any, and each of the others to circle's
part, which makes the circle beside the root with the founders the
terms seat in it (`seated`, every founder where they name none), sets
the procedure the root decides by, or installs the feats named. A mock org's founding
loads its founders, root and motion by its `load` and the rows it
carries by `cella.carry`, reads them as evolve reads a founding
(`carried`), the state every later entry evolves on, refusing one that
carries none as its fold does, and appends. `membership_motion.founds`
judges either as the notary settles it.

## Code

Membership-motion is laid out ([laid out](../../../../_corpus/doc/architecture/package.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its labels, what a motion asks of members, an asking, the changes a motion shows, the founding from its terms or carrying a mock org's state, the roll, its rules, and its evolve |
| `server/ports/` | interfaces | `Motions`, what its handlers need of storage |
| `server/handlers/` | handlers | `apply`, `carried`, `close`, `found`, `propose` and `put`, each handed the port, `found` taking a list, and `founding`, its one item's write, which composes the slices' parts of a founding |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Motions` port (`motions.ts`): the procedure a motion's requirements fix, a made role's id, the circle that decides, the circles a close locks, what a passing motion carries, what a motion's changes replaced and the row evolve made, and the rows a founding carries; replay equality's `against` (`replay.ts`); its reads of admissions, askings, stances, changes, the inbox and the roll; and its rules compiled to its guards' SQL |
| `server/api/` | api | its two slices, its forms and its writes bound to the pg driver (`writes.ts`); `./api` |
| `client/hooks/` | hooks | the asking and stance state classes and their hooks |
| `client/components/` | components | `Admits`, `Appoint`, `Changes`, `Electorate`, `Features`, `Membership`, `Named`, `Organization`, `Roles`, `Rules` and `Terms` |
| `client/api/views/` | app | its extensions of the motions, people, circles and inbox collections and the settings pages, which the shell mounts; `./app` |

Its handlers reach the database only through the `Motions` port, opened
on the write's transaction, or on the connection they are handed where
a read decides what to write: whose circle decides, which role ids a
proposal takes and what a passing motion carries
([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
The seed founds an org by the bound `foundScope`, a call of one: a mock org from its fixture (`tools/seed/found.mjs`), a fresh scope from its terms (`tools/seed/founding.mjs`).
An org is founded once, so a call of several foundings founds none: it
answers each refused by its place, saying to call with one, and signs
nothing.
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to a motion's page what it asks of members, whom it admits with
their shares, whom it suspends, reinstates or excludes, and the `member` embed: each
author and mention in its discussion drawn by name, linking to the
person's page; to a person's page the motions that ask something of
them; and to the acting member's inbox each message on an open motion
that mentions them, by someone else, until they post on that motion
after it.

## Support

A motion grants support, a named outside person's time-limited hold on
one role in one circle, and ends it ([support
mandates](../../core/grafts/circle-person/index.md#support-mandates)),
by two kinds of action this graft registers by `motion.register_carries`
(`020-support.sql`): `support` (`circle`, `member`, the person's
address, `role`, `organisation` and `until`), carried out by core's
`circle-person:support:grant`, and `end-support` (`circle`, `member`
and `role`), carried out by `circle-person:support:end`, each
registered by `motion.register_cite` with the power a seat is given
by, `seat-member`, so the circles that may seat people in a circle may
grant support there. A support mandate is no seat, so it is no row of
`seating`.

- `membership_motion.support_asks`, on `motion:motion:propose`: each
  `support` and `end-support` action is about a circle the motion's
  circle may decide about (`motion.decides`); a `support` is on sound
  terms (`circle_person.support_flaw`), judged against the motion's
  deadline, the first day it could carry, and names no active member,
  since a member acts by their seats; an `end-support` names a support
  mandate that holds on the deadline (`circle_person.support_unheld`).
- `membership_motion.supports`, on `circle-person:support:grant`: the
  cited motion carries a `support` of the circle, person, role,
  organisation and day the write grants, and the person is no active
  member. `membership_motion.ends_support`, on `circle-person:support:end`:
  the cited motion carries an `end-support` of the circle, person and
  role the write ends. That the terms are sound on the verdict date, and
  the mandate stands as the entry says, is core's to judge
  (`circle_person.supports`, `unsupports`).

Each reason names the circle, the role and the days, and never the
person. A passing motion's close carries each out as it carries a seat
(`server/handlers/carried.ts`), an effect in the close's transaction
citing it, which the notary allows since `017-follows.sql` registers
both to follow `motion:motion:close` (`cella.lets_follow`). Its test is
the e2e scenario `support` (`cella test e2e support`): coordination's
passing motion, as its close, grants a person contact support as Tools'
lead, an effect citing the close, and she holds what a tenure of it
would, by its mandates' scopes, and no seat, until the day it ends; a
later motion's close ends it the same way, and from its verdict, or
past its end, she holds nothing; support for an active
member, in the assembly or past 30 days, and an end of none held, are
refused at the proposal.

## Circles

What a passing motion does to members and seats: the seats it gives
and ends, the circles it makes and amends, and the founding. Who may
vote on a motion and whether it passes are the motion feat's, its roll
counted by core's seats and whether each counts ([the
roll](../../feats/motion/index.md#the-roll)); this graft reads the roll
to draw it and does not compute it (`006-seats.sql`, `008-governance.sql`,
`011-active.sql` and `015-application.sql` to `016-founding.sql`, and in
the shell `membership-motion/circles`, `server/api/circles.ts` and
`client/api/views/circles.ts`).

### Founding

An org is founded once, by the log's first entry, the founding
(`found`, `membership-motion:scope:found`), which a founder signs
from a device it enrols. It lives here because it is what this graft
joins: the founders' memberships, the assembly they sit in, and the
founding motion by which they decide.

It takes the founding's terms: the legal form the org chose
([legal forms](../../../../_corpus/doc/forms.md)), by its id; the
template its founding motion started from, if any, as the motion
feat's generator names it (`template`: its version, parameters and
hash, [templates](../../feats/motion/index.md#templates)), whose
parameters name that same form, which `founds` holds; the founding
motion's id, the year's first; where the founding came from;
the founders, each by their address and name with the one device they
sign with, its key, algorithm and label, and the shares they hold; the
root, the one assembly, by the id, display name and purpose its
founders set and the procedure it decides by; and what the founding
motion decides, in the founders' words: its title, its text, its
actions, each a policy as the founders kept, edited or struck a
default of the form, one kept taking it and one edited taking none,
those taking one in the form's order, and each founder's stance.
It writes them in one write, the log's first entry, by calling each
slice's own part of a founding inside it, as an application runs the
motion feat's proposal: core's circle's, which writes the root with
each founder seated in it ([circle](../../core/feats/circle/index.md#founding));
person's, the founders as persons with their devices, each owned by the
root ([person](../../core/feats/person/index.md#founding)); policy's, the
first policies as the actions carry them, adopted by the founding
motion, an action taking a default it does not read as refused, the
procedure the root decides by among them
([policy](../../core/feats/policy/index.md#founding)), each granting
what it grants by core's circle-policy, so the root holds the form's
mandates from the founding day
([circle-policy](../../core/grafts/circle-policy/index.md#founding));
membership's,
the founders as members ([membership](../../feats/membership/index.md#founding));
and motion's, the founding motion with the founders' stances, closed and
carried that day ([motion](../../feats/motion/index.md#founding)).
Each part is that slice's code and SQL, never this graft's, so writes
stay home; its entry logs each part's payload under the slice's name
(`parts`), and its fold hands each to that slice's fold
([folds](#folds)). A part is never a write of its own: settled alone,
whatever the log holds, its slice's guard refuses it, saying to found
the org through `membership-motion:scope:found`, so nothing a part
writes comes in past the refusals of `founds`. The proposer of the founding motion is the founder
who signs the founding. A founding naming no founding motion is refused
before any part runs, its policies being adopted by it, and so is one
whose motion carries an action of any kind but a policy, a circle
made beside the root, an amendment of the root's procedure alone or an
install, as the template the founders started from makes them, which a
motion after the founding carries instead; the org's particulars come
in that way too ([the org's particulars](../../core/feats/circle/index.md#the-orgs-particulars)).
A state table refuses rows written outside a write
([the notary](../../core/notary/index.md#bound)), so a founding is a
write like any other, judged by its guard, `founds`, and every later
write by the guards its policies set.

What a founding must carry is not yet ruled. The operator's ruling of
1 November 2026 makes it one first entry, allowed on an empty log
alone, that brings in the founders, the root circle, its procedure and
the first policies from the chosen form, and leaves what it must carry
to be worked out. So the rest of what it carries, the founders as
persons with their devices and memberships, their seats, the founding
motion and its stances, and what `founds` holds it to, is the building
lane's reading of that ruling, not a ruling, as the legal sources of
[legal forms](../../../../_corpus/doc/forms.md) are.

A fresh scope is founded from its terms alone (`tools/seed/founding.mjs`):
its founders, the assembly `ag`, and a founding motion they consent
to, taking every default of the form, signed by the first founder's
device; the seed writes no row of it. An org is founded from a template
the same way, its founding motion carrying the template's actions as
generated (`templated`, `_e2e/templates.test.ts` founding each of the
eight); and the founding page builds its terms by this graft's
`chosen`, from the template's parameters, the actions its founders
struck and the wordings they edited, a policy edited taking no default,
and the founders with their devices, the assembly deciding by consent
until the template amends it and its founding motion the year's first,
which every founder consents to; `template` answers the template the
generator makes of the parameters, on the form's defaults and the
build's catalogue; and its slice serves the founding page by `founds`,
the choices the generator takes, the template, the founder who signs
and the founding ([the founding
page](../../core/shells/web/index.md#the-founding-page)). An org adopts
a template later by one motion of its root circle, the motion feat's
expansion of it against the org's state ([adopting
later](../../feats/motion/index.md#templates)), which this graft's
`propose` takes as any proposal, its requirements fixing the procedure
and its `template` kept as given; its close carries each action as an
effect citing the motion, so the motion's page reads the adoption as
one grouped change (`_e2e/adopted.test.ts`, on Lanterne). `cella seed` founds a mock org
from its fixture instead, signed by the first device in force it
enrols, and that founding carries the state the mock org held before
its log, which the fixture's loader writes inside the write
(`tools/seed/found.mjs`), as an import whose author and date are
unknown, so each record it carries has the founding as its origin
entry, the founder who signed it as who brought it in
([imports](../../core/notary/index.md#imports)): Lanterne's founding
motion, the assembly of 1 March 2021, and everything since. Its entry
keeps the form, where the founding came from, how many rows of each
kind and the rows themselves. Books come in after the founding, by the
import feat's imports under the importer's mandates
([import](../../feats/import/index.md#after-the-founding)).

The e2e scenario `founding` founds a fresh scope as a SCOP SARL in
France by three founders from its terms, one clause the founders
edited adopted as they worded it and taking no default, whose next
write passes the guards its policies set, and whose log folds into a
fresh database row for row; it refuses, each leaving the log empty, a
founding with no procedure for its root, by policy's part, one naming
no founding motion, one whose action takes a default it does not read
as, naming the default, one whose motion a founder cast no stance on,
and a second founding, each on the one database it then founds, so a
log a refused founding left gaps behind still folds row for row. A
founding's terms seat every founder in the root, so none
founds a founder seated nowhere, which `founds` refuses of a founding
carrying state, as `_tests/conformance.test.ts` holds. `notarised`
finds Lanterne's seed founded as entry 1.

| Action | Label | Atomic | Why |
|---|---|---|---|
| `found`, from `cella seed` | ordered, `first` | all or nothing | an org is founded once, as the log's first entry, before any policy grants a power |

The founding, the graft's own command, takes a list of items and
answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, what was refused, each item by its place with its reason
and fix, and the entry that logged it. Its label in
`shared/models/commands.ts` declares `atomic` `true`. An org is founded
once, so a call holds one founding, the entry it always was, and a call
of several founds none, each refused by its place with "Call with one
founding." before anything is signed. Its api names it
`foundScope`, its verb and the entity it writes, which the seed calls
with one item. The graft's other writes carry the motion and membership
feats' commands, and are called as those feats' are. Its reads of what
motions ask of members and of whom a motion's discussion names take the
ids they read and answer one value for each, in their order.

### Schema of the roll

`membership_motion`, its circles' part:

- `membership_motion.seating`: the seats motions give and end: an
  admission's, in the root circle, a plain member with no role, and those the
  `seat` and `unseat` actions name, kinds this graft registers by
  `motion.register_carries` (`circle`, `member`, `role`, none for a plain seat), carried out by `circle:seat:add` and `:remove`, which it registers by `motion.register_cite` with their power, `seat-member`. The `seat-role` and `unseat-role` actions, which it registers too (`circle`, `role`), seat a role in another circle, so whoever holds it sits there, and end that seat, carried out by core's `circle:role:seat` and `:unseat` with the same power; they are no row of `seating`, which is people's seats. The `circle` action, which this graft registers too (`id`, `name`, `purpose`), creates a circle, carried out by core's `circle:circle:create` with its power, `create-circle`; a later `seat` of the same motion may name it. The `amend-circle` action, which it registers too (`circle`, and any of `name`, `purpose` and `procedure`), changes a circle, carried out by core's `circle:circle:amend` with its power, `amend-circle`, its guard judging it at the proposal and again as it is written ([circle](../../core/feats/circle/index.md#powers)); one giving a `procedure` whose policy carries an `until` is refused, naming the day it lapses, since a circle's procedure never lapses ([motion](../../feats/motion/index.md#guards-of-the-circles)); one giving `features` is refused, naming `arrange-features`. The motion is `circle:circle:amend`'s whole authority: the op holds no power of its own and binds no end, the policy of the procedure its guard reads among them, so `tools/guarded.mjs` lists it apart, in `unpowered`, with why ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). The `arrange-features` action, which it registers too (`circle`, the root, and `features`, a listing of the org's layout, every menu item, `feature.collection`, under a group), arranges the org's layout, carried out by core's `circle:circle:arrange` with its power, `arrange-features`; the `show-group` action (`circle`, `group`, by its id, and `shown`, `yes` or `no`) shows a group of the layout in a circle or stops, carried out by core's `circle:circle:show`, and the `hide-item` action (`circle`, `item`, a menu item, and `hidden`, `yes` or `no`) hides a menu item in a circle or stops, display alone, carried out by core's `circle:circle:hide-item`, and the `enable-feature` action (`circle`, `feature`, and `enabled`, `yes` or `no`) enables a feature in a circle or stops, its own setting apart from what it shows, carried out by core's `circle:circle:enable`, each with the same power, one row an action. `membership_motion.arrange_asks` judges all four at the proposal: that the motion's circle holds the power over the circle (`circle.arranges`), itself among them, naming the circle that does (`circle.arranger`) where it does not; that the layout is sound (`circle.listing_flaw`) or the row is (`circle.row_flaw`, `circle.item_flaw`, `circle.enable_flaw`), `yes` or `no`, and changes what the circle shows or enables. A motion carries each once: one arranging the org's features twice, or setting one row twice, is refused, since its second action could only be forgone. Its close holds every circle its actions name (core's `hold`) before its submit takes the log's head, as a write of one of them at once holds it, so the two never deadlock; a row that is so by the close is forgone, the motion passing. `membership_motion.arranges`, `.shows`, `.hides` and `.enables` judge each again as it is written, that the cited motion carries it so and its circle holds the power still, and core's `circle.arranged`, `circle.showed`, `circle.hid` and `circle.enabled_as` that it is sound and stands as its entry says ([features](../../core/feats/circle/index.md#features)). The `install-feat` action, which it registers too (`feats`, feats and categories separated by commas), installs them in the org, carried out by core's `circle:circle:install` with its power, `install-feats`, over the root; `membership_motion.install_asks` judges it at the proposal, that the motion's circle holds the power over the root and the names are sound and install a feat available (`circle.install_flaw`), once a motion, and `membership_motion.installs` again as it is written, that the cited motion carries those names and its circle holds the power over the root still (`membership_motion.install_root_flaw`; [installing](../../core/feats/circle/index.md#installing)). The `retire-feat` action, which it registers too (`feats`), retires them, carried out by core's `circle:circle:retire` with the same power over the root; `membership_motion.retire_asks` judges it at the proposal, that the motion's circle holds the power over the root and the names are sound and retire a feat installed (`circle.retire_flaw`), once a motion, and `membership_motion.retires` again as it is written, as an install's are. The `role` and `amend-role` actions, which it registers too (`circle`, `id`, `name`, `duty`, `holders`; and `role` with any of `name`, `duty` and `holders`), make and change a role, carried out by core's `circle:role:make` and `:amend` with the same power, an `amend-role` giving `holders` as none lifting the role's cap and one leaving it out keeping it; a later `seat` of the same motion may name a role an earlier `role` action makes.
- `membership_motion.replaced` (`server/drivers/pg/019-replaced.sql`): what each
  change a closed motion carried out replaced: one row for the first
  settled entry of core's `circle:circle:amend`, `:arrange`, `:show`,
  `:hide-item`, `:enable` or `circle:role:amend` that names the motion,
  by its `op`, the circle or role it changed (`subject`) and the group,
  item or feature it set or none (`what`), with the value it replaced
  as its entry says (`was`). It is a link table ([link
  tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its
  rows hang off the motion and are no records of their own, so it keeps
  no circle of its own and declares its end, `motion =
  motion.motion.id`, and a row reads where its motion reads, by core's
  policy `ends`. `carried` writes each change by core's write builder
  (`amending`, `arranging`, `showing`, `hiding`, `enabling`,
  `remaking`), extended to keep its row inside the change's own state
  from the payload its entry logs (`membership_motion.keep_replaced`),
  and its fold keeps the same from the entry ([folds](#folds)); a
  change refused and forgone rolls its row back with it. Every write of
  core's circles it carries out, a circle's, a role's, a seat's or the
  layout's, is called as a list of one, the atomic its label declares
  ([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)),
  since a close's effects write one item at a time.

A roll fixed at the proposal is closer to a ballot list than one read at
the close, and a member seated or admitted later does not vote on it.
Lanterne's m-2026-012 is the assembly's: its roll is the ten members seated
in `ag`, and not Inès, whose admission it decides. m-2026-011,
coordination's, counts its five. Inès, invited and employed, sits in
Web, and votes on Web's motions by its procedure as any seat there does;
she is on no roll of the assembly's.

### Guards of the roll

- `membership_motion.circle_asks`, on `motion:motion:propose`: a seat
  given or ended is the motion of a circle that may decide about it,
  never itself but for the assembly (`motion.decides`), and names for a
  role of that circle, or as a plain seat, a person whose seat counts
  there (`circle_person.counts`); or a seat held. Only the assembly's
  seats ask an active membership: elsewhere a seat goes to any person
  whom membership has not suspended or let go, so Inès, employed and
  invited, is seated in Brand by a motion of another circle, and a
  motion seating her in the assembly is refused at its proposal, the
  reason naming her membership, invited, as what bars it. A seat names a circle there is, or one an earlier `circle` action of the
  same motion creates. Which circle admits, suspends and lets
  members go is no rule of this graft's: it is the one holding the
  collective mandate for it, the motion feat's guard `empowers`, and in
  Lanterne that is the assembly alone.
- `membership_motion.role_asks`, on `motion:motion:propose`: a role
  seated in a circle or unseated is the motion of a circle that may
  decide who sits there (`motion.decides`), and its terms pass
  `membership_motion.role_terms`, which judges them again as the seat is
  written: the circle is one there is, or one an earlier `circle`
  action of the same motion creates; the role is one there is, and not
  the circle's own, whose holders sit there by their tenures; it sits
  in the circle once; and an unseat names a seat the role holds there.
  Each refusal names the role and the circle and what would fix it:
  another circle, or ending the seat that runs first.
- `membership_motion.seats_role`, on `circle:role:seat`: the seat is a
  role's membership the write added from the verdict date, which the
  cited motion gives, on the terms `role_terms` judges, the seat itself
  aside. `unseats_role`, on `:unseat`: the role's seat ended on the
  verdict date, and the cited motion ends it.
- `membership_motion.seats`, on `circle:seat:add`: the
  seat is one the cited motion gives (`seating`), to a person whose seat
  counts there (`circle_person.counts`), from the verdict date, where they held no such seat. `unseats`, on
  `:remove`: the seat ended on the verdict date, and the cited motion
  ends it. `membership_motion.creates`, on `circle:circle:create`: the
  circle the write made is one the cited motion creates, by its id, name
  and purpose, the payload names the bundle in force on the verdict date
  (`circle.bundle`), and it carries the circle's own copies of it, one of
  each of its mandates (`circle.copies`). A slice may register guards on core's actions,
  as on its feats'.
- `membership_motion.puts`, on `membership:member:apply`: the
  application put the motion to admit the applicant in its own write:
  the motion its payload names asks only to admit them, with the shares
  they pledge, by the procedure its requirements fix, and passes every check a
  proposal does but the seat, each run here over it: `motion.proposes`,
  `balloted` and `decides_by`, `motion.empowers` (its circle holds
  the collective mandate to admit), `motion.requires` (it is
  decided as its requirements fix), `membership_motion.asks` (someone
  invited, a whole number of shares) and the motion feat's `motion.fixed` (its roll). No seat is
  asked of the applicant, whose legal mandate or mandate over their own puts it, so `motion.sits` is not run; an
  application that puts no motion, as the membership feat's `applying`
  alone does not, is refused. This graft lists the application in
  `motion.puts` by `motion.register_put`, so every guard judging what a
  motion asks covers it too, as `account-motion`'s capital terms do.
- `membership_motion.founds`, on `membership-motion:scope:found`, the log's
  first entry, its check `first`: the log is empty, so an org is founded
  once; the form the founding names is one cella offers (`policy.form`),
  and its policies take that form's defaults and no other form's, at
  least one of them. Once the founding's state is written, the org can
  decide: there is one assembly; it decides by a procedure a policy
  in force there makes, which its founding motion adopted, never only a
  procedure every scope starts with. The founding names its founding
  motion by its id, which is no personal data, and that motion is the
  root's, closed, carried by the procedure it names as the roll counts
  it, and the one that adopted every policy taking a default of the
  form. Its founders are the members whose membership began by the day
  it closed: each sits in the root with a vote that day, a seat
  counting then (`circle_person.sits_in`) and, where the procedure names
  the roles that vote, holding one; and each has a stance on the
  motion, so its founders decided it. The signer is one of them, with a
  vote on the verdict date. A founding with no procedure for its root,
  naming no motion or one that fails any of these, or leaving a founder
  unseated, is refused, saying which condition fails and what would fix
  it, and leaves the log empty.

### Handlers of the roll

- `propose` (confluent), replacing the motion feat's in the shell: the
  motion feat's `proposing`, by the procedure its requirements fix
  (`motion.required`) whatever the proposal names, which fixes its roll, in
  one transaction under one verdict; the guards of each slice judge it
  (`motion.proposes`, `motion.sits`, `asks`, `motion.fixed`, `motion.requires`,
  and the guard of each action's kind). Every proposal
  goes through it: the New motion form, `put`, and on a circle's page
  what the motion feat proposes about its powers, read by its
  `about` and made by its `putting`, and on a mandate's page its
  change or its revocation, read by its `revised`.
- `close` (ordered), replacing the motion feat's in the shell: the
  motion feat's `closing`, which counts its roll, in one transaction under one
  verdict; the guards of each slice judge it (`motion.closes`, `motion.sits`,
  `motion.counted_roll`). What it passed, its admissions among them,
  `carried` writes in the same transaction.
- `carried(motion)`: in the transaction of a passing motion's close, after
  its `submit`, carries out its other actions in the order proposed, those
  that run alone, its own and of the option it chose, never another
  option's (`motion.actions`' `runs`, [options](../../feats/motion/index.md#options)), each
  an effect citing the close and the action's number (`cella.follow`),
  its actor the member who closed it, judged by its guards: an
  admission, the membership feat's `admitting` with core's `seating`,
  a refused seat refusing it; a suspension, a reinstatement or an exclusion
  (the membership feat's `suspendMember`, `reinstateMember` and
  `excludeMember`, each called with its one item),
  a circle created (core's `create`), a seat given or ended (core's
  `add` and `remove`), a role seated in a circle or unseated (core's
  `seatRole` and `unseatRole`), a policy
  adopted or ended, a mandate's with it (the motion feat's circles' `adopt` and
  `end`, which extend the motion feat's, each called with one item), whose request names the
  motion's action, `n`, so the writes that react to an adoption, a rule's
  terms, read the policy it is. A refused one is rolled back to its
  savepoint and forgone, and leaves the motion passed and that action
  undone, as its outcome says; the close commits with every effect,
  settled or forgone, or not at all. The slice runs it as its reaction to `motion:motion:close`.
  What reacts to an admission, the subscription, is an effect citing
  it that the admission requires: refused, under the statutes' minimum
  or into a closed month, it forgoes the admission and its seat with it,
  each recorded with its reason, and the close and the motion's other
  effects stand ([required
  effects](../../core/notary/index.md#required-effects)).
- `apply` (confluent), an employee's application over their own
  (`apply-membership`, `{scope: holder}`), from their own page: in one transaction under one
  verdict, the membership feat's `applying`, which invites them, the
  motion feat's `proposing` of their admission to the assembly, by the
  procedure its requirements fix and a secret ballot, titled as `put` titles one, which fixes its roll.
  It submits the application's op, `membership:member:apply`, with the
  application and the proposal in its payload; the guards judge it
  (`membership.applies`, employment-membership's `serves`, `puts`, and
  account-motion's `subscribes`, which refuses shares under the
  statutes' minimum before anything is written). The
  assembly must rule on it as on any motion: the close admits them, and
  the subscription follows. Its request names the shares, so the
  candidacy employment-membership opens after it pledges them.
- `put`: what a member's or a circle's page proposes, through this
  graft's `propose`, to the circle that decides it, titled with what it decides: a membership to the assembly,
  a seat to the circle `motion.decider` finds holding `seat-member`, or the assembly. Admitting, suspending or ending a
  membership, and giving or ending a seat, elect or remove a person, so
  `put` names a secret ballot for each.

### Shell of the roll

Adds to a motion's page its roll: each person by name,
their latest stance received before the cutoff, whether the close counted them, the outcome
`motion.passes` computes by the motion's procedure, how
many of those counted took part against its quorum, and the acting member's own
stance, read by receipt for them. On the roll and open, the stance form
offers the method's stances, starts at their latest and posts the motion
feat's `vote` only for a change; closed, it shows the stance that
counted; off the roll, it says so; and to the list, the
turnout and each motion's state: open, passed or rejected, as `passes`
reads the stances the close froze, in SQL. The outcome, the turnout and
the state are read through `tally`. On a secret ballot the roll lists who
may vote and whom the close counted, never a stance; the outcome and the
turnout read sealed until the close, on the page and in the list; and
the acting member still sees and changes their own. With it comes the board
motions open as, grouped by state;
dragging an open motion into Passed or Rejected is the close, posted
as its button posts it, the database deciding which column it lands in
(`decides`), so an open motion's menu offers Close, never a state to
move it to, and a refused close leaves the card open. On a motion's page, the
outcome sits in its Overview, the roll and the stance form in its
Stances tab; the writes a close carried out show as what followed it
in the outcome its post returns, and from then on in the motion feat's
list of the close's effects on its Overview, an admission and the
subscription it requires among them: a subscription refused at the
close shows forgone with its reason, under the admission it forgoes,
itself forgone with its own, which names the refusal it follows.

Under the outcome on its Overview, a panel, and again on its Effects, it fills
the motion's diff slot for the kinds it carries out whose change reads
as one (`changes`, read with the roll): an `arrange-features` as the
org's layout drawn as its tree, marked added, moved or reordered and
those dropped struck through; a `show-group`, a `hide-item` or an
`enable-feature` as the row it sets, from `yes` or `no` to the other; an `amend-circle` or an `amend-role`
as each term it changes, from the value it replaces to the new. While
the motion is open it compares with the values in force; once closed,
with what its effect replaced (`was`), as this graft kept it as the
effect was written (`membership_motion.replaced`), read where its motion
reads, never through the log; and where no
effect of it stands, as a forgone one, it shows the new value alone.

In the acting person's inbox, each open motion whose roll they are on,
their seat counting, that they have given no stance on, by its deadline, linking to
its Stances tab.

On a person's page, Propose…: admitting someone invited, with their
shares, suspending an active member, reinstating a suspended one or
excluding a member, put to the
assembly, and the open motions about them; on a person's own page, where they hold `apply-membership` over their
own (`eligible`, by `circle_person.may`), with no membership or only invited and no motion open to admit them,
Apply to join…: the shares they pledge and the motion's deadline, two
weeks on, and reasons, posted to `apply`. On a circle's page,
Appoint…: seating a member in it, in one of its roles or as a plain
member, or ending a seat held there, put to the circle that decides it;
the motion feat's Propose…, whose write this graft serves; and its
Settings tab ([circle](../../core/feats/circle/index.md#shell)), the
circle's terms read with the procedures in force on the day
(`membership_motion.procedures`) and the circle that decides an
amendment, and its roles, each with the circle that decides about it,
and on the assembly's those every working circle has,
a term's edit, as it commits, opening the dialog proposing an
`amend-role` motion of that one term. Below the roles, Add a role…
opens a dialog composing a new role whole (`Compose`, [settings](../../core/libs/ui/index.md#settings)):
its name, its duty and its cap, with no id, which the proposal
takes from its name ([circle](../../core/feats/circle/index.md#commands)), proposed to the deciding circle as one
`role` motion carrying them all, its title "Make the Editor role in
Web"; the guard judges it, and a refusal stays in the dialog, saying
why. Each dialog posts to `propose` as the New form does. The e2e
scenario `roles` proposes a new role there by its name alone, sees it
made under the id taken from it, and lifts a role's cap. On a
mandate's page, the motion feat's Change… and Revoke…, whose write,
`put`, it serves too.

Each of its forms that writes is a create or a setting, so its
extensions declare no `intends` ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)):
Propose…, Apply to join… and Appoint… each propose a motion the server
numbers, and a stance is a vote its receipt numbers, whose outcome and
turnout `motion.passes` and `tally` count in SQL, so each shows once it
settles, as a New form does; a close is the motion feat's own command,
which its page predicts; and a value edited on a circle's Settings tab,
the Organization page, a features or a rules page shows at once through
the kit's settings as it commits, the change it proposes joining the
dialog.

It serves Settings' Organization page, `/settings/organization`
([settings](../../core/libs/ui/index.md#settings)): the org's particulars
in force, read from core's row (`circle.particulars()`) with the
procedure protecting the policy they are, Quebec's QST number among
them only where the jurisdiction record names Quebec or the org holds
one; the assembly, which alone adopts them; and the scope's address and
timezone, which a host sets.
No write of anyone's saves a particular, so a value's edit, as it
commits, joins the changes to propose to the assembly (below). It
words the particulars again as the founding words them,
every value changed in place of the one in force and the rest as
they stand, the logo among them, which no field of the page types,
as one `policy` action: a `rule` replacing the
particulars in force, with the protection they had. The guard judges
it as it judges any proposal, so a SIREN that is not nine digits is
refused in the dialog before anything is proposed. The e2e scenario
`organization` changes Lanterne's seat there, light and dark.

It serves each circle's features page, `/settings/features/<id>`
([the circle's shell](../../core/feats/circle/index.md#shell)), a page of one
circle, which the circle's Settings tab links to (`featuring`): whether
the circle is the root; its features spelt as a listing
(`circle.features`); every feature the org installed
(`circle.installed`); the layout's groups, each by id and name with its
menu items in order, the groups the circle shows and the menu items it
hides; the features a circle may enable and those it enables; whether the reader holds `arrange-features` over the circle by a
seat (`circle_person.may`), and otherwise the circle whose motion
changes them (`circle.arranger`), the circle itself where it holds the
power over itself, with why the reader's own write changes nothing. The
root's page arranges the org's layout by dragging, every menu item
under a group, none at the top level, a group renamed by its name, a
feature waiting in the default group drawn as its feat's items, and
those left out not in the menu; a holder's drop saves at once, posted to the
page's `arrange`, core's `circle:feature:arrange`. Any other circle's
page lists the layout's groups, each with a switch showing it, and
under each its menu items, each with a switch on where the circle shows
it, waiting while the group is not shown; a holder's turn saves at once,
posted to the page's `show`, core's `circle:group:show`, or `hide`,
core's `circle:item:hide`. Every circle's page, the root's among
them, lists below each feature a circle may enable (`circle.judged`)
with a switch on where the circle enables it (`circle.enabled_feature`),
its own setting apart from what it shows; a holder's turn saves at
once, posted to the page's `enable`, core's `circle:feature:enable`.
How to use either is an icon's tooltip,
and no page has a Save button. Anyone else's change joins the changes
to propose to the circle that changes it, proposed as an
`arrange-features`, a `show-group`, a `hide-item` or an
`enable-feature` action, so the
guard judges it there before anything is proposed. The e2e scenario
`features` has Léa show a group in Web by Web's own motion, Yusuf, its
lead, hide a menu item and the group at once, and Camille rename a group
of the layout by the assembly's, light and dark; `amend` judges the
arrangements' and the rows' refusals, the assembly's layout and
coordination showing a group for Hiring; `layout` finds two circles
showing a menu item in the same group and order, one hiding it dropping
it there only, and a renamed group keeping each circle's choice.

It serves each circle's rules page, `/settings/rules/<id>`
([settings](../../core/feats/circle/index.md#settings)), a page of one circle,
which the circle's Settings tab links to beside its features: each
setting core circle registers, `on` or `off`, with the value in force
for the circle (`circle.setting_of`) and whether the circle set it, the
assembly did, or it is the default. No write of anyone's saves one, so
a change joins the changes to propose to the circle that decides, each
proposed as one `policy` action: a `rule` marking
the setting and its value, and the circle where the circle that decides
is the assembly, replacing the rule that set the circle's value where
one stands. The circle that decides is the circle itself where it holds
`adopt-policy`, else the assembly. The e2e scenario `reactions` turns
reactions off for Web there.

On each of these pages it serves `basket`, the write the changes to
propose post ([settings](../../core/libs/ui/index.md#settings)): one motion
of the circle that decides them, its title, deadline and proposal as
the dialog gives them, carrying every change gathered across the
settings pages, each named by its page, the circle the page is of and
its setting, with its value (`forms.basket`). It turns each into the
action its page proposes and never takes an action the client names:
the org's particulars, all those changed, as one `rule` replacing
them; the org's layout as one `arrange-features` of the root, a
circle's group switched as a `show-group`, its menu item shown as a
`hide-item` and a feature enabled as an `enable-feature`; a circle's settings as a `rule` each. Its command is
`motion:motion:propose`, judged by the same guards as any proposal, a
change of one kind refused as that page's own proposal is. The e2e
scenario `basket` gathers changes to the particulars and to a circle's
settings on two pages and proposes them as one motion of the assembly.

Each form it mounts declares its fields beside its reader, in
`server/api/forms.ts` and `server/api/circles.ts`, and a command's
flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a proposal from a member's page its `kind`, one of
admit, suspend, reinstate and exclude, and `shares` (a number); from a
circle's its `kind`, seat or unseat, `member`, `role` and `seat`; an
application its `shares`, required; each with its motion's `deadline`
(a date), required, and `body`. The particulars and a circle's
settings read `circle` and `title`, required, the motion's own, and
each value typed, a family, `arg.*`; the changes to propose read
`changes`, the list as JSON, `circle` and `title`, each required. A
features page reads `features`, or a group, an item or a feature with
its switch, `shown`, `hidden` or `enabled`, `yes` or `no`; the New
motion form motion's `forms.proposed`, a motion about a circle or a
mandate motion's `circles.concerning`, and a close none, its record
the motion. So each command's help lists them, and a flag or a field
none declares is refused before anything is signed.
