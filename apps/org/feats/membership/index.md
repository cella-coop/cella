+++
title = "Membership"
updated = 2027-01-01
+++

A person's membership, from invited to exited, with the shares they hold.
Membership records who belongs; it decides nothing. It is a feat of
the app whose rows name a core person, as a feat's rows name a circle:
who a member is, their name and their devices, is core's person's
([person](../../core/feats/person/index.md)), and the membership holds only
what belonging adds.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/membership/invite` | confluent | each item alone | a fact; two invitations do no harm |
| `POST /api/membership/link` | confluent | each item alone | a fact; two links do no harm, and the first taken up ends them all |
| `POST /api/membership/accept` | ordered | all or nothing | enrols the invitee's first device, ordered against revoke as any enrolment |
| `membership:member:apply` | confluent | each item alone | an employee asks to join, over their own application; a fact, once to a person, made by membership-motion's `apply` with the motion that puts it to the assembly |
| `POST /api/membership/admit` | ordered | each item alone | changes who votes |
| `POST /api/membership/suspend` | ordered | each item alone | changes who votes |
| `POST /api/membership/reinstate` | ordered | each item alone | changes who votes |
| `POST /api/membership/withdraw` | ordered | all or nothing | a member leaves by their own action, by the law's legal mandate; their capital's freeze and withdrawal follow it |
| `POST /api/membership/exclude` | ordered | each item alone | the assembly's motion ends a membership; the capital's freeze and withdrawal follow it |
| `POST /api/membership/erase` | ordered | all or nothing | a person who has left erases their own personal data by the law's legal mandate; erasure wins over every update |
| `membership:member:found`, from the founding | ordered, `first` | all or nothing | the founders' memberships, once, in the log's first entry |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry
that logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: an invitation, a link, an application, an
admission, a suspension, a reinstatement or an exclusion of several
applies each one that stands, each a person's own, as a list of
invitations or the admissions a motion carries are; and an acceptance,
a withdrawal or an erasure, each its signer's own about themselves,
applies all or none, and the founders' memberships stand or fall
together, as the founding does. A call of several is one entry, signed once; a
call of one is the entry it always was. Its api names each command by
its verb and its entity, `member`, as `tools/calls.mjs` reads them:
`inviteMember`, `linkMember`, `acceptMember`, `applyMember`,
`admitMember`, `suspendMember`, `reinstateMember`, `withdrawMember`,
`excludeMember`, `eraseMember` and `foundMember`.

A person's own name and contact details are the person's writes
(`profile`, `forget`).

Each form on a person's page declares its fields beside its reader, in
`server/api/slice.ts`, and a command's flags, and its body in the
description, are those fields ([rest](../../../../_corpus/doc/architecture/shells.md#rest)): an invitation's `address`
and `name`, each required, and `link`, the digest of the link it
carries; a new link's `link`, required; a filed record's `record`, a
file, which a page uploads and a body posted as JSON does not carry;
and a withdrawal and an erasure none, their record the member. So
`cella membership invite --help` lists them, and a flag or a field none
declares is refused before anything is signed.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `membership:member:admit`, `membership:member:apply`, `membership:member:exclude`, `membership:member:found`, `membership:member:reinstate`, `membership:member:suspend` and `membership:member:withdraw`.

## Powers

Nothing is allowed by omission: each write needs a power or declares its
check.

| Action | Power or check | Lanterne |
|---|---|---|
| invite, link | `invite-member` | every member, through the assembly's `member` role |
| accept | none: its check is `link`, the link its invitation made under `invite-member`, which `membership.accepts` judges whole: the invitee the link names, an invitation still open, signed by the first device it enrols | whoever holds the link |
| apply | `apply-membership`, over the actor's own application alone (`{scope: holder}`), and they have worked a year | each employee of a year, of their own application, by the legal mandate `scop-sarl-fr:apply-membership` to the members of every circle |
| admit | `admit-member`, a collective mandate: the cited motion admits the member and carried | the assembly, by consent |
| withdraw | `withdraw-membership`, over the actor's own membership alone (`{scope: holder}`), whatever mandate grants the power, active or suspended until the write | each member, of their own membership, by the legal mandate `scop-sarl-fr:withdraw-membership` to every person |
| suspend, exclude | `suspend-member`, `exclude-member`, collective mandates: the cited motion suspends or excludes the member, and carried | the assembly, by motion |
| reinstate | `suspend-member`, the collective mandate that suspends: the cited motion reinstates the suspended member, and carried | the assembly, by motion |
| erase | `erase-own-data`, over the actor's own membership alone (`{scope: holder}`), whatever mandate grants the power, and they have left | each former member, of their own data, by the legal mandate `scop-sarl-fr:erase-own-data` to every person |
| found | none: its check is `first`, the log's first entry, before any policy grants a power | the founders, before the log |

`004-powers.sql` registers invite's, apply's, withdraw's and erase's powers in `cella.power`, and `008-link.sql` link's; accept registers none; the writes a motion carries
are listed in `motion.cites`, with their powers, by the `membership-motion` graft;
found's label declares the check `first` in a power's place, as the
founding's does, and accept's the check `link`, which the powers check
accepts on that op alone.

## Founding

An org's founders are its first members, and come in with its founding,
the log's first entry
([founding](../../grafts/membership-motion/index.md#founding)).
Membership publishes its part of it: `found` (`membership:member:found`)
makes each founder an active member since the founding day, invited
that day too, holding the shares the founding names for them, at least
one. It is membership's own code and SQL, folded by its own fold,
`membership.fold_founders`; the founding's write runs its state and
logs its payload inside its own, as an application runs the motion
feat's proposal, and the founding's fold calls membership's, so the
notary spans membership's schema as it settles. `found` is a part of
the founding's write (`membership-motion:scope:found`) and never a
write of its own: settled alone, its guard, `membership.founds`,
refuses it, whatever the log holds, saying it is a part of the founding
and to found the org through `membership-motion:scope:found`, so no
founder is a member but with the founding's other parts and under its
guard. Inside the founding's write, a founding being the log's first
entry, its state reads the log empty before it writes, and refuses a
log that holds one. The founders are the only members no motion admits; everyone after is
invited or applies, and is admitted by the assembly.

Its request, `{ founders: [{ member, shares }] }`, is public
([V. Evolution](../../../../_corpus/doc/architecture/axioms.md#v-evolution)):
the founding composes it, so it only expands, fingerprinted member by
member in `apps/org/public.json`. It refuses, each naming what it read
and what would fix it: a log that holds an entry; a founding naming no
founder; a founder named twice; a founder holding no share; and a
founder a membership holds already.

## Schema

`membership` (`server/drivers/pg/`):

- `membership.member`, one row per address, with status (`invited`,
  `active`, `suspended`, `exited`), `since` (admitted) and shares, and the
  days it was `invited`, `applied`, `suspended`, `reinstated` and
  `exited`, `suspended` and `reinstated` bounding the latest suspension:
  a suspension sets its day and clears `reinstated`, a reinstatement sets
  `reinstated` and keeps `suspended`. For an exited member, how they
  left, `exit`: `withdrew` by their own action or
  `excluded` by a motion, set by the write that made them exited and
  none before. A trigger lets a status move only along that lifecycle,
  and once: a write setting the status it holds already is refused, even
  on the day of the move, its reason naming no one as the guards' do;
  it raises SQLSTATE `09000` for every move it refuses. The
  app role may select, insert and update; the guards role, `cella_guards`,
  may select.
  Its statuses and moves are its lifecycle, declared once in its models
  (`shared/models/status.ts`, [lifecycles](../../../../_corpus/doc/architecture/record-changes.md#lifecycles)):
  inviting or applying makes a membership, invited, and is no move;
  admit moves it from invited to active, stamping `since`; suspend from
  active to suspended, reinstate from suspended to active, and exclude
  and withdraw from active or suspended to exited, each stamping its
  day. Its guards keep their own rules, which read more than a move's
  (`membership.ends` judges three commands by the one the write is).
  Its evolve (`shared/models/evolve.ts`) moves a membership by the
  lifecycle's step, keeping what else an event changes, and leaves
  alone one its fold takes no row of. It replays a log from the
  memberships its founding carried, each event upcast from the version
  its entry was written at, as the notary stamped it (`$v`), to the
  latest before evolve sees it ([domain events over
  time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
  and every e2e scenario folded holds
  it equal to `membership.member`, row for row, the shares an
  extender credited among them: a graft's write that credits a member
  hands it `credited`, what the member holds once it credits them, read
  by the graft's own key, which evolve applies while they are active on
  its entry's day, as `membership.fold_credit` does
  ([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)). Its conformance test holds the
  CHECK and the trigger's moves to the lifecycle's SQL as written, and
  `membership.member` as installed to the lifecycle, every pair of
  statuses inserted and moved in Postgres. Each state has its chip's
  word, and `cella check feats` holds them equal to
  the CHECK, which the UI kit draws as the `status` kind
  ([statuses](../../core/libs/ui/index.md#statuses)): invited unstarted,
  active and suspended started, exited completed, keeping the house's
  tones, a member positive, suspended warning, a former member neutral.
- `membership.link`, an invitation's links, each by its digest: the
  SHA-256 of a 32-byte secret the inviter's browser drew, which only the
  link (`/join/<secret in hex>`) holds, the member it invites and the day
  it was made. The server keeps the digest, never the secret. An invited
  member may hold several; the first taken up ends them all. Whom a
  link invites is read by its secret before anyone signs in,
  `membership.invited(secret)`, which reads as its owner past the
  row-level policies and answers only for the secret it is given,
  matching the link by its digest: it is declared `audience: keyed by
  secret` ([reading](../../../../_corpus/doc/architecture/graft-placement.md#reading)).
  The acceptance is signed by the device it enrols, which the keyring
  does not hold as it begins, so `008-link.sql` lists its op as
  enrolling its signer (`cella.lets_enrol`): the notary opens it reading
  as its reader to its end and asks the keyring at submit, after its
  state. The invitee reads their own links, as they read their own
  membership and invitation (`016-reads.sql`), so the acceptance finds
  the link it was sent
  ([trust](../../../../_corpus/doc/trust.md#one-server)).
- `membership.invitation`, an invitation taken up: the invitee's address,
  the public key of the first device it enrolled, the label they gave it
  and the day (`accepted`). One per member. `membership.signs`, a trigger
  after a member moves from invited to active, refuses an admission of
  someone who holds no current device, SQLSTATE `09000`, so no member is
  admitted unable to sign, and nothing it wrote stays; a worker invited to
  join signs with the device their hire enrolled.
- `membership.active(person, day)`, whether the person held an active
  membership that day: admitted on or before it, not yet gone, and not
  inside a suspension, from its day until the day it was lifted, or for
  good if it never was. It is what a graft asks of an active member,
  rather than reading the status, so a past day reads the same whatever
  moves after it, an exit after a reinstatement among them; the record
  keeps the latest suspension alone, so a day inside an earlier one, since
  lifted, reads as active. Membership registers no power of
  its own on it: what the members hold is what the org grants the members
  of a circle, and the law's legal mandates
  ([legal mandates](../../core/feats/circle/index.md#legal-mandates)).

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's,
the assembly's, unless the write that makes it names another.

`membership:member:apply`, `accept`, `link`, `withdraw` and `erase`
judge their power over the member's own circle, read by
`membership.owning(jsonb)`, never over a circle their payload names
(`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`withdraw`, `apply` and `erase` each register whose record they
concern, the member their payload names, read by `membership.whose(jsonb)`
(`circle.lets_own`, `023-own.sql`), so core's guard on the power judges
whose it is: a mandate or a legal mandate scoped to its holder
(`{scope: holder}`) covers only the actor's own. An application's
guard checks it no further. A withdrawal and an erasure are the
member's own act whatever mandate grants their power, since whose
membership it is is identity, not a power, so `membership.withdraws`
and `membership.erases` still refuse anyone but the member, and a
mandate for `withdraw-membership` or `erase-own-data` over a circle or
the whole org withdraws or erases no one else.

