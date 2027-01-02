+++
title = "employment-membership"
updated = 2027-01-01
+++

The way from employee to member: a worker's candidacy, the probation
they serve before the assembly rules on their admission and the shares
they pledge, and where each person stands on that way. Declared by the
`employment` feat, it sits at the app, the lowest node that holds both
feats it joins, and reads the core person they share. Profile 1.1's cycle:
hired, a probation, then a member vote and a capital subscription
([users](../../../../_corpus/doc/users.md)). After a year's
employment an employee applies to join by their own right
(`apply-membership`): the application, `membership:member:apply`, puts
the motion to admit them to the assembly
([membership-motion](../membership-motion/index.md)),
and their candidacy opens after it. No one opens another's candidacy,
the employer neither.

## Schema

`employment_membership` (`server/drivers/pg/`):

- `employment_membership.candidacy`: a worker, the probation's first and last
  day, both included, the shares they pledge, and the day it was opened;
  one to a worker, with no foreign key into either feat. A candidacy
  opened on an application runs from the worker's hire to the day before
  they applied.
- `employment_membership.path`: every person who is a worker or a member,
  by name, with their hire, their probation and pledge, their invitation, application, admission and exit,
  and their stage: `employee`, `candidate`, `invited`, `member` (active
  or suspended) or `gone`. It reads as its reader.

The app role may select and insert candidacies; the guards role may
select.

The graft keeps no link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): a
candidacy is a record of its own, a worker's probation and pledge,
commented `'record: …'`, and no row of it only links a worker to a
member. So it names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's,
the assembly's, unless the write that makes it names another.

## Commands

| Action | Label | Power | Atomic | Why |
|---|---|---|---|---|
| `employment-membership:candidacy:open` | confluent | `apply-membership` | each item alone | a fact, once to a worker: two openings of one candidacy cannot both stand, whichever comes first |

A candidacy is this graft's own record, in the circle of the contract
it is of, judged there by `apply-membership`, and binds nothing past it
but its worker, a person, which is no end. Its one end is the contract,
its record's own: `001-employment-membership.sql` registers the
payload's `worker`, read by `employment_membership.owning(id)`, the
circle of their contract through employment's `employment.contracts`,
by `apply-membership`, so the contract's circle is judged as the
contract holds it, and declares the same `worker` a member by
`circle_person.register_unbound`, which binds no membership ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`employment-membership:candidacy:open` judges its power over the
worker's own circle, read by
`employment_membership.owning_worker(jsonb)`, the one
`employment_membership.owning(id)` reads, never over a circle its
payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: an opening of several candidacies opens
each one it can. A call of several is one entry, signed once; a call of
one is the entry it always was, as the reaction to an application makes
it. Its api names the write `openCandidacy`, its verb and the entity it
writes. Its read of a person's path takes the addresses it reads and
answers one value for each, in their order, none for one on no path.

`001-employment-membership.sql` registers the power in `cella.power`, and the
core's guard checks it: `apply-membership`, the SCOP SARL's legal
mandate to the members of every circle, or a mandate the org grants
elsewhere. The op registers
whose record it concerns, the worker its payload names, read by
`employment_membership.whose(jsonb)` (`circle.lets_own`, `006-own.sql`),
so core's guard on the power judges whose it is: a mandate scoped to
its holder, the law's or the org's, covers only the actor's own
candidacy.

## Guards

- `employment_membership.serves`, on `membership:member:apply`: the
  applicant has been employed a year by the verdict date, their hire a
  year or more before it, and is still. The year is this guard's, not a
  value of the policy that grants the right
  ([legal forms](../../../../_corpus/doc/forms.md)).
- `employment_membership.opens`, on `employment-membership:candidacy:open`:
  the worker applied on the verdict date, and the candidacy was opened
  on that day as the payload names it, from their hire to the day
  before, pledging shares. That it is the actor's own is core's guard on
  the power's, as the op registers whose record it concerns.

