+++
title = "motion-returns"
updated = 2026-12-25
+++

A year's distribution and the motion of the assembly that approves its
split; the work share's terms, a rule the members adopt by motion, and
the motion that adopted it.
Declared by `returns`.

## Schema

`motion_returns` (`server/drivers/pg/`):

- `motion_returns.approval`: each distribution and the motions
  moving to approve it, a view of the actions of the `distribution` kind.
  A draft moved again, after a motion that failed, has both; approving
  it cites the one that passed. It reads as its reader.
- the `distribution` kind of action, "Approve a year's distribution",
  registered by `motion.register_carries`, with the drafted distributions as its
  options (`distributions`).
- the work share's terms are no action of their own: a rule whose values
  are named `returns_…` is adopted as any policy, by the motion feat's
  `policy` action, and copied into terms by the reaction below.

The actions are the motion feat's rows, so the graft reads them and
keeps no copy. The app role and the guards role may select.

The graft keeps no table, so it holds no circle of its own ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): a motion
moving to approve a distribution reads where its action reads, in the
motion's circle.

## Reads

motion-returns reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): motion's `motion.docket` and `motion.actions`, and returns' `returns.adopted_terms` and `returns.drafted`, each reading as its reader. `motion_returns.approval` reads as its reader too, so a reader sees a motion moving to approve a distribution only where they read the motion's action. Its guards read them too, run as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Guards

- `motion_returns.approves`, on `returns:distribution:approve`, and on
  `returns:distribution:distribute` and `returns:part:employ`, which
  follow the approval citing its motion: the cited motion moved to
  approve this distribution.
- `motion_returns.asks`, on `motion:motion:propose`: each rule the
  motion would adopt that marks a value named `returns_…` makes sound
  terms (`returns.terms_flaw`: the five shares marked, each at most all,
  the weights adding up to 100), applies from the first day of a fiscal
  year, and replaces the rule of the latest terms, if any; and no policy
  it would end is one terms copy, since terms are replaced, never ended.
- `motion_returns.asks_to_approve`, on `motion:motion:propose`:
  each action to approve a distribution names a draft not yet approved.
- `motion_returns.adopts`, on `returns:terms:adopt`: the cited
  motion adopted the rule the terms copy.
- The four actions are registered by `motion.register_cite` with their powers, so `membership-motion`'s
  `carried` attaches to them: the motion closed and passed on its roll.
  Their labels name the powers they register with them, collective
  mandates of the motion's circle: `adopt-policy` for the terms adopted,
  `approve-distribution` for approving, the
  distribution and the credits of shares that follow an approval.
  The motion is each op's whole authority: none holds a power of its
  own or binds an end, the policy `returns:terms:adopt`'s guards read
  among them, so `tools/guarded.mjs` lists each apart, in `unpowered`,
  with why ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