## Records on file

A member's records on file, such as their signed subscription form or
the papers their admission asked for, are attachments on the member,
core's ([blob](../../core/feats/blob/index.md#attachments-socket)).
Membership declares a member's attachments socket in its models,
`attachments('members', 'file-record', 'profile')`
(`shared/models/member.ts`), and plugs it from
`server/drivers/pg/018-attach.sql` by `blob.lets_attach`, finding a member's
circle and the person their record concerns, themselves, by
`membership.holding`, which finds no record of one who has left.
`file-record` is granted as the org's founding says (in Lanterne, to the
members of every circle), over its holder's own records alone
(`{scope: holder}`), so a member, or a worker in their circle, files their own records on
`members/<address>` by blob's own command, `blob:attachment:attach`,
each a blob of class `profile` about them, erased with their profile,
and never another's: circle-person's guard refuses it in words naming
no one. Membership writes no attach command, guard or fold of its own.
The log commits to a record's name and BLAKE3, never its bytes.

The records are read behind the member's own read: a viewer who reads
the member reads their records, and one who cannot reads neither them
nor their bytes. A member's page shows them in its Membership tab,
Records, each opening its bytes, and on their own page the File form,
the people collection's `file` write (`cella test e2e attachments`).

## Personal data

A membership holds none of its own: the name and contact details it shows
are the person's. Its address is the pseudonym every entry names the
member by, commented not personal (`006-erase.sql`). The invitation's
payload commits to the invitee's name when the invitation brings in a new
person, and to its link's digest; an acceptance's, to the link and the key
it enrolled, so the log says which device took the invitation up. The
label is the invitee's wording, personal data of class `profile`: the
acceptance commits to it, as the invitation's and as the device's.

