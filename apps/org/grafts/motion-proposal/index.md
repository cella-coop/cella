+++
title = "motion-proposal"
updated = 2026-11-20
+++

Motions weighing proposals: which proposals a motion weighs, at which
revision, which one it adopts, and what came of each; and the adoption a
passing motion carries out. Declared by the `proposal` feat.

A motion weighs none, one, or several competing proposals. It adopts at
most one, by one action of the `proposal` kind naming a revision, and
weighs the others beside it; it is decided by its own procedure, for or
against adopting that one, so a motion's rules, its roll, its quorum,
consent or a majority, stay the motion feat's. A proposal it weighed and
did not adopt is open again: its authors revise it, and a later motion
weighs it again at its new revision.

## Schema

`motion_proposal` (`sql/`):

- `motion_proposal.consideration`: a proposal a motion weighs beside the
  one it adopts, the motion and the proposal by their ids, the revision
  it weighs and the day, in the motion's circle, which its write names.
- `motion_proposal.considered`: every proposal a motion weighs, a view:
  the one its `proposal` action adopts (`adopts`), read from the motion
  feat's action, never copied, and those its considerations add.
- `motion_proposal.weighing`: those an open motion weighs, so the
  proposal is under consideration.

The app role and the guards role may select them; the app role inserts
considerations. Each reads as its reader, so a reader who may not read a
proposal of another circle sees the motion weigh it by its id alone.

It registers with the motion feat (`sql/001-motion-proposal.sql`): the
`proposal` kind a motion carries, `Adopt a proposal`, its argument a
revision the New form picks from those this graft adds to the motions'
`about` (`proposals`); `proposal:proposal:adopt` in `motion.cites`, with
`adopt-proposal`, a collective mandate of the motion's circle, to which
the motion feat attaches `motion.carried` and `motion.mandated`; its
guard on what a motion asks by `motion.register_ask_guard`, so a motion
put by any write is judged the same; and that the close may be followed
by the adoption (`cella.lets_follow`).

## Actions

| Action | Label | Power | Why |
|---|---|---|---|
| `motion-proposal:proposal:consider` | confluent | `propose` | a fact: a motion weighs a proposal once, until its first stance fixes what it weighs |

Weighing a proposal on a motion needs `propose`, the participant's, in
the motion's circle, and a seat there that counts on the day: whoever
may put a motion of a circle may have it weigh a proposal.

## Guards

- `motion_proposal.asks`, on `motion:motion:propose` and every action
  that puts a motion: a motion adopts at most one proposal (`m-2026-031
  adopts 2 proposals, and a motion adopts at most one: adopt one and
  weigh the others beside it`), named by a revision, `p-3@2`, of a
  proposal published, neither adopted nor withdrawn, at its latest
  revision (`p-8@1 is not p-8's latest revision: weigh p-8@2`), weighed
  by no other open motion (`weigh_flaw`).
- `motion_proposal.considers`, on `consider`: the motion is open and no
  stance is given, since what a motion weighs is fixed once its members
  vote, as its actions are; the actor is seated in its circle; it does
  not weigh the proposal already; and the proposal passes `weigh_flaw`.
- `motion_proposal.adopts`, on `proposal:proposal:adopt`: the cited
  motion adopts this proposal at this revision.
- `motion_proposal.withdraws`, on `proposal:proposal:withdraw`: no open
  motion weighs the proposal, since its members are deciding on it; it
  may be withdrawn once that motion closes.

## Reaction

On `motion:motion:close`, in the close's transaction: where the motion
passed, the proposal its `proposal` action names is adopted at the
revision it names by the proposal feat's `adopt`, an effect citing the
close and the motion, its actor whoever closed it, judged by its guards
(`handlers/consider.ts`). A motion that did not pass makes no write: the
proposals it weighed stay open, not adopted.

## Folds

A consideration folds by `sql/001-motion-proposal.sql`, inserting the
row its entry names on its day. What a motion adopts is its action,
which the motion feat's fold writes, and the adoption is the proposal
feat's write, which its own fold applies.

## Shell

- On a motion's overview, after its proposal, Proposals considered: the
  proposals it weighs, the one it adopts first, each at its revision,
  whether it is put to adopt or beside it, and its outcome, weighing,
  adopted or not adopted. While the motion is open, no stance given,
  and the reader seated in its circle, a field picks one more proposal
  to weigh, posted by Weigh proposal in the footer.
- On a motion's Proposals tab, which the motion feat names and this graft
  fills, each proposal it weighs in full at its revision, one after
  another, the one it adopts first, saying where its authors have revised
  it since.
- On the New motion form, `Adopt a proposal`, with the open proposals'
  latest revisions that no open motion weighs.
- On the proposals, each one's stage, `considering` while an open motion
  weighs it, and the motion weighing it, and their board by stage; on a
  proposal's overview, Motions, every motion that weighed it with the
  revision, how it was put and its outcome, so a proposal not adopted
  months ago shows what came of it; and its property Under consideration
  while one does.

## Lanterne

`m-2026-001` adopts `p-1@1` and weighs `p-2@1` beside it
(`fixtures/lanterne/graft.motion-proposal.toml`); `m-2026-002` adopts
`p-3@1` and is rejected; `m-2026-003` adopts `p-3@2` and passes.
