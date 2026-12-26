+++
title = "Person"
updated = 2027-01-01
+++

Everyone the org knows, by the address they sign with, and their
devices. A person is who someone is, whatever they hold: their name, how
to reach them and the keys that sign their writes. People are org's
core, as circles are ([people are
core](../../../../../_corpus/doc/architecture/feats.md#people-are-core)):
`apps/org/core/feats/person` is a core feat of org's core with SQL, a shell
slice and actions of its own, and every feat and graft may reference
its schema, `person`, as it references `circle`. What a person holds is
the feats': a membership is `membership`'s, an employment is
`employment`'s and a contact the org keeps is `contact`'s, each a feat
whose rows name a core person, as a feat's rows name a circle. Nothing
can be signed without a person, and no feat is needed for one.

## Why core

Members and workers are one person seen two ways. Inès is hired before she
is invited; Paul was a member and a worker and left as both. Every feat
then comes to name people: a comment's author, a mention, a task's
assignee, an expense's claimant. Kept as a node, the person was readable
only by its children, and every other feat reached a person through a
graft with membership. Here the person is core, and every feat reads it
as it reads circles: membership and employment are feats of the app,
each reading the person and their devices, neither knowing the other,
and the graft joining them is the app's (`apps/org/grafts/employment-membership`).
A person's roles are derived. They are a member if they hold a
membership and a worker if they hold an employment, and a person may hold
both, either or, as a contact, neither. Core knows no feat: what a
membership or an employment is, who holds a right by them, and what
bars a seat of theirs, is registered by those feats. Who may act is
core's, beside the seats, the tenures and the people: whether a seat
counts, the authority every read asks and the guard on every power are
core's graft joining the people to the circles
([who may act](../../grafts/circle-person/index.md#who-may-act)), and a
motion's roll is counted by it, so membership keeps the shares, the
capital, the joining and the leaving, and no authority.

```mermaid
flowchart BT
  person["core/feats/person: people, devices, the keyring, the inbox"]
  membership["feats/membership"]
  employment["feats/employment"]
  contact["feats/contact"]
  graft["grafts/employment-membership"]
  membership --> person
  employment --> person
  contact --> person
  graft --> membership
  graft --> employment
```

## Entities

| Entity | Fields | Notes |
|---|---|---|
| person | `address`, `kind`, `name`, `email?`, `phone?`, `discloses` | the address is the person's for good, the pseudonym every entry names them by; `kind` is `person`, or `agent` for an AI that acts for an operator; `discloses` is whether they opted their own figures into open books' disclosure rule, off by default |
| device | `key`, `alg`, `address`, `label`, `enrolled`, `enrolled_by?`, `revoked?` | `key`, the public key, is the device's id; `alg`, `ed25519` or `p256`, is the algorithm the write that enrolled it named, a key that is not that algorithm's refused; `address` is the person's |
| guardian | `address`, `guardian`, `share_commitment` | who holds a share of the person's recovery secret; not built |
| recovery | `address`, `new_key`, `shares[]`, `opened` | a recovery in progress; not built |

A person comes in through a feat's write: an invitation
(`membership`), a hire (`employment`) or a person contact (`contact`)
names them by address and makes them a person if no one holds it yet
(`entering`, in the feat's own transaction), a contact with the email
and phone it gives. Someone already known keeps their name and details,
so a worker invited to join, or a member who is a client's contact, is
the same person, not a second one.

Device keys are Ed25519, generated on the device with WebCrypto, or
P-256, the algorithm a TPM, the Secure Enclave or a passkey holds, each
device's line naming its algorithm and the notary verifying both alike
([signatures](../../../../../_corpus/doc/signatures.md#a-devices-algorithm));
the private key never leaves the device. A person enrols either, by
one of their current keys of either algorithm, and the enrolment names the
key's algorithm, `alg`, one naming none refused with what it lacks;
a first device, a browser's, is Ed25519, and what enrols it names it
so. The notary verifies each signature by the algorithm its device's
line names, never by its key's length. A key is enrolled, and a device
signs a new write, only in an algorithm the scope accepts on the
write's verdict date, `cella.accepting(alg)` saying why where it does
not, and a device enrolled before its algorithm's last day keeps every
entry it signed valid after it
([signatures](../../../../../_corpus/doc/signatures.md#the-algorithms-a-scope-accepts)). The devices are the keyring that checks every
signature, so every reader reads them, signed in or not, by a policy
declared shared (`'shared: why'`), beside core's
row-level policy, which reads every other person record by its circle
([reading](../circle/index.md#reading)). The scope's own key, at the root, is Ed25519
too: the notary signs receipts and log entries with it, read from a file
only the database superuser can read, and every thousand entries it
signs the chain's head in ML-DSA-65 beside Ed25519
([signatures](../../../../../_corpus/doc/signatures.md#a-signed-head)).
Every signed artifact names its binding (the parent, a sequence, its
audience) and each signed type is domain-separated, so a signature on one
thing never verifies another.

## Agents

An agent, an AI, is a person of kind `agent`
([agents](../../../../../_corpus/doc/architecture/agents.md)): an address
every entry it makes names, a name, and its own keys, devices as anyone's,
which the keyring checks as it checks a person's. Its kind is set as it
comes in and never changes, so a person never becomes an agent, nor an
agent a person. It acts under its own address and holds what its seats and
the rights every person holds give it, as anyone does; what bounds it
beyond that is its operator, a person, a role or a circle, which core's
graft joining the circles to the people keeps, since a role and a circle
are the circles' ([agents](../../grafts/circle-person/index.md#agents)),
and it writes only under its agent's mandate, which that graft keeps
too ([the agent's mandate](../../grafts/circle-person/index.md#the-agents-mandate)).
Whoever answers for an agent's operator enrols its device, by core's
graft's `circle-person:device:enrol`, which calls `enrolling` and whose
entry `person.fold_enrolling` folds, and revokes it, by
`circle-person:device:unenrol`, which calls `revoking` and whose entry
`person.fold_revoke` folds ([the agent's
device](../../grafts/circle-person/index.md#the-agents-device)). Whoever
would answer for its operator brings it in, by core's graft's
`circle-person:agent:add`, which calls `entering` with its kind and its
owning circle and whose fold calls `person.fold_agent` ([bringing an
agent in](../../grafts/circle-person/index.md#bringing-an-agent-in)).

## Devices

```mermaid
stateDiagram-v2
  direction LR
  [*] --> enrolled: enrol (signed by a current key), a hire, an invitation taken up or recover
  enrolled --> revoked: revoke
```

A person's first device comes with what brings them in. A hire enrols
the worker's at once, so they sign their own time from their first day.
An invitation is taken up by its link: the invitee's browser makes their
first device, which signs the acceptance that enrols it. Either way the
first device names
no device that enrolled it, and so do the devices of people the seed
loads from before the log. Each later device is enrolled by one of the
person's current keys, a browser's or a terminal's alike: a terminal's key, made
in its operating system's keystore by `cella device enrol`, is enrolled
by the link and pairing code the terminal prints, as a new browser's
is by its sign-in page's, and revoked from another device, as any is
([the cli](../../shells/cli/index.md#commands)). A person who has lost every device recovers from
their guardians' shares, which enrols a new key under the same address;
recovery is not built.

## Founding

An org's founders come in with its founding, the log's first entry
([founding](../../../grafts/membership-motion/index.md#founding)), and
person publishes its part of it: `found` (`person:person:found`)
writes the founders as persons, each by their address and name, with
the one device each signs with, enrolled on the founding day by no
device, under the key, algorithm and label the founding gives. It is
person's own code and SQL, folded by its own fold, `person.fold_founders`;
the founding's write runs its state and logs its payload inside its
own, as an application runs the motion feat's proposal, and the
founding's fold calls person's, so the notary spans person's schema as
it settles. `found` is a part of the founding's write
(`membership-motion:scope:found`) and never a write of its own: settled
alone, its guard, `person.founds`, refuses it, whatever the log holds,
saying it is a part of the founding and to found the org through
`membership-motion:scope:found`, so no founder enrols a device but with
the founding's other parts and under its guard, and no scope opens that
can never be founded. Inside the founding's write, a founding being the
log's first entry, its state reads the log empty before it writes, and
refuses a log that holds one. The founders are the only people a write
brings in with no one there to invite them; everyone after is invited,
hired or added as a contact.

Its request, `{ founders: [{ address, name, key, alg, label }] }`, is
public ([V. Evolution](../../../../../_corpus/doc/architecture/axioms.md#v-evolution)):
the founding composes it, so it only expands, fingerprinted member by
member in `apps/org/public.json`.

`_tests/found.test.ts` (`cella test slice person`) refuses `found`
settled alone on an empty log, leaving it empty and enrolling no
device; founds an empty scope's people and devices through a wrapping
write, as the founding's write runs it, signed by the device it enrols
for the first founder, which the keyring finds; refuses it on a log
that holds an entry, by its guard and, run inside another write, by its
state, each leaving no row; refuses a founder named twice; and folds
the founding's entry into a fresh scope, and replays it by evolve, row
for row.

## Commands

| Action | Label | Why |
|---|---|---|
| `POST /api/person/profile` | confluent | a person's own fields |
| `POST /api/person/disclose` | confluent | a person's own setting, the latest standing |
| `POST /api/person/forget` | ordered | erasure wins over every update |
| `POST /api/person/enrol` | ordered | a stolen key must not enrol a device that survives its own revocation |
| `POST /api/person/revoke` | ordered | ordered against that device's writes |
| `found`, from the founding | ordered, `first` | the founders, once, in the log's first entry |

- **profile** sets a person's name, email or phone: their own by right,
  another's only by a mandate that covers it.
- **disclose** sets whether the person's own figures follow [open
  books](../circle/index.md#open-books)' disclosure rule though they
  stand outside the electorate of the motion that adopted it: an
  employee or a trial member without a vote, a volunteer, a contractor
  or a member who joined since it was adopted keeps each feat's floor
  on their own figures however the
  rule loosens it, unless they opt in. Only the person makes it, never a
  mandate, a motion or a role for them. It is off by default, and its
  entry carries the flag and no figure.
- **forget** erases a person's contact details: their own by right,
  another's only by a mandate that covers it.
- **enrol** adds a device, signed by a current key of the same person. It
  is ordered against revoke: enrol-then-revoke and revoke-then-enrol must
  not end differently, and without an order a stolen key could plant a
  device the revocation does not reach. Enrolment is rare and cheap to
  order.
- **revoke** ends a device. It is ordered against that device's writes: a
  write signed by the key and received before the revocation stands; one
  received after is refused. A person revokes a device from another of
  their devices: the keyring reads the write's own state, so a device
  revoking itself is no longer current when the notary checks it.
- **found** writes the founders as persons with their first devices,
  inside the founding ([founding](#founding)).
- **recover** enrols a key from a threshold of guardian shares, with the
  secret split by cella's secret app. It is ordered because two recoveries,
  or a recovery and a revocation, must not both stand. Not built, so
  not declared: `POST /api/person/recover` comes with the guardians, and
  with the power it needs and the mandate that grants it.

Each command takes a list of items and answers one shape, `Called`:
the values of the items that applied, each refused item by its place
with its reason and fix, and the entry that logged the call, none where
nothing applied ([plural calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)). Each but `found` declares on its label that
a call of several stands item by item, `atomic: false`: a person's
fields, a disclosure, an erasure, an enrolment and a revocation are each their own,
so one refused keeps none of the others from standing, and a device
whose revocation is refused never holds back the others the person
revokes with it. `found` declares `atomic: true`: its founders stand
or fall together, as the founding does. A call of one is the entry it
always was. Person is
held by `tools/calls.mjs`, so `feat-check` refuses a command of it
whose api function takes one item or answers one write's outcome.

Each form declares its fields beside its reader, in
`server/api/slice.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../../_corpus/doc/architecture/shells.md#rest)): a person's
page's profile its `name`; the Account settings' profile `name`,
`email` and `phone`, those it changed alone; a disclosure its
`discloses`, required, `yes` or `no`, from the Account settings for the
acting person and from the people collection for the person its record
names, or the actor where it names none; an enrolment its `key` and its `alg`,
`ed25519` or `p256`, each required, and `label`; a revocation its `key`, required; and a
forgetting none, its record the person, each a text. So `cella person
profile --help` and `cella person disclose --help` list them, and a flag or a field none declares is
refused before anything is signed. Person is held by `tools/forms.mjs`.

Erasing all of one's own personal data, once one has left the org, is
every person's right, `erase-own-data`, taken as a membership's write
(`membership:member:erase`); no one erases another, and no motion decides
it. A worker who was never a member is not erased yet.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| profile | `keep-profile`, every person's right: their own | everyone |
| disclose | `keep-profile`, every person's right: their own figures alone | everyone, for their own figures |
| forget | `keep-profile`, every person's right: their own contact details | everyone |
| enrol | `keep-devices`, every person's right: their own current key | everyone, for their own devices |
| revoke | `keep-devices`, every person's right: their own key; `revoke-key` for anyone else's, not built | Julien, for a lost device reported by phone |
| found | none: its check is `first`, the log's first entry, before any policy grants a power | the founders, before the log |
| recover | not built, and not declared until it is: the guardians' threshold, with the power it needs and the mandate that grants it | a threshold the assembly sets |

`003-powers.sql` registers each action's power, so none is allowed by
omission, but `found`'s, whose label declares the check `first` in its
place, as the founding's does: the five a person takes on what is their own need a power
every person's right grants ([rights](../circle/index.md#rights)),
checked by core's guard on every power (`circle_person.empowered`).
Each but revoke registers whose record it concerns (`circle.lets_own`,
circle-person's `008-own.sql`): profile and disclose the person the payload names,
forget the subject its erasure names, enrol the address the device is
for. Core's guard on the power judges it, a right or a mandate scoped
`holder` covering only the actor's own, so a mandate over a circle's
records may keep another person's profile or contact details.
Disclose is the person's consent, which no power gives, and whose key
enrol adds is identity, not a power, so each one's own guard still
refuses anyone else, whatever mandate grants `keep-profile` or
`keep-devices`; revoke's payload names only a device key, so its guard
checks the device is the actor's.

## Schema

`person` (`server/drivers/pg/`):

- `person.person`, one row per address, with its kind, `person` or
  `agent`, the name, the optional email and phone, and `discloses`,
  `boolean NOT NULL DEFAULT false`: whether the person opted in, by
  `disclose`, so open books' disclosure rule binds their own figures
  though they stood outside the electorate of the motion that adopted it
  ([open books](../circle/index.md#open-books)). The app role may
  select, insert and update the name, contact details and `discloses`,
  never the kind; the guards role, `cella_guards`, may select.
- `person.device`, one row per device by its public key, with the
  algorithm it was enrolled in, a key not that algorithm's refused by a
  check, its address, label, the day it was enrolled, the device that signed its enrolment
  (none for a first device) and the day it was revoked. A trigger keeps a
  device's key, address and enrolment fixed and a revocation standing,
  raising SQLSTATE `09000`, and another, `person.accepted`, refuses a
  device enrolled in an algorithm the scope does not accept on the
  write's verdict date, with `cella.accepting`'s reason and fix, but in
  a fold, which replays an enrolment the log holds already. The app role may select, and holds no
  insert, update or delete on it: a device is enrolled and revoked only
  by person's own functions, `person.enrol_device(key, alg, address, label,
  enrolled, enrolled_by)` and `person.revoke_device(key, revoked)`, each
  running as its owner, declaring its audience and callable by the app
  role alone, which every enrolment and revocation calls, membership's
  and employment's first devices and an agent's among them, so no write
  plants a device by a row of its own
  ([trust](../../../../../_corpus/doc/trust.md#one-server)); the guards
  role may select.
- `person.rights`, who holds each right, one row a right with the
  function `(address, day) → boolean` that says whether an address is
  one of its people on a day: `person.known` for every person, which
  this core registers, and the active members and those employed, which
  `membership` and `employment` register by
  `person.register_right(name, fn, owner)`, so this core knows neither
  by name. `person.holds(actor, right, day)` asks it, calling the
  function by its schema and name with its arguments cast to the types
  it was registered with, so a function overloaded under its name runs
  the overload registered: only a person the org knows holds any
  right, and no one a right nobody registered.
  The app role and the guards role may select it; only the migrations
  register.

Every feat's and graft's SQL may read this schema, as it reads `circle`:
membership enrols the device an invitation's acceptance makes, and employment
the one a hire carries; a person contact's `person` is a foreign key into
`person.person`, and the contact feat's `contact.named` reads a person's
name, email and phone from it.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`person.rights` is a registry and names none. This core knows no
circle, so it names the column as text: core's graft joining the
circles to the people binds it to them, a foreign key and the assembly
by default, and puts the tables under the circles' row-level policies
([circle-person](../../grafts/circle-person/index.md)).

## Personal data

`004-personal.sql` registers in `cella.personal`, by the person's address:
the name, of class `profile`, and the email and phone, of class `contact`;
and each device's label, its holder's wording, of class `profile`.
The address itself is the pseudonym every entry names the person by,
commented not personal, and so is a device's. A write carrying any of them
marks it, so the log commits to it and the vault keeps it. The register of
the staff keeps a copy of a worker's name, of class `payroll`, which is
employment's. Erasing a person contact (`contact:contact:erase`) erases
their person's class `contact` with the contact's own data, and leaves
their name, of class `profile`. A person keeps no body, so core person
registers none: what the org writes about someone is their contact's
notes, a body registered personal under the contact
([personal bodies](../../libs/body/index.md#personal-bodies)), and a body core
person gains is registered personal by its address, as their name is.

## Guards

- `person.own_profile`, on `person:person:profile`: the profile is a
  person the org knows. Whose it is the op registers (`circle.lets_own`),
  and core's guard on `keep-profile` judges it, a right or a mandate
  scoped `holder` covering only the actor's own.
- `person.own_disclosure`, on `person:person:disclose`: the person the
  payload names is the actor (`cella.actor()`), so another person, and
  an agent under its own address whatever mandate it holds, is refused:
  `a person opts their own figures in or out of open books' disclosure
  rule alone. Sign in as the person whose figures they are: no mandate,
  motion or role opts in for them.` The op registers whose figures they
  are (`circle.lets_own`), yet this guard keeps refusing anyone else:
  opting in is the person's own consent, which no mandate, motion or
  role gives.
- `person.forgets`, on `person:person:forget`: the write erased someone's
  contact details, and nothing more. Whose they are the op registers
  (`circle.lets_own`), and core's guard on `keep-profile` judges it, a
  right or a mandate scoped `holder` covering only the actor's own.
- `person.verifies(actor, device, alg)`, the scope's keyring, registered
  in `cella.keyring`: the device is enrolled, under the actor's address,
  in the algorithm the write is signed in, an algorithm the scope
  accepts on the write's verdict date (`cella.accepting`), and not revoked. `cella.submit` calls it for every write, after checking the
  signature and before any guard, under the log's head lock.
- `person.enrols`, on `person:device:enrol`: the address is the actor's,
  whatever mandate grants `keep-devices`, since whose key it is is
  identity, not a power, and the device was enrolled by this write,
  naming the signing device (`cella.device()`) as `enrolled_by`. Whose
  address it is for the op registers too (`circle.lets_own`), and core's
  guard on `keep-devices` judges it first, a right or a mandate scoped
  `holder` covering only the actor's own.
- `person.revokes`, on `person:device:revoke`: the device is the actor's,
  and was revoked by this write.
- `person.founds`, on `person:person:found`: person's part of a founding
  is never settled alone, whatever the log holds: `person's part of a
  founding, the founders and their devices, is never a write of its own:
  it is written inside the founding's write, the log's first entry.
  Found the org through membership-motion:scope:found.`

Each guard's conditions are person's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order but `person.founds`, which reads no term at
all, refusing person's part of a founding settled alone, so it is
`sqlOnly`; the
keyring is no guard, and has none. That
the forget erases the class contact and restricts nothing compares JSON
as `jsonb`, which the builder has no term for, one JSON having many
texts: that rule is `sqlOnly`, its `WHEN` SQL's. Each guard says its
rule's words, its reason and its fix with the values it read, a device
by the first 16 characters of its key and never a person by their
address, so a refusal reads the same in the preview and from the
notary: `no device 3f9a0c1e2b4d5f60 is enrolled. Name a device the org
holds.` The driver, `server/drivers/pg/rules.ts`, lists each guard
person registers, five with the columns their rules read and
`person.founds` `sqlOnly` with why, and
`_tests/conformance.test.ts` (`cella test conformance person`) holds
each guard's `WHEN`s equal to its rules compiled and its `THEN`s to
their words, and refusing and allowing as `decide` does, in the same
words, over generated states
([conformance](../../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

Each action that writes the feat's schema says how its entry applies to
the state before it (`server/drivers/pg/007-folds.sql`, [folds](../../../../../_corpus/doc/architecture/commands.md#folds)), at version 1:

- `person:person:found` (`person.fold_founders`, `server/drivers/pg/008-found.sql`)
  inserts each founder its entry carries under `founders`, by their
  address and their name's commitment, then their device by its key,
  algorithm and label's commitment, on the entry's day, enrolled by no
  device. The founding's own fold calls it.
- `person:device:enrol` (`person.fold_enrol`) inserts the device by the
  key, address and label's commitment its entry carries, enrolled on the
  entry's day by the device it names as `by`; an entry that enrolled
  none, a key enrolled already, inserts none.
- `person:device:revoke` (`person.fold_revoke`), and core's graft's
  `circle-person:device:unenrol` of an agent's device, revoke the device
  on the entry's day, unless it was revoked already.
- `person:person:profile` (`person.fold_profile`) writes each field its
  entry names as its commitment.
- `person:person:disclose` (`person.fold_disclose`) sets the person's
  `discloses` to the flag its entry carries.
- `person:person:forget` (`person.fold_forget`) writes nothing: its
  erasure folds as the notary carried it out.
- `membership:member:invite` and `employment:worker:hire`
  (`person.fold_entering`, `person.fold_hire`) enter a person new to the
  scope by their name's commitment, an invitation's `name` or a hire's
  `entered`; one the scope knew already is left as they were.
- `contact:contact:add` (`person.fold_contact`) enters a person contact
  new to the scope, at the address its `values` name, by the
  commitments to their name, email and phone its `entered` carries; a
  company, or a person the scope knew already, carries none and enters
  no one.
- `person.fold_agent`, which core's graft's fold of
  `circle-person:agent:add` calls before it writes the agent's operator,
  enters the agent its `agent` names, of kind `agent`, in the owning
  circle its `circle` names, by its `name`'s commitment.
- `membership:member:accept` and `employment:worker:hire`
  (`person.fold_enrolling`) enrol a first device, and core's graft's
  `circle-person:device:enrol` an agent's device, by its key and its
  label's commitment, an acceptance's `device`, a hire's or an agent's
  `label`, on the entry's day, enrolled by no device.

Its evolve (`shared/models/evolve.ts`: `events`, `evolve`, `carried`,
`replay`) makes the people and their devices from their domain events
as these folds do: a person entered by a feat's write, new to the
scope, by their name's commitment and the email and phone it gave, not
disclosing; a first device that write enrolled, on the entry's day, by
no device; a profile setting the fields its entry names; a disclosure
setting whether open books' rule binds the person's own figures, which
`entered` never carries, since no one enters disclosing; a later device enrolled by
the device its entry names, and a device revoked once, on the entry's
day. What a feat's write brought of a person, the person it entered, the
first device it enrolled and the device it revoked, person's evolve reads
by person's own keys (`Hosts`): the shell that replays reads them from
the feat's payload, `entered`, `name`, `device`, `label` or `key`, and names the feats' ops, and
its evolve names none of them. Every personal value is the commitment the
log keeps, and evolve holds each commitment the fold applied, as
`cella.commitment` holds it; an erasure of a class about a person takes
those of its fields, their name and their devices' labels for
`profile`, their email and phone for `contact`, after every item of its
entry, as the notary carried it out. A person's and a device's owning
circle is circle-person's to set, the assembly's by its default, and no
graft evolves yet, so evolve leaves it out. It refuses a person or a
device made twice, a device enrolled by one that is not there, a key of
other than 32 bytes, a person left with no name and a revocation before
its enrolment, as the tables' keys and checks refuse them; a profile or
a disclosure of a person the scope does not know, and a revocation of a device revoked
already, change nothing, as their folds match no row. It replays a log
from the people and devices its founding carried, each event upcast
from the version its entry was written at, as the notary stamped it
(`$v`), to the latest before evolve sees it: `entered`, `profiled`,
`disclosed`, `revoked` and `erased` are each at v1 and `enrolled` at
v2, fingerprinted in `apps/org/events.json`; a founding's founders are
each `entered`, then their device `enrolled` by no device; person's own ops register theirs by
`cella.lets_version` in `007-folds.sql`, an invitation, an acceptance,
a hire and a person contact register `entered` and `enrolled` in their
own feat's SQL, since their folds make them, and `erased`, which a
replay makes from an erasure's `$erasure`, no op registers ([domain
events over
time](../../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)).
Every e2e
scenario folded holds it equal to `person.person` and `person.device`,
row for row, every column but each one's circle, a personal value as the
fold writes it and its commitments as the fold applied them ([replay
equality](../../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
Its handlers make their live writes by it too ([handlers](#handlers)),
held equal to the folds the same way.
`_tests/evolve.test.ts` (`cella test slice person`) folds a fixture log
by the SQL folds and replays it by evolve, a revoked device and two
erasures among its entries, and finds the same people, devices and
commitments; it holds a person opting in and out folded and replayed
alike, everyone off until they opt in; it holds that evolve refuses
what the tables' keys refuse, and that replay starts from what the
founding carried.

A person's page runs it too (`intended`), so its two writes show their
result at once while they are under way ([immediate
intent](../../../../../_corpus/doc/architecture/code.md#immediate-intent)): a
rename evolves the person by the profile its entry would log and, where
evolve sets the name, shows the one its form sends, since the log keeps
a personal value only as its commitment; a revocation evolves the
device its form names revoked on the day, and the page draws it
revoked, its revoke gone. An empty name, which the command leaves as
it was, and a device the person does not hold or revoked already, which
evolve passes over, predict none, so their answer shows once it
settles; a refusal, as another's profile or device, returns the page to
the person last read and says why. Account settings need no
prediction: each field is a setting, which holds the value it saves and
shows it at once through the kit. `_tests/intended.test.ts` holds
both writes shown and each that predicts none.

## Handlers

Each handler is a load, a decide, an evolve and an append
([handlers](../../../../../_corpus/doc/architecture/code.md#handlers)), as
expense's are; the guards and the keyring still judge the write as the
notary settles it, the authority. It loads the person or the devices
the command names and the verdict date, refuses in its guard's words
what the guard would refuse, reads the command as the domain event its
entry will be, each personal value a commitment the notary makes as it
settles, evolves it on what it loaded by person's evolve, decides by
person's rules over what evolve left, and appends it, each personal
value written as the command gives it and the log keeping its
commitment. A command naming a person or a device loads it as its actor
reads it, before the write's transaction, under every row-level policy
they read by, and reads the verdict date inside it; one the actor
cannot read is refused as one not there, in the same words, so a
refusal never tells that it exists. An enrolment, which names a new
device, and `entering` and `enrolling`, whose person is no reader yet,
load inside the write's transaction.

- `profile` (confluent): loads the person as the actor reads them, then
  again on the write's transaction; one the org does not know or the
  actor cannot read is refused as `person.own_profile` refuses them,
  and whose profile it is core's guard on `keep-profile` judges. Evolve sets the given fields, name, email or phone, a name taken
  away refused, and the append sets them; it submits `{ person, fields,
  values }`, each value marked personal, so the log keeps a commitment
  to it.
- `disclose` (confluent): another than the actor, an agent acting for
  them under its own address among them, is refused as
  `person.own_disclosure` refuses them, before anything is loaded; then
  it loads the person as the actor reads them, and again on the write's
  transaction. Evolve sets their `discloses` to the flag given, and the
  append sets it; it submits `{ person, discloses }`, the flag and no
  figure.
- `forget` (ordered): loads the person as the actor reads them; whose
  details they are core's guard on `keep-profile` judges.
  Evolve erases their contact details, their email and phone, from what
  it loaded, and the append writes
  nothing of its own: it submits `{ person, erasure }`, the erasure of
  the person's contact details, which the notary carries out as it
  settles.
- `enrolDevice` (ordered): loads the device the key names and the one
  that signed; a device for another address is refused as
  `person.enrols` refuses it, a key of other than 32 bytes in hex before
  anything is written, and a key enrolled already as the guard refuses
  it, but one this person enrolled from the same device on the same
  day, a retry, which writes nothing and answers no day. Evolve enrols
  the device on the verdict date, by the device that signed, and the
  append inserts it; it submits `{ address, key, label, by, enrolled }`,
  the label as its commitment and `by` the signing device. Enrolment
  stays ordered against revocation, so a stolen key enrols no device
  that outlives its revocation.
- `revokeDevice` (ordered): loads the device as the actor reads it;
  none, another person's or one revoked before today is refused as
  `person.revokes` refuses it, and one revoked today already is a
  retry, which writes nothing and answers no day. Evolve revokes it on
  the verdict date, and the append sets its `revoked` only where it is
  still current, so one another write revoked since its load is
  refused.
- `found` (ordered, `first`): its write, `founding` in `./api`, whose
  state and payload the founding's write runs inside its own, reads the
  log empty, a log holding an entry refused, and loads each founder's person and device on the write's
  transaction, an address or a key named twice or held already refused.
  Evolve enters each founder from none, by their name's commitment, and
  enrols their device on the verdict date by no device, a key not of its
  algorithm refused, and the append inserts each; it submits `{
  founders: [{ address, name, key, alg, label }] }`, each name and label
  marked personal, so the log keeps their commitments.
- `entering`, no write of its own: what an invitation, a hire or a
  person contact runs in its transaction to bring a person in, with the
  email and phone a contact gives, telling the feat whether the person
  is new, so its payload commits to what it gave only then. It loads
  the person; someone known already keeps their name and details, and
  someone new is evolved from none and inserted. Core's graft's
  `circle-person:agent:add` runs it too, to bring an agent in, naming
  its kind, `agent`, and its owning circle, which an invitation, a hire
  and a contact leave to their defaults, a person of the assembly's;
  the graft refuses an address someone holds already, person or agent.
- `enrolling`, no write of its own: what a hire or an invitation taken up
  runs in its transaction to enrol the person's first device, and an
  agent's operator's enrolment the agent's device, on the verdict date
  and by no device. It loads the device, refusing a key
  enrolled already and one of other than 32 bytes in hex, evolves it
  from none and inserts it.
- `revoking`, no write of its own: what an agent's operator's
  revocation runs in its transaction to revoke the agent's device on the
  verdict date. It loads the device, refusing one not enrolled for the
  address named or revoked already, evolves it revoked and updates it. A
  child changes the person's rows only through `entering`, `enrolling`
  and `revoking`.

Each command's function takes a list of items and maps its builder
over them, one write an item, which core's db runs as one call
(`call`, [db](../../libs/db/index.md)), and answers `Called`. Each is
named for its op as `tools/calls.mjs` names it: `profile`, `disclose`,
`forget`, `enrolDevice`, `revokeDevice` and `found`.

They reach the database only through the `People` port
(`server/ports/`, [ports and
drivers](../../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the actor's connection for a load and on the write's
transaction for the rest: `load` the person and the devices a command
names, as evolve holds them, as the connection reads them, `today` the
verdict date, `logged` how many entries the log holds, then
`profile` a person's given fields, `disclose` their flag, `enter` a
person new to the scope,
`enrol` a device and `revoke` one, each as evolve left it, and each
saying whether it changed a row. Its pg driver,
`server/drivers/pg/people.ts`, holds their SQL; the api binds each
handler to it, so `entering(tx, input)` and `enrolling(tx, input)`, as
a child calls them inside its own transaction, take no port.

Signing is the client's, `@cella/org-sign` in org's core.

## Code

Person is laid out ([laid
out](../../../../../_corpus/doc/architecture/package.md#laid-out)): its
package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`,
each file in its layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the person, their devices, the inbox's asks, its actions, its rules and its evolve; `./models` |
| `server/ports/` | interfaces | `People`, what its handlers need of storage |
| `server/handlers/` | handlers | `profile`, `disclose`, `forget`, `enrolDevice`, `revokeDevice` and `found`, each a command a call of items, `founding`, the founding's part, and `entering` and `enrolling`, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `People` port over `person.*`, its reads of `person.*`, its rules' guards and its replay equality |
| `server/api/` | api | its slice and analytical contract, each handler bound to the pg driver; `./api` |
| `client/components/` | components | `Account`, `Devices` and `Profile`, and the devices' columns |
| `client/api/` | bindings | the handle of its `people` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `peopleTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `inbox`, `people` and `devices` collections and a person's page, which the shell mounts by spec, and the Account settings beside them, `settings`; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Invariants

Core's person owns:

- a device belongs to one address, for good;
- an enrolment is signed by a key of that address that was current at its
  receipt, or by a recovery, a hire or an invitation taken up, which the
  device it enrols signs;
- a revoked key verifies nothing received after its revocation;
- the scope's thresholds are signed policy in the log, never a flag.

What it does not own: whether the person behind an address may act at all
(a suspended or exited member's keys still verify; the permission check
refuses them).

## Shell

The `people` collection in Organization: everyone the org knows, by name.
Each feat that holds what a person holds adds its chip, a badge column to filter and group by: Member,
the membership's status, and Worker, employed or left. The New form is the
feats': an invitation and a hire, each under its title. A person's
page has four tabs, which this core chooses and the feats and grafts
on a person fill ([record pages](../../libs/ui/index.md#components)): Overview,
laid out as `panels` with no body, where they stand as a member and as
a worker, the panels `membership` and `employment` add, and the
properties every slice adds; Membership, the
steps joining asks and what a member owns and decides; Work, their
employment, timesheets, payslips and records on file; and Authority,
their seats, every power they hold and by what, and their devices, with
the profile write in the header. A tab no slice fills, as Work in a
scope without employment, is not shown. Their tasks, expenses and every
other collection whose rows name them are jumps in Related, each
opening that collection filtered to them. The
`devices` collection, in Settings under Personal, lists every device,
current ones first. On a person's
own page the device their session signs with is marked as this device,
and each other current one has its revoke, signed from this one; with
none, the page says it is their only device. The same fields and
devices are the acting person's Account settings, `/settings/account`
([settings](../../libs/ui/index.md#settings)), which this core's `./app`
mounts in the Settings section, saving the name, email and phone each by
`profile` as it is left, and with them a switch, My figures in open
books, off by default, saved by `disclose` for the acting person alone
as it is switched. Account settings also enrol a later device: a form for
the key another browser or a terminal made and a name for it, filled in from the link
that browser's sign-in page or `cella device enrol` shows (`?enrol=<key>&label=<name>`), posting
`enrol` for the acting person's own address, signed by the device they use.
A link carrying a key could come from anyone, so the form enrols only on a
pairing code: a short code (`pairCode`, six base32 characters of a hash of
the key) the new browser shows large beside its QR code, which the person
types in, case and dashes ignored; the form derives it from the key and never
takes it from the link, and Enrol stays disabled until the two match.
The dev server signs as a person with a
device's TEST-ONLY fixture key only when it is the key enrolled under that
label and not revoked.

The `inbox` collection is what waits on the acting person, at the head of
the sidebar with its count, each row linking to where it is done. It is
core's, as the person it waits on is: this core keeps it, its `./api`
and `./app` slices serve it to the shell, and it adds nothing of its own; each slice that knows a kind
adds its rows (`rows`): an invitation to take up (`membership`), a stance
to take on an open motion (`membership-motion`), a mention not
yet answered on a motion (`membership-motion`) or in a task's thread
(`task`), a meeting to say whether they will
come to (`meeting-membership`), time, expenses and pay runs to
approve or pay (`membership-timesheet`, `expense-membership`,
`membership-payslip`). An ask is a row of its kind, what it says,
what it concerns, since when and by when (`models/inbox.ts`); it leaves
the inbox when what it waits for is done, read again each time, and
nothing of it is stored.

## Lanterne

- Thirteen people: ten members, Paul, who left, Inès, employed and
  invited, not yet a member, and Margaux Roux, Les Halles' contact, who
  holds nothing and has no device (`person.toml`).
- Fifteen live devices: four people have a laptop and a phone. Their keys
  are TEST-ONLY, derived from each device's address and label, so the seed
  and the tests hold the same keys.
- Hugo's old laptop was revoked on 12 May 2026: it signs nothing now.
- Inès signs with the laptop her hire enrolled, and with the phone on
  which she took up her invitation on 1 October.

## Analytics

Its [analytical contract](../../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `person.people` to the analytics shell: each person by address, with their name, which erasure redacts. Contact details are not shared. It is scoped by `circle`, the circle that owns the person's row, and by `address`, whose row it is. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