## Guards

- `membership.invites`, on `membership:member:invite`: the write invited the member, on the verdict date.
- `membership.carries`, on `membership:member:invite`: the link its payload names, if any, is the member's, made by this write.
- `membership.applies`, on `membership:member:apply`: the write left the applicant invited, having applied on the verdict date; one who is a member, or was, does not apply. That they have worked a year is the `employment-membership` graft's guard on the same action, and that the write put the motion to admit them, `membership-motion`'s.
- `membership.links`, on `membership:member:link`: the member is invited and has not taken up their invitation, and the link was made by this write.
- `membership.accepts`, on `membership:member:accept`: the actor is whom the link invites, still invited; the invitation was taken up by this write, by the device it enrolled, which signed it (`cella.device()`): enrolled under their address, by no device, on the verdict date.
- `membership.admitted`, on `membership:member:admit`: the write left the member active, since the verdict date, holding shares. The `membership-motion` graft runs it again for each member a motion's close admits.
- `membership.withdraws`, on `membership:member:withdraw`: the member is the actor, whatever mandate grants `withdraw-membership`, and the write left them exited on the verdict date, `exit` `withdrew`; the lifecycle lets only an active or a suspended member exit.
- `membership.ends`, on `membership:member:suspend`, `:reinstate` and `:exclude`: the write left the member suspended on the verdict date with `reinstated` cleared, so the two bound the latest suspension, active again from a suspension on the verdict date, `reinstated`, or exited with `exit` `excluded` on the verdict date. A carried one refused is forgone in the log with its reason, so the reason names no one: its rule's words, which name the member by no address.
- `membership.erases`, on `membership:member:erase`: the member is the actor, whatever mandate grants `erase-own-data`, and has left, and the write erased every class of their personal data, at once or restricted.
- `membership.founds`, on `membership:member:found`: membership's part of a founding is never settled alone, whatever the log holds: `membership's part of a founding, the founders' memberships, is never a write of its own: it is written inside the founding's write, the log's first entry. Found the org through membership-motion:scope:found.`