Each guard's conditions are employment-membership's rules, declared
once as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
the order each guard tries them; a candidacy's span and shares compare
field by field, as the rules do. The driver, `server/drivers/pg/rules.ts`,
lists both guards with the columns their rules read, and
`_tests/conformance.test.ts` (`cella test conformance
employment-membership`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does, in the same words, over generated states. Each guard
says its rules' words, their reasons and their fixes with the days and
the status it read, and never the worker, whose address is a person's,
so a refusal reads the same in the preview and from the notary: `the
applicant was hired on 2026-09-01: an employee applies to join after a
year's employment, from 2027-09-01. Apply a year after the hire.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

`employment-membership:candidacy:open` (`employment_membership.fold_open`,
`server/drivers/pg/004-folds.sql`, [folds](../../../../_corpus/doc/architecture/commands.md#folds)) inserts the
candidacy as its entry carries it, opened on the entry's day.

Its evolve, `shared/models/evolve.ts`, makes the same candidacies from
its own domain event, `opened`, from the candidacies the founding
carried, one to a worker: a second opening of a worker's candidacy is
refused, as the candidacy's key refuses it. Its op's entries carry the
version of `opened`, registered in `004-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

- `open` (confluent) loads, decides, evolves and appends, as expense's
  grafts' handlers do
  ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
  `server/handlers/open.ts`. It first loads the worker as its reader,
  before the write's transaction, and one not there, or one the actor
  cannot read, is refused there in the words a worker not yet hired is,
  "the candidacy names no worker yet". Inside, it loads the worker the
  command names, with
  their hire and circle, their membership, their candidacy and who
  writes on the verdict date; a worker not hired before that day is
  refused there, and so is a second candidacy, which the candidacy's key
  would refuse. It reads the command as its domain event, `opened`, by
  the actor on the verdict date, from the hire to the day before,
  pledging the shares named, and evolves the candidacy by it; judges the
  candidacy evolve leaves by employment-membership's rules, refusing in
  the rule's own words; and appends it, submitting
  `{ worker, from, to, shares, opened }`. The guard judges the write
  again as the notary settles it, the authority, and core's guard on the
  power refuses one for someone else.
- `opened`, the reaction to `membership:member:apply`: the applicant's
  candidacy, opened by `open`, signed by the applicant as their own
  write by the same right, pledging the shares their application did.

## Tests

`_tests/candidacy.test.ts` (`cella test slice employment-membership`): each
person's stage, one candidacy to a worker, an application refused
before a year's employment or once the contract has ended, and an
opening whose record is the worker its payload names, which `opens`
judges on its other rules alone.
`_tests/evolve.test.ts`: a fixture log folded by its fold and replayed
by its evolve gives the same candidacies, row for row, from the
candidacies the founding carried. `_tests/conformance.test.ts` replays a
fixture log holding `opened` at every version through its upcaster
chain into its evolve. The people scenario (`cella test e2e people`)
proves a candidacy refused for someone else, by core's guard on the
power, and for one who has not applied.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: the workers through employment's `employment.contracts` and the members through membership's `membership.roster`, each reading as its reader, so `path` shows a person's hire and membership only to whoever reads them. Its guards, `serves` and `opens`, read them through the same queries as `cella_guards`, who reads every worker and member, so they need no guard query. `_tests/reads.test.ts` holds that a reader in no circle reads no one's path, and a worker reads their own.

## Shell

Adds to each person their stage on the way to membership, a hidden column
of the people collection; and to a person's page, under Joining, their path to
membership, step by step, the day they were hired and the day they
applied. The application itself is offered by membership-motion.

## Code

Employment-membership is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the candidacy and each person's path, its action, its rules and its evolve; `./models` |
| `server/ports/` | interfaces | `Candidacies`, what its handler needs of storage |
| `server/handlers/` | handlers | `open`, taking a list, and its reaction `opened`, a call of one, each handed its port, and `opening`, one item's write |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Candidacies` port over `employment_membership.candidacy`, the worker, their membership and candidacy loaded and the candidacy appended; its reads of each person's stage and path; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice on core's people, its write and reaction bound to the pg driver, and `against`; `./api` |
| `client/components/` | components | `Path`, a person's path to membership |
| `client/api/views/` | app | what it adds to core's `people` collection; `./app` |

Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

Everyone hired after the founding was a candidate from their first day,
for six months to a year, pledging 20 shares, and admitted the day after
their probation ended, each proposed by a member. Inès's year ran from 1
September 2025 to 31 August 2026; she was invited on 30 September.