Each guard's conditions are motion-returns' rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order: the cited motion is there, and the rule the
terms copy is one its policy action adopted. Which of the motion's
actions moves to approve a distribution, and what a proposal asks of the
returns terms and the drafts, read several records, so that rule and
`asks` and `asks_to_approve` whole are `sqlOnly`. Each guard from
rules says its rule's words, its reason and its fix with the values it
read, a `sqlOnly` rule's among them, the motion, the distribution and
the policy as the payload names them, so a refusal reads the same in
the preview and from the notary: `motion m-11 does not approve
distribution 2025. Cite the motion that moved to approve it.` The
driver, `server/drivers/pg/rules.ts`, lists each guard motion-returns
registers, and `_tests/conformance.test.ts` (`cella test conformance
motion-returns`) holds each guard's `WHEN`s equal to its rules compiled
and its `THEN`s to their words, and refusing and allowing as `decide`
does, in the same words, over generated states
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A proposal folds by `server/drivers/pg/005-folds.sql`
([folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1. What a motion asks to approve
is its action, which the motion feat's fold writes and `approval` reads,
so this fold writes nothing: it checks each action to approve a
distribution names a draft not yet approved, as
`motion_returns.asks_to_approve` judged it when it was proposed, and
refuses otherwise, saying what it found.

Its evolve, `shared/models/evolve.ts`, makes what `approval` reads of a
proposal from its own domain event, `approving`, which it reads of each
`motion:motion:propose` by the part of the entry its fold reads: each
action of the `distribution` kind, by its motion and its place among
the motion's actions, and the distribution it names, from the actions
the founding carried; it refuses an action to approve naming no
distribution, as the fold does, and leaves whether the draft is still
unapproved, the returns feat's, to the fold's check. The entries of
`motion:motion:propose` carry the version of `approving`, registered in
`005-folds.sql` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to `approval`, by each
distribution's and motion's count, over every e2e scenario folded
([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
The graft has no command of its own, so no handler loads, decides,
evolves and appends: its reaction changes the returns feat only by
calling its published write.

## Reaction

On `motion:policy:adopt`, in the adoption's transaction: a rule whose values
are named for the returns feat is copied into terms by the returns
feat's `adoptTerms`, called with one item, an effect citing the adoption, its actor whoever signed it,
and citing the motion (`server/handlers/terms.ts`). Any other policy is copied
nothing, and no write is made.

The graft declares no command of its own, so no label of its declares
`atomic`. Its reads of approvals and of adoptions take the ids they
read, of distributions, terms or motions, and answer one list for each,
in their order, read in one query
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Tests

`_tests/terms.test.ts` (`cella test slice motion-returns`): a
proposal adopts a work share rule only as sound terms from the first of
a year, replacing the latest, and ends none; copying terms cites the
motion that adopted the rule, never another. `_tests/approval.test.ts`:
approving cites the motion that moved to approve the distribution, never
another; a draft moved again is approved by either
motion moving to, and a proposal moving to approve no draft is refused;
the four actions cite a motion, and the distribution and the credits that
follow an approval are judged by the motion it cites.
`_tests/evolve.test.ts`: a fixture log of proposals, their motions and
actions written as the motion feat's fold writes them, folded by its
fold and replayed by its evolve gives what `approval` reads, row for
row, from the actions the founding carried. `_tests/conformance.test.ts`
(`cella test conformance motion-returns`) replays a fixture log holding
`approving` at every version through its upcaster chain into its
evolve.

## Code

Motion-returns is laid out ([laid out](../../../../_corpus/doc/architecture/package.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | an approval, an adoption, its rules and its evolve; `./models` |
| `server/ports/` | interfaces | `Terms`, what its reaction needs of storage |
| `server/handlers/` | handlers | `adopted`, the reaction to an adoption, handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Terms` port (`terms.ts`), whether a policy is a rule the work share's terms read; its reads of approvals and adoptions, by the ids they are handed, and of drafts; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its reaction bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Approve` |
| `client/api/views/` | app | its extension of the distributions, bases and motions collections, which the shell mounts; `./app` |

Its reaction reaches the database only through the `Terms` port, opened
on the connection it is handed
([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds to a distribution's page the motion approving it, and the Approve
form, which posts the returns feat's write citing that motion; to the
returns terms' page the motion that adopted their rule; to a motion's
page the distribution it approves and the terms its rules made; and to a
new motion's form the drafted distributions it may move to approve.
Approving shows the distribution approved at once, predicted by the
distribution's page, the returns feat's own command's evolve on the
distribution it shows; the parts it fixes, which the server works out,
and the approval's motion marked approved show once it settles, so its
extension declares no `intends` ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Lanterne

m-2026-006, a majority of the assembly closed on 20 June 2026, approves
the 2025 distribution by its action; a later year's is
moved by a motion of the `distribution` kind. The statutes' returns
terms are the founding assembly's rule `m-2021-001/44`, adopted with the
statutes on 1 March 2021.
