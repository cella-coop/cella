+++
title = "Employment"
updated = 2027-01-01
+++

A person's employment, member or not: the job, the contract, the days it
runs and the time it asks a week. In a worker coop most workers are
members, 70 to 85 % of them, but not all: a new hire works a year before
they may apply to join, by the law's legal mandate, and some never ask to.
Employment is a feat of the app whose rows name a core person, as a
feat's rows name a circle: who a worker is, their name and their
devices, is core's person's ([person](../../core/feats/person/index.md)).
Membership is the `membership` feat's, which it knows nothing of; pay is the `payslip` feat's and time the
`timesheet` feat's. This feat holds what makes someone a worker, so the
time they log and the pay they draw rest on their employment, not on
their membership.

## Why a feat of its own

A worker's employment is a collection of its own, as a membership is: it
starts and ends on its own days, a member may hold none (an associate
who is not employed) and a worker may hold no membership (Inès, before
her admission). Folded into `membership`, employment would make every
hire a membership; folded into `payslip`, a worker paid outside the runs,
or not yet paid, would not exist. So the feat holds the employment beside
the membership, both under the person, and grafts join it to what
employment governs: `employment-payslip` (whose pay is),
`employment-timesheet` (that a worker's time falls within their employment),
`employment-project-timesheet` (a worker's week of time),
`employment-membership` (the
candidacy and the path to membership) and `employment-membership-motion`
(the admission once the probation is over). An employee applies to join
through `membership-motion`, which puts their admission to the
assembly; `employment-membership` holds the application to a year's
employment and opens the candidacy that follows it.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| worker | `address`, `name`, `job`, `contract`, `start`, `until?`, `minutes`, `hired`, `membership?` | `contract` is `permanent`, `fixed-term` or `apprenticeship`; `minutes` is the time a week, typed in hours and read by string into whole minutes by core's `minutes`, past two decimals refused |

A worker is named by their person's address. A contract runs from `start`
to `until`, both included; a permanent one runs until the worker leaves, a
fixed-term one or an apprenticeship names its last day. `hired` is the
day the hire was recorded, which may come before the contract starts.
`name` is the register of the staff's copy of the person's name at their
hire, which the register keeps after the person's own may be erased.
`membership` is the circle membership the hire made, core's seat by its
id, which the standing reads; it is null for a worker no hire made one
for.

## The working circle

An employee is a member of their working circle while employed
([every power from a
mandate](../../../../_corpus/doc/architecture/commands.md#every-power-from-a-mandate)).
A hire names the circle they work in, `working`, and makes them a plain
member of it, with no role, from the hire's day, by core's published
circle membership write (`joining`,
[circle](../../core/feats/circle/index.md#seats)) in the hire's own
transaction, its entry the hire's and judged under `hire-worker`; the
worker keeps that circle membership as `membership`. The root circle is
no working circle: its members are the membership feat's, and a hire
naming it is refused; and so is a hire naming a working circle the
scope does not hold, naming the circle, since a circle membership of
a circle core lacks gives its worker nothing granted to that circle's
members.

Employment registers its standing with core, `employment.standing(person,
circle, day)` (`009-standing.sql`, by `circle_person.register_standing`),
as the membership feat registers its own: outside the root circle, the
circle membership a hire gave does not count on a day its worker is not
employed, before their contract starts or after its last day, unless
another circle membership of theirs in that circle runs on the day, a
plain one, a role's tenure there or a role of theirs seated there. Its
reason names the circle's rule and never the person: `its circle
membership from a hire counts while the employment runs`. So a fixed
term that lapses ends what its worker holds as a member of their working
circle with no write and no motion, and a power asked of a past day
reads who was employed then.

The leaving (`employment:worker:end`) sets the contract's last day,
`until`, and ends the circle membership the hire gave on the day after
it, by core's published write that ends one on a day (`parting`), in the
leaving's own transaction, so the roll and the structure stop counting
them with no motion. A role a motion gave them there, a lead's, stands
until a motion ends it. A leaving shortens a contract and never extends
it: one naming a day after the contract's last day, or of a contract
that ended before the verdict date, is refused, and so is a last day
before the hire was recorded or the contract starts. A leaving is
never backdated: its last day is its own verdict date or later, and
one before it is refused, naming the earliest day it may name. The
days before were judged under the employment that held then, which a
leaving never rewrites; what was logged or claimed on them is corrected
by those records' own commands.

## Commands

| Action | Label | Atomic | Power | Why |
|---|---|---|---|---|
| `POST /api/employment/hire` | confluent | each item alone | `hire-worker` | a fact; two hires of one worker cannot both stand, whichever comes first, and hires of two commute; each worker's hire stands alone |
| `POST /api/employment/end` | ordered | each item alone | `hire-worker` | contends with the time logged and the pay run on the days after the last ([conflicts](../../../../_corpus/doc/conflicts.md#a-workers-time-and-pay-rest-on-their-employment)); each worker's leaving stands alone |

Its command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Their labels in `shared/models/commands.ts` declare
`atomic` false: a hire of several workers applies each one its handler
and guards let stand, and a leaving of several each one. A call of
several is one entry, signed once; a call of one is the entry it always
was.

Each form on a person's page declares its fields beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a hire's
`address`, `name` and `job`, its `contract`, one of permanent,
fixed-term and apprenticeship, its `start`, a date, its `hours` a week,
its `working` circle and the first device's `key`, each required, and
its `until`, a date, and the device's `label`; a leaving's `address` and
`until`, its last day, a date, both required; an attached record's
`record`, a file, which a page uploads and a body posted as JSON does
not carry. So `cella employment hire --help` lists them, and a flag or a
field none declares is refused before anything is signed.

A hire carries the worker's first device and enrols it in its own
transaction, so a worker signs their own writes from their first day,
member or not. Changing a contract, and a salary set from the shell, are
not built; the salary is the `payslip` feat's.

## Attachments

A worker's employment records, such as their signed contract and its
amendments, are attachments on the worker, core's
([blob](../../core/feats/blob/index.md#attachments-socket)). Employment
declares a worker's attachments socket in its models,
`attachments('workers', 'hire-worker', 'payroll')`
(`shared/models/worker.ts`), and plugs it from
`server/drivers/pg/007-attach.sql` by `blob.lets_attach`, finding a worker's
circle and the person their record concerns by `employment.holding`:
whoever holds `hire-worker`, its own power, over a worker's circle
attaches a record to `workers/<address>` by blob's own command,
`blob:attachment:attach`, its blob of class `payroll` about the worker,
kept five years (Code du travail, art. L3243-4), member or not.
Employment writes no attach command, guard or fold of its own: blob's
guard and circle-person's judge the write. No graft links a worker to a
file: the record's retention class rides on the attachment. The log
commits to the record's name and BLAKE3, never its bytes. A worker's
page offers the attach form in their Work tab, as the people
collection's `attach` write.

The records are read behind the worker's own read: a viewer who reads
the worker reads its attachments, and one who cannot reads neither
them nor their bytes (`cella test e2e attachments`).

## Powers

| Action | Power | Lanterne |
|---|---|---|
| hire | `hire-worker`, no limit | Camille, as manager |
| leaving | `hire-worker`, no limit | Camille, as manager |

`002-powers.sql` registers the hire's in `cella.power`, and
`010-leaving.sql` the leaving's: whoever hires ends a contract too, and
core's circle-person checks it, both judged over the root circle, whose
a worker's record is. What a hire costs is the salary's,
which the `payslip` feat holds, so the power has no limit. Its
attachments socket names `hire-worker` too: Camille, as manager,
attaches a worker's records.

## Guards

- `employment.hires`, on `employment:worker:hire`: the write recorded the
  hire on the verdict date, with the contract its payload names; it
  names a working circle that is not the root circle, and one the
  scope holds; and it made the
  worker a plain member of that circle from the verdict date, the
  circle membership the worker keeps.
- `employment.ends`, on `employment:worker:end`: the write set the
  contract's last day to the day its payload names, a day on or after
  the hire was recorded and on or after the verdict date; and the
  circle membership the hire gave runs no
  later than the day after it.
- `employment.carries`, on `employment:worker:hire`: the hire enrolled the
  device its payload names, under the worker's address, on the verdict
  date and by no device; a hire with no device is refused, so no one is
  hired unable to sign.
- `employment.employed(address, day)` and `employment.employed_in(address,
  month)`: whether a worker is employed on a day, or on any day of a
  month; the grafts that join employment read them. Employment registers
  no power on them: a worker logs their own time, claims their expenses
  and, once employed a year, applies to join by what the org grants the
  members of their working circle, whose member the hire makes them, or
  the law gives the members of a circle as a legal mandate; and its
  standing below is what keeps one gone from counting there, from the
  day after their contract's last
  ([legal mandates](../../core/feats/circle/index.md#legal-mandates)).
- `employment.standing(person, circle, day)`: why the circle membership
  a hire gave does not count on a day, or null where it bars nothing,
  registered with core's circle-person as the membership feat's is
  ([the working circle](#the-working-circle)).

Each guard's conditions are employment's rules, declared
once as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
write hired the worker on its day, on the contract it names; the hire
names a first device; and the leaving set the last day it names, on or
after the hire and on or after its own day. Two guards judge a hire,
so each names its own rules;
that the hire enrolled the device reads core person's record, and that
it named no root circle, named one the scope holds and made its worker
a member of the one it
names, and that a leaving ended that circle membership, read core
circle's, rules marked `sqlOnly`, their `WHEN`s SQL's alone. The driver,
`server/drivers/pg/rules.ts`, lists each guard employment registers
with the columns its rules read. `_tests/conformance.test.ts`
(`cella test conformance employment`) holds each guard's `WHEN`s equal to
its rules compiled and its `THEN`s to their words, the `sqlOnly`
rule's among them, and refusing and allowing as `decide` does, in the
same words, over generated states. Each guard says its rule's words,
its reason and its fix, the device by its key's first 16 digits, and
never the worker, whose address is a person's, so a refusal reads the
same in the preview and from the notary: `the worker is hired with no
first device. Hire them with the key of their first device.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Schema

`employment` (`server/drivers/pg/`): `employment.worker`; `employment.employed`,
`employment.employed_in`, `employment.standing`, `employment.hires`,
`employment.carries` and `employment.ends`. The app role may select,
insert and update a worker's last day; the guards role may select. A
worker's `membership` names core's seat by its id and no foreign key,
since none crosses out of a slice but to its owning circle, a grantee
and core's people.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's,
the assembly's, unless the write that makes it names another. A hire
makes the root's worker and names no circle: `employment` registers
`employment:worker:hire` the root's by design
(`circle.register_rootward`), so the guard of enabling lets it whatever
the root enables.

## Personal data

The register's copy of a worker's name is personal data of class
`payroll`, registered by their address (`003-personal.sql`): the register
of the staff keeps it five years after they leave (Code du travail, art.
R1221-26, not verified on Légifrance, which refuses the box). The person's
own name is the person's, of class `profile`. The address is the
pseudonym every entry names them by; the job and the contract are the
org's. A hire's payload commits to the name, the key and the device's
label, and to the person's name where the hire enters them new.

## Folds

`employment:worker:hire` (`employment.fold_hire`, `server/drivers/pg/006-folds.sql`,
[folds](../../../../_corpus/doc/architecture/commands.md#folds)) inserts the worker and their contract as
the entry carries them, their name as its commitment, hired on the
entry's day; core's person folds the person it enters and the device
it enrols, so a hire's entry carries the version of core's person's
`entered` and `enrolled` beside its own `hired`, all three registered
in `006-folds.sql`. The circle membership the hire made, its entry
carries under `members` by core circle's own keys, `{ joined: [{ seat,
circle, member }] }`; the fold keeps its seat as the worker's
`membership` and calls core's `circle.fold_members`, which makes it
from the entry's day as the write did.

`employment:worker:end` (`employment.fold_end`, `010-leaving.sql`) sets
the worker's last day to the one its entry names, and calls
`circle.fold_members` on what it carries under `members`, `{ parted: [{
seat, until }] }`, the circle membership the hire gave ending on the day
after the last; its event is `left`. A hire's event, `hired`, is at v2,
which carries the circle membership it made; one written at v1 made
none, and its upcaster makes it so.

Its evolve (`shared/models/evolve.ts`) makes a worker from its
domain events as its fold does: hired under the address its entry
names, of the job, contract, days and minutes it keeps, hired on the
entry's day, their name as the commitment the log keeps, and the circle
membership it made; and left, their last day the one its entry names.
Core circle's evolve makes the circle memberships each carries, read by
its own keys, which the shell hands it by naming employment's ops. It refuses
what `employment.worker` refuses: a hire of a worker there, a job left
empty, a contract it does not know, a contract running backward, a
fixed-term one or an apprenticeship naming no last day, and minutes
outside a week's. `step` makes the same worker unjudged, and `breaks`
says why one it leaves would be refused, which the hire judges before
it writes. An erasure of a worker's `payroll` data takes their
name's commitment, as the fold takes it. Its circle, the assembly's,
which no entry names, it leaves out. It replays a log from the workers
its founding carried, each event upcast from the version its entry was
written at, as the notary stamped it (`$v`), to the latest before
evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to
`employment.worker`, row for row, each commitment as the fold applied
it ([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice employment`) folds a
fixture log by its fold and replays it by evolve, and finds the same
workers; `_tests/against.test.ts` holds that the comparison
names a worker the replay misses, one it holds alone and a changed
column.

## Handlers

- `hire` (confluent), and `hiring`, one item's write: brings the person
  in (`entering`, the person's), records the contract on the verdict date
  with the register's copy of the name, and enrols the first device
  (`enrolling`, the person's), and makes the worker a member of their
  working circle (`joining`, core circle's);
  submits `{ worker, job, contract, start, until, minutes, hired, key,
  name, working, members }`, the name committed. The member signs the
  request with the key in lower case, as the payload restates it. A
  contract it does not know, a key that is not 32 bytes in hex, or one
  enrolled already, the root circle named as the working circle, and
  a working circle the scope does not hold (the Staff port's `holds`), are
  refused before it reaches the notary.
- `end` (ordered), and `ending`, one item's write: loads the worker, one
  not there or one its reader cannot read refused; refuses a contract
  that ended before the verdict date and a last day after the
  contract's; evolves the worker by `left` and judges it as the hire
  does, a last day before the contract starts, the hire was recorded
  or the leaving's own day
  refused; writes the last day and ends the circle membership the hire
  gave on the day after it (`parting`, core circle's); submits `{
  worker, until, members }`.

`hire`, which the api calls `hireWorker`, its verb and its entity, takes
a list: it maps each item to `hiring`, the write a hire of
one makes, and runs them as one call (core db's `call`), each item
alone, in its own savepoint, so one item's load sees what the items
before it wrote, and a second hire of one worker in a call is refused
as a hire of a worker there is. Each item (`server/handlers/hire.ts`)
loads, decides, evolves and appends, as expense's claim does
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)). The load
reads the worker the command names and the write's verdict date, and a
hire of an address that is a worker's already is refused there. A hire
makes a worker from none, so its version is that there is none. Decide
reads the command as the domain event its entry will be, the worker's
name the commitment the notary makes as it settles, evolves it from
none by employment's evolve (`shared/models/evolve.ts`), and
judges what it leaves: a worker breaking what `employment.worker`
holds is refused, a job left empty, a contract running backward, a
fixed-term one or an apprenticeship naming no last day, and minutes
outside a week's, each in words that say how to fix it; then
employment's rules (`shared/models/rules.ts`), hired on the
verdict date, on the contract it names, with a first device. Only then
does the hire write: the person brought in, the worker appended, the
device enrolled. The append inserts the worker evolve made, their name
as the command gives it, the vault keeping it, only where no worker
holds the address still, so a hire racing another of the same worker
changes no row and is refused. The guards still judge the write as the
notary settles it, the authority.

The handler reaches the database only through one port, `Staff`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the write's transaction: to load the worker an address names
as evolve holds them, with who writes, the verdict date and the root
circle; to append the worker evolve made, with the circle membership
the hire gave; and to write the last day a leaving set, only where the
last day is still as loaded. Its pg driver,
`server/drivers/pg/staff.ts`, holds their SQL; the api binds the
handler to it (`server/api/writes.ts`), so the shell and every
write a test calls take no port. Its query by address, `worker(db,
addresses)`, takes the addresses it reads and returns their workers,
one the reader cannot read or that is no worker left out. Bringing the person in and enrolling
their device are core person's writes, `entering` and `enrolling`, and
making and ending the circle membership core circle's, `joining` and
`parting`, called on the same transaction.

## Tests

`cella test slice employment`: `_tests/worker.test.ts`, employed
from the first day to the last, both included, on a day and in a month; a
contract that runs backward, or a fixed-term one with no end, refused;
`employment.hires`. `_tests/hire.test.ts`, `employment.carries`:
the hire's device, and a hire with none refused.
`_tests/hiring.test.ts`, the hire's handler: it writes the
worker evolve makes, which its entry replays to, column for column; a
hire of a worker there and one breaking what `employment.worker` holds
are refused before anything is written; and an append over a worker
another write hired since the load is refused, the person and the
device it brought in rolled back with it; a call of several is one
entry, signed once, applying each hire the handler lets stand, its
refusals by place with their reasons, and a call where nothing applied
is no entry; a hire makes its worker a member of their working circle,
and one naming the root circle is refused. `_tests/leaving.test.ts`,
the leaving's handler and `employment.ends`: it writes the last day and
ends the circle membership the hire gave on the day after it, which the
log replays to; a later last day, a contract that has ended and a last
day before the hire are refused. `_tests/standing.test.ts`,
`employment.standing` through `circle_person.counts`: the circle
membership a hire gave counts from the contract's first day to its
last, a lapsed fixed term's no longer, and another circle membership of
theirs in that circle, or a lead's tenure there, still counts.

## Shell

The people are core's person's, so the employment adds to the `people`
collection rather than owning one. Each row gains the Worker chip,
employed or left, to filter and group by, with the job, the contract and
the day employed beside it; the New form gains a hire with the worker's
first device and their working circle, under "Hire", its action `plural` (`@cella/org-db`): the
form's post calls `hireWorker` with one item and answers its write's outcome,
and a post of `items`, over REST or by `send`, calls it once with them
all, answering 200 where any applied and 422 where none did, each
refused item by its place with its reason ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)). A person's page gains their contract and
the days it runs among its properties, and all of it, the time it asks
too, said in a sentence in a Work panel of its overview, whose footer
opens their Work tab,
and its days in the activity, and a
Work tab: their employment records, core's attachments socket on the
worker, each opening its bytes, and another attached; what the grafts
joining employment fill, their payslips (`employment-payslip`); and its
own panels, where they are a worker. The Hire form offers as the
working circle each circle its reader reads but the root circle, the
day's and the circles both its `about`. The leaving is drawn on no page
yet: it is posted over REST, `POST /api/employment/end`, or by `cella
employment end`.

Neither of its forms predicts its result ([immediate
intent](../../core/libs/ui/index.md#immediate-intent)): Hire makes a
worker, and Attach, core blob's own command, an attachment and its
blob, each a record no page shows before it stands, as a create is
until devices make ids of their own; each shows once it settles, its
button pending as any write's is and a refusal said beside it. So its
extension of a person's page declares no `intends`.

The panels are a socket, `panels` in `./models`, which a plugin owned
by another feat fills: each plug is drawn with `{ person, data }`, the
person's address and its owner's own part of the page, what the owner
serves on core's people, so the owner alone reads its schema and the
plugin holds only the plug ([how a plugin
acts](../../../../_corpus/doc/architecture/plugins.md#how-a-plugin-acts)). A
worker's months are timesheet's, by `timesheet-employment`'s
`hoursFor`. Without a plugin, or for a person never employed, the
panels draw nothing.

## Code

Employment is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the worker, their contracts and their terms, the hire and the leaving, their actions and their rules, its domain events and their evolve, and its `panels` socket; `./models` |
| `server/ports/` | interfaces | `Staff`, what its handler needs of storage |
| `server/handlers/` | handlers | `hire`, a call of hires, and `hiring`, one hire's write, and `end`, a call of leavings, and `ending`, one leaving's write, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Staff` port over `employment.*`, its reads of each person's employment and the day, its rules compiled to its guards' SQL, and its folded workers compared for replay equality |
| `server/api/` | api | its slice on core's people, its writes bound to the pg driver, its published query and its analytical contract; `./api` |
| `client/components/` | components | `Hire`, `Contract` and `Panels`: the hire form, with the worker's first device, the Work panel saying a person's contract, and the Work tab's plugs |
| `client/api/views/` | app | its views by core's specs: it owns no collection of its own, so declares none, and extends core's people, `extensions`, with the Worker chip, the job and contract columns, the Hire form and the contract, overview and Work tab's blocks on their page; `./app` |

## Lanterne

Twelve workers, all on permanent contracts of 35 hours: the four
founders hired on 1 March 2021, everyone else six months to a year
before the assembly admitted them, Paul until he left on 30 November
2025, and Inès, a junior developer hired on 1 September 2025, employed
and not yet a member, her contract attached to her worker record by
Camille as manager. Each is a member of their working circle by their
hire, Web, Brand, Marketing or Operations
(`apps/org/fixtures/lanterne/employment.toml`), beside a lead's tenure
there: Inès of Web since 1 September 2025, and Paul of Brand until the
day after he left.

## Queries

Its published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/008-queries.sql`, read as their reader reads them, under the worker's row-level policies: `employment.staff`, each worker's job, contract, days and weekly minutes by address, their name core person's, and `employment.contracts`, each worker's contract, the day it starts and the day it ends, if it does. A graft joining the employment feat reads it only through them, never its table ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): employment-membership, employment-payslip and employment-timesheet, their guards as `cella_guards`, who reads the whole, so employment publishes no guard query. Whether a worker is employed on a day, or in a month, is `employment.employed` and `employment.employed_in`, which a graft calls. They are declared among its calls, in `server/api/queries.ts`, and the web shell serves each as any query.

The grafts joining employment call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `employment.employed`, whether a worker is employed on a day and `employment.employed_in`, and in any day of a month. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `employment.workers` to the analytics shell: each worker's job, contract and days, by address; their name is core's person's. It is scoped by `circle`, the circle that owns the worker's row, and by `address`, whose row it is. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside it, `employment.readable`, in `server/api/readable.ts`: each worker its reader reads, their address and their circle, reading as its reader, by which a command that names a worker loads them as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
Under the worker's row-level policies, as `employment.staff`, a person who has left reads their own row through it and no other.