Each guard's conditions are membership's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order but `membership.founds`, which reads no term
at all, refusing membership's part of a founding settled alone, so it
is `sqlOnly`;
`membership.invites` and `membership.carries`,
both on invite, each name their own rules, those of the invitation's
link `carries`'. `membership.ends` judges three commands, so each of its rules holds on the other two by the command's
verb, and the acceptance and the link a write names are read by a join
on their keys, so no guard holds an `EXISTS`. The driver,
`server/drivers/pg/rules.ts`, lists each guard membership registers
with the columns its rules read, and `membership.founds` `sqlOnly`
with why. Each guard says its
rule's words, its reason and its fix with the values it read, the
member's status and never their address, so a refusal reads the same
in the preview and from the notary, and a carried write refused is
forgone with words that name no one: `the member is active, and only a
member who has left is erased. Withdraw first.`
`_tests/conformance.test.ts` (`cella test conformance membership`)
holds each guard's `WHEN`s equal to its rules compiled and its `THEN`s
to their words, and refusing and allowing as `decide` does, in the
same words, over generated states
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Whether the cited motion of an admission, a suspension, a reinstatement or an exclusion asks it is the `membership-motion` graft's guard on the same actions; whether it closed and passed on its roll, the motion feat's (`motion.carried`).

## Folds

