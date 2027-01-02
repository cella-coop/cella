+++
title = "Policy"
updated = 2027-01-02
+++

The register of policies (`@cella/org-policy`): every binding sentence a
circle adopted by motion, a mandate, a rule or a procedure, with the
motion that adopted it, the days it applies and the default it takes, and
the legal forms cella offers with their default policies and their
legal mandates
([policies](../../../../../_corpus/doc/architecture/policies.md)). A core
feat: it knows no other feat, core's circles among them, and every feat
and graft reads it. What joins it to the circles is core's graft
[circle-policy](../../grafts/circle-policy/index.md).

## SQL

`server/drivers/pg/001-policy.sql` makes the schema `policy`:

- `policy.form`: a legal form in a region, as cella offers it, by its
  id (`scop-sarl-fr`), its label (`SCOP SARL`) and its region (`France`)
  ([legal forms](../../../../../_corpus/doc/forms.md)).
- `policy.default`: a default policy of a form, `scop-sarl-fr:ordinary`,
  in the form's order: its kind, its legal wording and its friendly one,
  their hash as `policy.offered_hash` makes it, the procedure that alone changes
  it, if any, the law it states, by its article or section (`source`), or none where
  it is cella's practice, and the day a coop lawyer reviewed it
  (`reviewed`), empty until one has. Each form's own migration offers its
  defaults, `server/drivers/pg/002-scop-sarl-fr.sql` the SCOP SARL's,
  `server/drivers/pg/004-cta-es.sql` the Spanish cooperativa de
  trabajo asociado's, `server/drivers/pg/005-worker-coop-ca.sql`
  California's worker cooperative corporation's,
  `server/drivers/pg/007-society-gb.sql` Great Britain's co-operative
  society's and `server/drivers/pg/008-worker-coop-qc.sql` Quebec's
  worker cooperative's. A default no law prescribes that a form offers
  as a mandate marks no grantee, "Those the org grants it to hold
  {power: keep-devices}, …", an open default, a name this page coins
  (`policy.open(kind, legal)`): the policy taking it names whom it is
  granted to, a role, a circle's members or every circle's, before the
  same words, until an org template carries it ([every power from a
  mandate](../../../../../_corpus/doc/architecture/commands.md#every-power-from-a-mandate)).
- `policy.legal`: a legal mandate of a form, a power the law prescribes,
  by its id (`scop-sarl-fr:withdraw-membership`): its grantee, `person`,
  every person the org knows, `root`, the members of its root circle,
  or `every`, the members of every circle; its power, its scope, always
  `holder` and never null, a check keeping it so, since a legal mandate
  opens no one else's rows; perhaps a limit in the minor units of its currency, what it lets its holder do
  (`says`) and the law it states, by its article (`source`); the day it
  is in force from (`from`, the start unless it says), perhaps the
  `until` the law fixed, and the row it supersedes (`supersedes`). Every
  org of the form holds it from its founding while the law stands, and
  no motion adopts, replaces or ends it: the law changing is cella
  changing, a release appending a row that supersedes the old one from
  its `from`, never editing it, and a law repealed with no successor is
  a row superseding it that grants nothing (its power null). Each form's
  migration enacts its own, `scop-sarl-fr` `withdraw-membership`,
  `erase-own-data`, `keep-profile` and `post-approved` to `person` and
  `apply-membership` to every circle's members, each scoped to its
  holder ([legal forms](../../../../../_corpus/doc/forms.md)).
- `policy.offering`: every wording each default was offered with, by the
  day it is in force from (`since`), with its kind, its hash and the
  procedure protecting it; the newest is the default as it reads. A
  default's first wording is in force from the start, `-infinity`, and
  one offered anew from the day `policy.offer`'s last argument, `since`,
  says, after its newest. The forms, their defaults, their offerings
  and their legal mandates are registries (`cella.lets_registry`): a release's migrations write
  them and no founding carries them, so a log folds into them as the
  release it is migrated to offers them
  ([folds](../../../../../_corpus/doc/architecture/commands.md#folds)).
- `policy.policy`: a policy, named by the action that adopted it, its
  motion and its number there (`m-2026-013/1`); its circle, its kind
  (`mandate`, `rule` or `procedure`), the BLAKE3 of its wordings
  (`policy.hash`), the day it was adopted, the day it applies from, the
  day it ends, if any, after the day it applies where its adoption sets
  it, since it binds until the day before it ends (`policy.in_force`),
  or the day a motion ends or replaces it, which may be that day, the
  policy it replaces, and the action that ended
  it (`ended_by`, `m-2026-020/1`), if a motion did; and, for a protected
  policy, the procedure by which alone it is replaced or ended
  (`protected`), by its name, as the motion feat names it, since the
  register knows no feat. Which motion that lets change it is the motion
  feat's guard ([protected policies](../../../feats/motion/index.md#protected-policies));
  and the default policy it takes, if any (`takes`), worded and protected
  as that default read when it was adopted.
- `policy.wording`: its legal wording, which binds, each value marked
  once as `{name: value}`, and its friendly wording, if any, which never
  binds and marks none.
- `policy.value`: each value the legal wording marks, in the order it
  reads: its name, its type (`amount` in the minor units of its
  currency, `share` in percent, `day`, `number`, `role`, `power` or
  `text`), as written and typed, an amount's currency (`currency`),
  written `€` for the euro or as a code `cella.currency` holds, `3 000
  EUR`, and parsed by its exponent, a decimal past it refused, and
  which way is stricter (`stricter`, `more` or `less`), where its
  mark says so after a bar, `{account_minimum: 20 | more is stricter}`.

Its functions:

- `policy.marks(legal)` and `policy.typed(name, literal)`: the values a
  wording marks, which way each says is stricter, and each one's type and
  value from how it is written: a role or a power by its name, and the
  org's SIREN and capital (`particulars_siren`, `particulars_capital`)
  text by theirs, as its papers print them, digits or an amount though
  they are ([the org's particulars](../circle/index.md#the-orgs-particulars)).
- `policy.flaw(legal, friendly)`: what is wrong with the wordings, or
  null: a legal wording says something, marks each value once and with a
  value, holds no brace that is not a mark, and says which way is
  stricter as `more is stricter` or `less is stricter`, if at all; a
  friendly one marks none. `policy.flaw(kind, legal, friendly)` adds the
  kind's: a text, a role or a power says no way is stricter, and each
  value of a rule that is an amount, a share, a day or a number says
  which way is.
- `policy.sentence(legal)`: the wording as it reads, each mark replaced
  by its value as written, without its direction.
- `policy.says(id)`: a policy's sentence as it reads; it runs with its
  owner's rights, and no role may call it. Who may read a policy is the
  circles' to say, which the register knows nothing of, so a guard
  quotes it in the reason it refuses, and a reader reads it, through
  core's graft joining the circles to the register,
  `circle_policy.says(id)`, which quotes a wording only where the
  structure's reading would: in a write's transaction, where every guard
  runs, to a member of the scope, and to anyone signed in while the
  org publishes its register; anyone else reads null
  ([circle-policy](../../grafts/circle-policy/index.md#schema)).
- `policy.hash(legal, friendly)`: what a motion adopts, the BLAKE3 of the
  two as a JSON array, the friendly wording trimmed and an empty one
  none, as `policy.wording` keeps it. It is the one canonical form:
  `policy.adopt`, `policy.offer` and `policy.takes_flaw` hash only
  through it, and `policy.offered_hash(kind, legal, friendly)`, what a
  default keeps: for an open default, the hash of its wording from its
  power on (`policy.predicate(legal)`, from the mark `{power:`), so a
  policy naming any grantee before the same words takes it, so a policy hashes as the wordings it keeps, and one that
  takes a default with its friendly wording padded or left empty stands
  `taken`, never `updated`.
- `policy.in_force(circle, day)`: a circle's policies applying on a day.
- `policy.adopt(circle, kind, legal, friendly, motion, n, applies, until,
  replaces, protected, takes)`: a write, inside the write of the action
  that adopts the policy; `protected`, the procedure that alone changes
  it, and `takes`, the default it takes, may be left out. It refuses a
  wording flawed for its kind, a policy adopted already, an end not after
  the day it applies, so the register keeps no policy that is never in
  force, a replacement of
  a policy not in force in that circle and kind, a default it does not
  read and is not protected as (`policy.takes_flaw`), and a default a
  policy in force there takes already, unless this one replaces it or
  the default is open, which a policy takes for each grantee it names
  (SQLSTATE `09000`); keeps the policy, its wordings and its values; and
  ends the policy it replaces the day it applies.
- `policy.end(ref, by_motion, by_n)`: the other write, inside the write of
  the action that ends the policy: it ends on the verdict date, by that
  action. It refuses a policy not in force on the verdict date.
- `policy.offer(form, key, kind, legal, friendly, protected, source)`:
  offers a default of a form, from the form's migration: a new one after
  the form's others, or the same one on a new wording, as a later release
  of cella ships it, which changes no policy and is reviewed anew where
  its wording, kind, protection or source changed. It keeps every
  wording a default was offered with, each with the day it was offered,
  the newest in force from then. It refuses a wording
  flawed for its kind. Only a migration calls it.
- `policy.takes_flaw(takes, kind, legal, friendly, protected)`: what keeps
  a policy from taking a default, or null: the default is offered, and
  the policy is of its kind, hashes as its wordings in force on the
  verdict date do, or, for an open default, its wording from its power
  on does, and is protected as they are, so a fold judges an
  adoption by the wording it took when it was carried. It reads no
  wording, so a guard may call it, as the motion feat's do.
- `policy.standing(circle, day)`: where each default of every form the
  circle took any default of stands on a day, in the form's order: `taken`
  by a policy in force as it reads, an open default by the same
  comparison; `updated`, taken as it read before cella changed it; `left`, its last policy ended, by the motion's action
  that replaced it with one taking none or that ended it (`left_by`), on
  `left_on`; `lapsed`, its last policy ended by its own until, on
  `left_on`, with no `left_by`; or `not taken`.
- `policy.left_by(motion)`: the defaults a motion's actions left, each
  with the policy that took it and the action that left it.
- `policy.enact(form, key, grantee, power, scope, says, source[, from,
  until, supersedes, limit, currency])`: enacts a legal mandate of a
  form, from the form's migration, and returns its id; it refuses a row
  superseding one of another form, one superseded already, or one from
  a day not after the row it supersedes (SQLSTATE `09000`). Only a
  migration calls it.
- `policy.founded()`: the org's legal form, that of the defaults its
  policies take, null before a founding; `policy.law(day)`: the legal
  mandates of that form in force on a day, from that day or before, not
  past their `until`, superseded by no row from that day or before, a
  repeal none. Core's graft joining the circles to the register reads
  it for them (`circle_policy.law`,
  [circle-policy](../../grafts/circle-policy/index.md#schema)).

`policy.adopt` and `policy.end` run with their owner's rights, and only
the app role may call them.

The app role and the guards role, `cella_guards`, may select the
policies and their values, and only the app the wordings; the app role
reads only what the structure's reading lets it: a member of the scope
reads the whole register, and anyone else signed in all of it while
the org publishes its register by a rule of the assembly, and none
of it otherwise
([circle](../circle/index.md#who-reads-the-structure)): core's graft
joining the circles to the register, circle-policy, puts its tables
under row-level security, enabled and forced, in its
`002-register.sql`, since the register knows no circle. The
app reads the forms, their defaults and their legal mandates whole,
registries every reader reads, the guards role the legal mandates too, the guards role every column of a default but its wordings. A
slice's SQL that reads `policy.wording` is refused by `cella check
feats`: a guard reads a policy's values from its own columns, never its
sentence, which it may only quote, by `circle_policy.says`.

## Founding

An org's first policies come in with its founding, the log's first
entry ([founding](../../../grafts/membership-motion/index.md#founding)),
and policy publishes its part of it: `found` (`policy:policy:found`)
adopts them, each as the founding motion's action carries it, by the
action's number there: of its kind, worded, friendly and protected as
the action holds them, the founders' terms as they struck or edited
them, applying from that day and ending never, those taking a default
in the form's order, as an adoption adopts what its action carries.
An action that takes a
default of the org's legal form (`policy.default`) names it, and is
refused where it does not read as that default reads on the founding
day (`policy.takes_flaw`, by its wording in force then,
`policy.offering`), naming the default, as an adoption taking one
worded or protected otherwise is; a clause the founders edited takes
none. The procedure the root circle decides by is among them: the
founding names it, and `found` refuses one whose policies make no
procedure of that name, a procedure policy marking it
(`{procedure: consent}`). It is policy's own code and SQL, each policy
adopted by `policy.adopt` and folded by policy's own fold,
`policy.fold_founded`; the founding's write runs its state and logs its
payload inside its own, as an application runs the motion feat's
proposal, and the founding's fold calls policy's, so the notary spans
policy's schema as it settles. `found` is a part of the founding's
write (`membership-motion:scope:found`) and never a write of its own:
settled alone, its guard, `policy.founds`, refuses it, whatever the
log holds, saying it is a part of the founding and to found the org
through `membership-motion:scope:found`, so no first policy is adopted
but by the founding motion its other parts carry and under its guard.
Inside the founding's write, a founding being the log's first entry,
its state reads the log empty before it writes, and refuses a log that
holds one. What a
founding policy makes beyond the register, a procedure or a
mandate, is the slices' that read its kind, as for any policy adopted:
the motion feat's procedures, and what circle-policy copies to the root
([circle-policy](../../grafts/circle-policy/index.md#founding)).

Its request, `{ circle, form, motion, procedure, defaults: [{ n, takes,
kind, legal, friendly, protected }] }`, each item's terms the action's
own and its `takes` left out where it takes no default, is public
([V. Evolution](../../../../../_corpus/doc/architecture/axioms.md#v-evolution)):
the founding composes it, so it only expands, fingerprinted member by
member in `apps/org/public.json`. It refuses, each naming what it read
and what would fix it: a log that holds an entry; a founding naming no
policy; a form cella offers no default of; an action's number that is
not after the one before it; a default taken that is no default of the
founding's form, naming the form and the policy; a default taken
twice; a default taken before the one before it in the form's order;
an action taking a default it does not read as, naming the action, the
default and what `policy.takes_flaw` found; and a root's procedure
none of its policies makes.

| Action | Label | Atomic | Why |
|---|---|---|---|
| `found`, from the founding | ordered, `first` | all or nothing | the first policies, once, in the log's first entry, before any policy grants a power |

## Folds

The register changes only by `policy.adopt` and `policy.end`, which
the motion feat's handlers call and its folds again
(`server/drivers/pg/003-folds.sql`, [folds](../../../../../_corpus/doc/architecture/commands.md#folds)); policy's own
folds of `motion:policy:adopt` and `motion:policy:end` check, after
them, that the register holds the policy the entry adopted with its
hash, or ended on the day it says. Its one command is its part of a
founding, `policy:policy:found` (`policy.fold_founded`,
`server/drivers/pg/006-found.sql`), which adopts each policy its entry
carries under `policies` by `policy.adopt`, on its terms, from the
entry's day, and refuses where the register holds it under another id
or hash than the entry's; the founding's own fold calls it. Every
other change of the register is a passed motion's to carry out.

Its evolve (`shared/models/evolve.ts`: `event`, `evolve`, `carried`,
`replay`) makes the register from its domain events as these folds
leave it. `registered` is a policy an adopting motion's entry carries
for policy: its circle, kind, wordings, hash, the day it was adopted,
the entry's, the day it applies, the day it ends where its adoption
sets one, the policy it replaces, its protecting procedure and the
default it takes; its values are read from its legal wording as
`policy.marks` and `policy.typed` read them, an amount by its
currency's exponent, which the caller hands `replay`. A replacement
ends the policy it replaces the day it applies. `ended` is a policy an
ending motion's entry ends, on the day the entry says, by its action.
Evolve reads what an entry carries by policy's own keys, through what
the caller hands it (`Carries`), so it names no other feat's op: the
shell reads an adoption's terms from the action of the motion that
carried it, as the motion feat's evolve holds it, and an end's from its
entry; a founding's policies, `founded`, it reads from its own part of
the entry, under `policies`, each `registered` from the entry's day.
It refuses a policy adopted twice, one ending on or before the
day it applies, a replacement of no policy of its circle and kind in
force that day or of one replaced already, and an end of a policy not
in force on its day, as `policy.adopt` and `policy.end` refuse them. It
replays a log from the policies, wordings and values its founding
carried, each event upcast from the version its entry was written at
to the latest: `registered` and `ended` are each at v1, registered by
`cella.lets_version` in the motion feat's `014-folds.sql`, whose folds
make them, and `registered` on `policy:policy:found` in policy's own
`006-found.sql`, and fingerprinted in `apps/org/events.json` ([domain events
over
time](../../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)).
Every e2e scenario folded holds it equal to `policy.policy`,
`policy.wording` and `policy.value`, row for row, every column, a hash
as hex and a value as JSON ([replay
equality](../../../../../_corpus/doc/architecture/getting-there.md#replay-equality));
`policy.form` and `policy.default` are its migrations', which no entry
writes.

## TypeScript

Its package, `@cella/org-policy`, sits at its own folder, beside this doc, and is laid out as every feat's is
([laid out](../../../../../_corpus/doc/architecture/package.md#laid-out)):
its types, `Policy`, `Adopting`, `Default`, `Standing` and the rest,
`kinds` and its evolve in `shared/models/`, its `.`; every statement it runs on the
register in its pg driver, `server/drivers/pg/policy.ts`; and its
`./api`, `server/api/`, those of them a motion's handler, a graft or
the shell calls by name, and its slice, which marks
`policy:policy:found` public and which the shell mounts. Its one
handler, `server/handlers/found.ts`, is its part of a founding, which
reaches the database only through its `Founding` port, `server/ports/`,
bound to the pg driver `server/drivers/pg/found.ts`; every other write
is a motion's, which adopts and ends a policy in its transaction.

- `kinds` (`.`): the kinds, as the New motion form offers them. The
  rest are `./api`'s.
- `adopting(tx, policy)`: `policy.adopt` in a write's transaction, as
  the motion feat's `adopt` calls it; returns the policy's id.
- `ending(tx, policy, motion, n)`: `policy.end` in a write's
  transaction, as the motion feat's `end` calls it; returns the day it
  ends.
- `sentences(db, ids)`: the legal wording of each policy named, as it
  reads, by its id, as circle-policy gives a mandate's page its sentence.
- `inForce(db, circle)`: a circle's policies in force today, each with
  its sentence as it reads, its wordings, its values, its days and the
  procedure that alone changes it, if any, the default it takes, if
  any, and whether cella has changed that default since (`outdated`).
- `inOrder(db, circle, day)`: a circle's policies in force on a day, in
  their order, each with its kind and its sentence as it reads: each
  where the first policy of its line reads, the policy it replaces, the
  one that replaced, and so on back, by the motion and the action that
  adopted that one, so a replacement takes its place; as the document
  feat generates the statutes.
- `register(db)`: every policy, newest first.
- `defaults(db)`: every default the register offers, form by form in its
  order, each with its form in words, its sentence as it reads, its source
  and the day it was reviewed, as the New motion form offers them.
- `forms(db)`: each legal form the register offers, by its id, label and
  region; `offered(db, form)`: the form's defaults in its order, by
  their keys, kinds, wordings and protection, as the motion feat's
  template generator takes them for the founding page.
- `standing(db, circle, day?)`: `policy.standing`, today unless a day is
  named; `departures(db, circle, day?)`, the defaults among them the
  circle left, let lapse or never took, as its page lists them and the
  statutes read them.
- `leftBy(db, motion)`: `policy.left_by`, as a motion's page lists them.
- `against(db, state)`: each way the register a folded scope holds
  differs from the one its log evolved to, as replay equality reads it.
- `found(items, deps)` (ordered, `first`, `atomic: true`): its part of
  a founding, a call of one, all or nothing, as the founding is. Its
  write, `founding`, whose state and payload the founding's write runs
  inside its own, reads the log empty, a log holding an entry refused;
  loads the form's defaults in its order, each as its wording in force
  on the verdict date reads; decides each action's number ascending,
  each default taken one of the form, in its order and read as it
  (`policy.takes_flaw`), and the root's procedure among them by a
  procedure policy's marks (`marked`); and appends each on its action's
  terms by `policy.adopt`, reading the id and the hash it keeps. It submits `{
  policies: [{ policy, circle, kind, legal, friendly, motion, n,
  applies, protected, takes, hash }] }`, under `policies`, so the
  founding's payload carries it beside the other slices' parts.

## Calls

Policy declares one command, its part of a founding, `found`, which
takes a list of items and answers `Called`, all or nothing as its label
declares; every other write of the register is a motion's handlers',
calling its writes in their transaction. Its read by motion,
`leftBy`, takes the motions it reads and answers the defaults each left,
in their order, in one query for the call, as motion's page reads them
for every motion together; `sentences` takes the policies it words. Its
reads of a circle's register, `inForce`, `inOrder`, `standing` and
`departures`, take the circle as their scope, as circle's `kept` takes
its collection. It is held by `tools/calls.mjs` ([plural
calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Tests

Every slice test migrates the app's core, and the motion feat's
`_tests/policy.test.ts` tests the register beside the feat's guards;
`tools/_tests/policy.test.mjs`, that a guard reading a wording is
refused; the e2e scenario `policy`, an adoption on Lanterne; and
`forms`, Lanterne's SCOP SARL defaults taken, left by motion and
updated by cella. Its own, run by `cella test slice policy`:
`_tests/evolve.test.ts` adopts, replaces and ends policies through
`policy.adopt` and `policy.end`, as the motion feat's folds do,
replays their entries by evolve and finds the same policies, wordings
and values, row for row, a protected policy's replacement and an
amount, a share, a day and a role among them; it holds that evolve
refuses what `policy.adopt` and `policy.end` refuse, and that replay
starts from what the founding carried. `_tests/found.test.ts` refuses
`found` settled alone on an empty log, leaving it empty; founds an
empty scope's policies through a wrapping write, as the founding's
write runs it, each on its action's terms, those kept taking their
default as it reads, one the founders edited taking none, the root's
procedure among them; refuses a policy taking what is no default of
the founding's form, naming the form and the policy, one taken twice,
one out of the form's order, one worded or protected otherwise than
the default it takes, naming it, and a root's procedure none of its
policies makes, each leaving the log empty; refuses it on a log that holds an entry, by its guard
and, run inside another write, by its state, each leaving no row; and
folds the founding's entry into a register with none, and replays it
by evolve, row for row. `_tests/conformance.test.ts`
replays a fixture log holding each of its domain events at every
version through its upcaster chain (`cella test conformance policy`),
and lists its one guard, `policy.founds`, `sqlOnly` in its pg driver's
`rules.ts`, since it reads no term at all, refusing policy's part of
a founding settled alone; policy declares no rule, since what else it refuses,
`policy.adopt` and `policy.end` raise as a passed motion carries them
out
([conformance](../../../../../_corpus/doc/architecture/record-changes.md#conformance)).
