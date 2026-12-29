+++
title = "Guards"
updated = 2026-12-28
+++

# Guards

A guard lives at the lowest level that owns it: in a feat if it concerns
only that feat's collection, in a graft if it concerns a relationship, and
in a node's core only if it spans everything below that node.
`cella check feats` refuses a graft's guard on an op of a feat it does
not join; whether a guard sits at the lowest level that owns it no tool
can see, and review holds it.

- A payment beyond an invoice's total leaves a credit owed to the client,
  rather than being refused: the invoice feat's guard, since the payments
  are part of its collection.
- Nothing posts into a closed period: the `account-transaction` graft's.
  The period is an account's and the entry a transaction's; neither feat
  sees both, and the graft that resolves an entry's lines to accounts does.
- A surplus split adds up to the surplus: the returns feat's. That the
  members approved it is the `motion-returns` graft's, and that the
  year's books are closed `account-returns`'s.
- An actor holds a power by a mandate covering the record's owning
  circle: one guard on every command with a power, core's graft
  `circle-person`'s (`circle_person.empowered`), since who may act is
  core's to say ([circles are core](feats.md#circles-are-core)); whether a
  scope covers a circle is core's rule (`circle.covers`), and no slice
  checks a scope again ([commands](commands.md)).
- A feature's write in a circle that has not enabled it is refused: one
  guard on every op a feat or a graft registers a power for, core
  circle's (`circle.enabling`), since what a circle enables is core's
  to say as who may act is; it judges each feat the op concerns, a
  graft's every one it joins, in the circle of its own end, read from
  the set of circles the power guard judges it over (`cella.owning`):
  the circle of the record the write concerns, which every such write
  names, its record's, a graft's the circle of the feat's record it
  attaches to, and the circle of each record a graft's link binds past
  it, each end's feat judged in its end's circle and every other feat
  in the record's; it refuses a write naming none unless its feat
  registers its op the root's by design (`circle.rootward`), and
  refuses neither core's writes nor the motion feat's own
  ([features](../../../apps/org/core/feats/circle/index.md#features)).

A guard is SQL in its owner's schema (see [SQL](sql.md)). The notary runs
every guard that attaches to an ordered write, those of the feat and of the
grafts it touches; it holds no guards of its own beyond the primitives. How
guards are composed and adopted is in [trust](../trust.md#guards).

## Early and actionable

Consistency is enforced always: no write commits a state a guard would
refuse. And a guard protects members from a failure as early as it can,
and tells them how to mitigate it:

- **As early as its terms are known.** Where what a write will need is
  known before it is made, the guard that judges it runs then too, by
  the same SQL function, never a copy, and again when the write is made:
  a motion's terms are checked when it is proposed and again at its
  close, so a member learns at the proposal what the close would refuse.
- **Actionable.** A refusal's reason says what is wrong and what would
  fix it, with the values it read: the statutes' minimum and the shares
  asked, or the closed month and the first open one; never only that
  the write was refused. A reason the log keeps names no person.

No tool can see whether a guard runs as early as its terms are known or
says what would fix it; review holds both. That a reason names no person
is *enforced* by `tools/reasons.mjs`, through `cella check feats`: no
sentence the SQL builds by `||` from prose shows a column or payload field
that holds a person (a member, a holder, a worker, an author) or
`cella.actor()`, and no `refusal` template in TypeScript nor `RAISE
EXCEPTION` in a trigger shows one, nor a `refuse(format!(..))` or `#[error]` text in
apps/org's Rust crates (their `#[cfg(test)]` items skipped) a
placeholder naming a subject, an actor, a member, a person or a signer.
A record id that is a person's, a value reached through a variable or a
tuple variant's field in Rust, or a
column whose name does not say it holds one, it cannot see; review
holds those.