Each action of the feat says how its entry applies to the state before
it (`server/drivers/pg/017-folds.sql`, [folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1, by the
SQL its handler runs with the day and the values its entry carries, so
the triggers its writes fire fire again: an invitation inserts the
invited member and the link it carries; an application, the applicant
invited and applied that day, or applied where invited already; a link,
its digest; an acceptance, the invitation by its key and its label's
commitment; an admission, the member active with the shares it names; a
suspension, an exclusion or a withdrawal, the member's status and day,
a suspension clearing `reinstated`, unless they stand so already; a
reinstatement, the member active again where suspended, `reinstated`
its day and their suspension's day kept; and an erasure nothing of its own, its
erasure folding as the notary carried it out. What `crediting`
writes for an extender that credits shares folds by
`membership.fold_credit`, which its fold calls: what the member holds
once it credits them, the register's figure its entry keeps, while they
are active, since the shares it credits are theirs and logged as their
commitment. A founding's founders fold by `membership.fold_founders`
(`server/drivers/pg/022-found.sql`), which the founding's own fold
calls: each founder its entry carries under `founders` inserted active,
invited and a member since the entry's day, holding the shares it
names; its entry carries the version of membership's `invited` and
`admitted`, each founder invited then admitted, as evolve replays
them. Core's person folds the person an invitation enters and the
first device an acceptance enrols, so their entries carry the version
of core's person's `entered` and `enrolled`, registered in
`017-folds.sql` beside membership's own.

## Handlers

Each handler that makes or moves a membership loads it, decides,
evolves it and appends it, as expense's do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)): the
load reads the membership the command names as evolve holds it, with
the verdict date; decide reads the command as the domain event its
entry will be and evolves the membership by membership's evolve
(`shared/models/evolve.ts`); and the append writes what evolve left. A
move its lifecycle (`shared/models/status.ts`) does not make from the
status loaded is refused before evolve, in the lifecycle trigger's
words: `the member is suspended already, since 2026-11-02`, or `the
member is invited, and cannot become suspended`. A membership's version
is the status it was loaded in, and each value the append changes as
it was loaded, so an append over a membership another write moved since
changes no row and is refused, `the membership moved on since it was
read`, naming no one, since a carried write refused is forgone in the
log with its reason;
the load takes no lock. Membership's guards still judge every write as
the notary settles it, the authority.

- `invite` (confluent), and `inviting`, the same as a write: brings the
  person in (`entering`, the person's) and appends the membership evolve
  makes from none, invited on the verdict date, holding nothing, and its
  link, if it comes with one; submits `{ member, invited, link? }`, and
  the name, committed, only when the person is new. An address a
  membership holds already is refused before the notary, and a link
  that is not 32 bytes in hex before it reaches the notary.
- `applying`, the application as a write, which only
  `membership-motion`'s `apply` runs, in the transaction that puts
  the motion to admit the applicant: evolve invites the applicant on
  the verdict date, holding nothing, or marks the invitation they hold
  already with the day they applied; submits `{ member, applied }`. One
  applies once: someone who is a member, or was, or has applied
  already, is refused before the notary. `applyMember` calls
  `applying` for each item; where membership-motion is installed its
  guard refuses an application that puts no motion, so there the
  application is that graft's `apply`.
- `link` (confluent): a new link for someone invited, as a lost one is
  replaced or an imported member first given one; submits `{ member,
  link }`. Someone never invited is refused before the notary. A link
  changes no membership, so it records the link alone.
- `accept` (ordered): the invitee takes up their invitation with the
  link's secret and the public key their browser just made, and that
  device signs the write. Enrols the device (`enrolling`, the person's) under their address on the
  verdict date, by no device, so the keyring finds it in this write's own
  state, and records the acceptance; submits `{ member, link, key,
  accepted }`. A secret no link of theirs is the digest of, an
  invitation taken up already or a device enrolled already is refused
  before the notary. An acceptance changes no membership either.
- `admit` (ordered), and `admitting`, its state alone, which the close of the deciding motion runs in its own transaction: evolve makes an invited member active since the verdict date with their shares. It then makes them a member of the root circle by core's published circle membership write, `joining` ([circle](../../core/feats/circle/index.md#seats)), by a motion of whatever circle or by none, so the root circle counts them while they are active, a plain circle membership with no role (the port's `root`), and they hold what the org grants the members of the root circle ([every power from a mandate](../../../../_corpus/doc/architecture/commands.md#every-power-from-a-mandate)); a refused circle membership refuses the admission. A member admitted already, even that day, or suspended or exited, is refused before evolve, and an address no membership holds by `membership.admitted`'s words, `no such member. Name a member the org holds.` Submits `{ member, shares, motion, circle, seat }`, the root circle and the seat that made them its member, which circle folds (`circle.fold_admitting`).
- `withdraw` (ordered): the member leaves by their own action, under the law's legal mandate, signing it themselves: evolve sets the status `exited`, its day and `exit` `withdrew`; submits `{ member }`, citing no motion. Someone withdrawing another is refused by the guards, a member who left withdrawing again before evolve, and someone who is no member before the notary.
- `suspend`, `exclude` (ordered): evolve sets the status and its day, a suspension clearing the day the last was lifted and an exclusion setting `exit` `excluded`; submit `{ member, motion }`. A member suspended or exited already, even that day, is refused before evolve, and an address no membership holds by `membership.ends`' words, `no such member. Name a member the org holds.` `membership-motion` carries them out when the motion that asks them passes, and a refused one is forgone with its reason.
- `reinstate` (ordered): evolve makes a suspended member active again, keeping the day of their suspension, so a day inside it reads as not active (`membership.active`); submits `{ member, motion }`. A member invited, active or exited is refused before evolve. `membership-motion` carries it out when the motion that asks it passes.
- `crediting`, inside another write's transaction: loads the member, adds shares to what they hold and appends it, refusing a member not active on the verdict date (`membership.active`). It is no action of its own: the write that runs it and its guards decide how many, as `account-membership-returns-transaction`'s `employ` adds the shares an associate's part of the work share buys, that graft's fold credits them (`membership.fold_credit`), and membership's evolve applies them as `credited`, handed by that graft.
- `found` (ordered, `first`): its write, `founding` in `./api`, whose state and payload the founding's write runs inside its own, reads the log empty, a log holding an entry refused, then loads each founder's membership on the write's transaction, one held already refused. Evolve invites each founder from none and admits them on the verdict date with their shares, and the append inserts each; it submits `{ founders: [{ member, shares }] }`. A founding naming no founder, a founder named twice and one holding no share are refused before anything is loaded.
- `erase` (ordered): a person who has left erases their own personal data under the law's legal mandate, signing it themselves: submits `{ member, erasure }`, citing no motion, the erasure of every class of their personal data, which the notary carries out as it settles: their name and contact details deleted from the vault and redacted, payroll, receipts and the books restricted until their clocks run out. Someone erasing another, whatever mandate they hold, or a member who has not left, is refused by the guards. It changes no membership, so it loads none.

A command maps each item to the write its handler makes of one and runs
them as one call (core db's `call`), the atomic its label declares:
each item loaded as its reader before the call's transaction, then item
by item, each in its own savepoint, so a second suspension of one member
in a call, loaded before the first moved it, is refused as an append
over a moved membership, `the membership moved on since it was read`.
An application, a link and each move load the membership as their
reader, under their row-level policies, and refuse one they cannot read
in the words they refuse one not there, so a refusal never tells that a
membership exists; an invitation reads that none is there inside its
transaction, as the write that makes one, and an acceptance, whose
invitee reads nothing until it enrols their device, reads its link
there too. A check before the notary
that throws rather than refuses, an address a membership holds already
or a link that is not 32 bytes in hex, throws the call with it. A
graft that carries one out, as `membership-motion` carries a
suspension, a reinstatement and an exclusion, calls it with one item
(core db's `single`), since an effect writes one item at a time.

They reach the database only through the `Members` port
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: `load` a membership as evolve holds it, as
the connection reads, `by`, who writes and the verdict date, and
whether it is `active` on the verdict date; the `root` circle an
admission makes its member a member of, none before the founding;
`append` what evolve left, a new membership inserted and a moved one
updated only where it is as loaded; record a `link`, the digest a
secret is `linked` to and whether an invitation was `accepted`, and
`accept` it. Its pg driver, `server/drivers/pg/members.ts`, holds
their SQL; the api binds each handler to it (`server/api/writes.ts`),
so `inviting`, `applying`, `admitting` and `crediting`, as the grafts
call them, and `founding`, as the founding runs it, and its commands take no port. Bringing a person in and enrolling a device
stay the person's writes, `entering` and `enrolling`, run on the same
transaction.

### The exit's hook

An exit, a withdrawal or an exclusion, and an admission change the
member's capital, which is the books', not this feat's. Each sets the
status and its day in its own transaction, and its request names the
member and the motion, the shares too for an admission, and no motion
for a withdrawal: a graft joining `membership` to the books reacts to
the settled op in its slice's `on` with an effect in its transaction,
citing the same motion, or for a withdrawal the member's own, as
`account-membership` freezes the member's capital accounts and
`account-membership-transaction` subscribes and withdraws their capital. `write` runs the reactions to the writes a
close carries out, its admissions among them, in the close's transaction,
as to one made from a page, and an admission stands only with its
subscription. No trigger on `member` does
it.

## Seats

Who may act is core's: the seats and the mandates are core's circles'
([circle](../../core/feats/circle/index.md#seats)), and whether a seat
counts, who holds a power and the guard on every power are core's
graft `circle-person`'s ([who may
act](../../core/grafts/circle-person/index.md#who-may-act)), which
asks each kind of person what bars a seat. This feat says it of the
members, and holds the shares, the capital, the joining and the
leaving; it holds no authority, and a scope without it bars no seat.
Its slice serves the shell `may`, whether a person holds a power over a
circle's records on the verdict date, by a mandate or a legal mandate, as
circle-person's guard asks it, which core body's live session asks as
its editors edit ([the live
session](../../core/libs/body/index.md#the-live-session)); and `judges`, why
the reader may not make each of the writes a record's page or a
collection's menus offer, before they make them, circle-person's
`circle_person.judged` of every op over every circle asked in one read,
the refused alone, which the page and the menus draw unavailable with
the reason ([who may
act](../../core/grafts/circle-person/index.md#who-may-act)).
Its SQL is `010-standing.sql`; its part of the shell, `membership/seats`,
is `server/api/seats.ts` and `client/api/views/seats.ts`.

- `membership.standing(person, circle, day)` (`010-standing.sql`),
  registered by `circle_person.register_standing`: why a seat does not
  count on a day, or null where membership bars none. In the assembly
  it bars the seat of anyone not active on the day
  (`membership.active`), saying their membership's status; in any other
  circle that of someone this feat had suspended or let go on the day,
  admitted on or before it and not active then, so a worker who is no
  member, invited or never, holds a seat in their working circle, a
  suspended member's seats grant nothing until the suspension is lifted,
  and a seat's reading for a past day, before an admission or inside a
  suspension since lifted, is the same whatever moves after it, an exit
  among them, but a later suspension: the record keeps the latest
  suspension's days alone, as said above. Core's `circle_person.counts`
  asks it beside whether the person is one the org knows.

Lanterne: Camille holds the manager role by a tenure from 20 June 2024
until 20 June 2028, and acts alone under its mandates while it runs.
Julien issues invoices, records payments, posts entries, closes
periods and pays suppliers up to 3 000 € a payment, as finance; Chloé
is a plain member of the assembly and holds no role there, so she
edits contacts and documents, by what the org grants the assembly's
members, and does none of these; Camille's `commit` mandate, up to
20 000 €, is not needed by any write yet. A suspended member holds no
seat's mandate. Inès, invited and employed, no member yet, sits in Web
since her hire: she holds what is granted to the members of every
circle there, proposing and discussing in Web, and none of what is
granted to the assembly's members; beside them, the legal mandates the
law gives every person and the members of every circle. Paul, gone,
holds those given every person alone.

In the shell, `membership/seats` adds a circle's seats to its page, on
its Roles tab under its roles, one row per person with every role they hold in it, and how many sit in it
to the list and its gallery cards; and to a person's page their seats
and the powers they hold through them, each power by its plain name
and its policy's sentence, the mandates `circle_person.holds` gives on
the verdict date, which `circle_person.may` would grant before any limit
is spent: the members' `propose` and `discuss` in each circle they
are a member of, Inès's in Web, through `member in <circle>`
(`held`), beside their roles', and none of a suspended
member's; and to the list the circles they sit in;
under Membership, whether they sit in the assembly and in a working
circle; and under Membership, what they decide read back as
sentences: where they sit, how each of those circles decides, and the
mandates they act by, each as its policy reads, its limit in it; and
under Authority, their seats and every power they hold and by what
([shell](#shell)). The seats and mandates are the structure, which a
member of the scope reads and a non-member does not, not even their
own ([who reads it](../../core/feats/circle/index.md#who-reads-the-structure)):
Inès, reading her own page, finds no seat and no mandate under
Authority, "No seat you may read" and "No mandate you may read",
where her Membership tab lists only the assembly's step of its circles
and says where she sits and what she decides there is the org's
structure, which its members read, never that she sits nowhere
(`readsSeats`, whether the reader is a member or the org
publishes its seats).

## Grafts

- `membership-motion`
- `document-membership`
- `employment-membership-motion`, declared by `employment`
- `employment-membership`, declared by `employment`

## Tests

`_tests/invitation.test.ts` (`cella test slice membership`): an
invitation carries the digest of its link, never the secret; taking it up
with another secret, for someone else, or signed by a key it does not
enrol is refused, and the right one enrols the device by no device, once;
a new link is for someone invited who has not taken it up, and a call
linking two, one who took theirs up, links the other as one entry,
refusing that one by its place; an admission
of someone holding no device is refused and leaves nothing, and one of
someone who took it up enrols nothing more.
Its inviter acts by a mandate of a seat that counts, and the invitee
takes it up by the link alone, no power, as the check `link` declares.
`counts.test.ts`, `may.test.ts` and `rights.test.ts`, on core's authority with this feat's standing registered: a seat counts in
the assembly for an active member and elsewhere for anyone known whom
membership had not suspended or let go on the day, a past day reading
the same before and after its holder leaves; a mandate's scope covers the
records of its circle, its holder's own or the whole org, and a seat
with no mandate covers none; and a legal mandate is held by whoever
its grantee names, every person core's person knows or the members of a
circle, and `circle_person.lawful` lists one exactly where `may` grants
its power by it. `powers` (`cella test e2e powers`) reads the Authority tab of
every Lanterne person against `may`, power by power,
each signed in as the person whose page it is, Inès as herself, who
is no member and so finds her legal mandates alone, no mandate her seats hold.
`moves.test.ts`: a status moves only along the lifecycle, each move
once, and a suspension written to leave `reinstated` set is refused by
`membership.ends`, the handler's clearing it.
`handlers.test.ts`: an admission, a credit and a suspension write what
membership's evolve leaves, and a call suspending two, one suspended
already, suspends the other as one entry, refusing that one by its
place in the lifecycle's words; a move its lifecycle does not make from the
status loaded, and a member not there, are refused before the append,
in the trigger's and the guards' words; and an append over a membership
another write moved since its load is refused, rolling that write back
with its own, and a credit made between its load and its append stands.
`evolve.test.ts`: a fixture log folded by the SQL folds and replayed
by evolve gives the same memberships, row for row, an admission or an
ending of someone who stands so already changing nothing in either;
evolve refuses a move from a status not its, as the trigger does;
replay starts from the memberships the founding carried.
`intended.test.ts`: withdrawing ends the membership a page shows as its
event evolves it, from active or suspended, its devices untouched; every
other write, an admission, a suspension or an erasure among them, a
withdrawal its lifecycle does not make from the status shown and a page
holding no membership are predicted by none.
`found.test.ts`: `found` settled alone on an empty log refused by
`membership.founds`, leaving it empty; the founders' memberships
founded through a wrapping write, as the founding's write runs it,
each active, invited and a member since the founding day with
the shares the founding names; a founder named twice and one holding
no share refused, leaving the log empty; on a log that holds an entry,
refused by `membership.founds` and, run inside another write, by its
state, each leaving no row; and the founding's entry folded into a
scope with no membership by `membership.fold_founders` and replayed by
evolve, row for row.
`conformance.test.ts` (`cella test conformance membership`) holds
each guard's `WHEN`s to its rules, the two agreeing on generated
states, and `membership.member` to its lifecycle, naming it apart with
its trigger dropped, a refusal added or its CHECK dropped.
Each of the slice's files runs on a database of its own, so what one
commits never reaches another. `invitation.test.ts`, `moves.test.ts`,
`handlers.test.ts` and `found.test.ts` commit what their writes make,
as each write is a transaction of its own, the notary's, `found.test.ts`
on a log empty until its founding; `counts`, `evolve`, `holds`, `may`
and `why-not` write inside a transaction each rolls back; and
`rights.test.ts`, whose read as the app's reader is another
connection's, commits its rows.

## Code

Membership is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the member, its status, its evolve, its powers, its actions and its rules; `./models` |
| `server/ports/` | interfaces | `Members`, what its handlers need of storage |
| `server/handlers/` | handlers | `invite`, `link`, `accept`, `admit`, `suspend`, `reinstate`, `exclude`, `withdraw`, `erase` and `found`, the writes the grafts run, `inviting`, `applying`, `admitting` and `crediting`, and `founding`, the founding's part, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Members` port over `membership.*`, its reads of members, seats and the inbox, its replay, and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice, its seats' slice, its importer, its commands, each taking a list, and the writes the grafts run, bound to the pg driver, and its analytical contract; `./api` |
| `client/hooks/` | hooks | `LinkState`, an invitation's link while it is made, reached through `useLink` |
| `client/components/` | components | `Invite`, `Device`, `Joining`, `Standing`, `Rights`, `Withdraw`, `Erase`, and the seats' `Circles`, `Decides`, `Members`, `Powers` and `Seats` |
| `client/api/views/` | app | its views by core's specs: owning no collection of its own, its extension of the people collection and its seats', which the shell mounts by spec; `./app` |

## Shell

The people are core's person's, so the membership adds to the `people`
collection rather than owning one. Each row gains the Member chip, the
membership's status, to filter and group by, with the shares and the day
admitted beside it; the New form gains an invitation, under "Invite to
join", whose link the inviter's browser draws: the write carries its
digest, and once it settles the form shows the link, once, to pass on. A
person's page gains, as a panel of its overview, where they stand as a
member in a sentence, invited, a member since a day with the shares
they hold, suspended or gone, linking to their Membership tab; and,
among its properties, the membership's days and, once taken up,
the first device the invitation enrolled and the day; while they are
invited and have not, the Devices step offers a new link, shown the same
way. Taking an invitation up is the shell's `/join/<secret>` page,
through `acceptMember` called with one item, which the feat's slice
serves it as `joins`, so the
shell names no feat; proposing their admission,
suspension, reinstatement or exclusion is `membership-motion`'s. A member's own
page offers them Withdraw, which asks them to confirm and signs
`withdraw`, whose result the page shows at once, predicted by its evolve
(`intended`, [immediate intent](../../core/libs/ui/index.md#immediate-intent))
until the write's answer reads it again, refused returning as read; no
one else's page offers it. Once they have left, their own
page offers them Erase my data instead, which says what the law keeps,
asks them to confirm and signs `erase`. Seats and powers are this
feat's `membership/seats` ([seats](#seats)).

A person's page has an Authority tab: what they may do on the verdict date,
power by power, each as `circle_person.may` answers it and through
what. A power held by a seat names the circle it
is held in, the role, the tenure that holds the role, from and until,
or, for one granted to the circle's members, `member of <circle>`, and the mandate, with its
limit per write, or its budget and its period, said to be unchecked,
since `may` checks no budget yet, and what it covers, the whole org,
a circle, the seat's own circle or the record its tenure is held for,
each mandate linking to its page and its chain ([the
shell](../../core/feats/circle/index.md#shell)). A power held twice, by
two seats or two mandates, lists each, and a mandate of a role held for
a record lists once for each record its holder holds the role for, each
line the one tenure held for that record, so every line is its own
row. A power held by a
legal mandate says it is the law's and by which article (`Through: the
law, GDPR art. 16`), and covers what is their own. It reads
`circle_person.holds` and `circle_person.lawful`, the two places a
person's mandates and legal mandates are read, and joins them only to the
tenure, the circles and the mandate they name, a seat's tenure by the record `holds` names it held
for, or none, so it lists exactly what the guard grants. Whoever
reads the person's seats, a member, reads the mandates they hold by
them, and a non-member reads none, not even on their own page; their
legal mandates, the law's, `circle_person.lawful` answers any reader
([who
reads it](../../core/feats/circle/index.md#who-reads-the-structure)).
A tab with no line says "No power you may read on this day", which is
true of a person who holds none and of a reader who may read none of
another's.

Beside it, the page gains two tabs. Joining lists what joining asks, step by step,
each kept by the slice that knows it: the membership's own, invited and
then admitted, and a device that signs; the admission once a probation
ends (`employment-membership-motion`); the texts to read
(`document-membership`); the circles ([seats](#seats)); and the
capital (`account-membership`). Membership reads back in plain
sentences what membership is, one member, one vote; what the member owns,
from the statutes' terms (`account-membership`); and what they decide,
from their seats and mandates ([seats](#seats)); and holds what the
member owns in figures: their capital (`account-membership`), what they
paid in and drew (`account-membership-transaction`), their instalments
from pay (`account-membership-payslip-transaction`), their work share
statements (`account-membership-returns-transaction`) and the
projects' budget shares they hold (`membership-project`). Each slice writes its
sentences from its own guards and parameters, so the page says what the
guards say. For a person who is no member, both say what joining would be.

In the inbox, core's person's, the membership adds their invitation
while they are invited, to take up on their Membership tab.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its tones are its own maps in `shared/models/member.ts`: a status badge's
(`statusTone`, drawn on the Membership panel) and a joining step's
(`stepTone`, drawn by Joining, Circles and Devices alike), never a
literal in a block's markup.

The actions it adds are `plural` (`@cella/org-db`): a form's post
calls its command with one item and answers its write's outcome, and a
post of `items`, over REST or by `send`, calls it once with them all,
answering 200 where any applied and 422 where none did, each refused
item by its place with its reason and fix ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Import

Members from another tool's list, a CSV with the columns `address` (or
`email`) and `name`: the importer `members`, each line an invitation
with no link, `inviteMember` called with its one item, whom the importer gives a link from their page
([import](../import/index.md)). A row without an address or a name is
refused.

## Domain

Ported from seedling's `specs/feat/10-members.md` under this repo's labels
and grafts. A candidate's probation is `employment-membership`'s, since it
is served in employment; leave and member categories are not built.

## Lanterne

Twelve memberships: ten active, Paul's exited on 30 November 2025, and
Inès's invited on 30 September 2026, who took up her invitation on
1 October on her phone, which it enrolled; m-2026-012's close admits her.
Camille's subscription form is on her member record, filed by herself.

## Queries

The grafts joining membership read it only through the queries its server api declares, `server/api/queries.ts`, never its tables: `membership.roster`, each member and invitee, their status and the days it changed, a view in `server/drivers/pg/019-queries.sql` reading as its reader under the member's row-level policies ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). account-membership, account-membership-returns, document-membership, employment-membership, meeting-membership, membership-motion, membership-project, membership-task, membership-timesheet and the capital triples account-membership-transaction and account-membership-returns-transaction read it, their guards as `cella_guards`, who reads the whole.

It serves the reader's own powers as a query too, `membership.powers`, `GET /api/membership/powers`, a view in `server/drivers/pg/020-powers.sql` reading as its reader: the rows their Powers tab lists, each mandate their seats give them and each legal mandate they hold on the verdict date, both read by one function, `membership.powers_of`, which the tab reads for whichever person it shows; its limit and budget are minor units, `limit_minor` and `budget_minor`, and a legal mandate's law, the article it states, is `law`. A client with no page reads it to show only the commands its person may make ([user commands](../../../../_corpus/doc/architecture/shells.md#user-commands)). A person who has left holds no seat and reads no mandate through it, only the legal mandates the law gives every person, which are over their own; reading's e2e (`cella test e2e reading`) holds that, Paul reading through it his own legal mandates and nothing of the org's.

The grafts joining membership call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `membership.active`, whether a person is an active member on a day. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `membership.members` to the analytics shell: each member's standing, shares and days, by address. It is scoped by `circle`, the circle that owns the member's row, and by `address`, whose row it is. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
