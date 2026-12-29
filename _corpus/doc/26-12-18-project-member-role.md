+++
title = "A project member role, or a circle per project: a memo, 18 December"
updated = 2026-12-18
+++

# A project member role, or a circle per project

> A memo for the operator's question of 18 December, raised by filing
> an expense or an invoice onto a project
> ([the graft-bindings stream](https://corpus.pub/workshop/cella/stream/26-12-17-every-graft-command-registers-each-end-it-binds-and-cella-check-flows-holds-them-to-flows-json)).
> It keeps policy apart from mechanism, weighs two ways of holding a
> power over one project inside cella's RBAC, and ends in one question.

## Policy and mechanism

**Policy** is who may charge a project: its project members, finance,
anyone. It is the coop's: a motion grants the power to whichever role
the coop picks, as every mandate is granted
([mandates](../../apps/org/core/feats/circle/index.md#mandates)).
Neither way below writes it into code. Today charging an invoice to a
project asks `issue-invoice`, and rebilling an expense to one
`claim-expense`, each over the record's own circle; neither asks a power
over the project. A power for it, which this memo calls `charge-project`
(a name it coins), is granted like any other.

**Mechanism** is how a role can carry a power over one project and not
over every project of its circle. Cella grants a power to a role, never
to a person, and who holds a role is a tenure, a person in a role in a
circle ([seats](../../apps/org/core/feats/circle/index.md#seats)). A
mandate's scope today is a circle, `own` (the circle its holder holds
the role in) or the whole coop, so no mandate covers one project alone.

A **project member** is a member of the coop placed on a project, its
lead among them: membership-project joins the two, so every project
member is a coop member first, and the role names the project, never
the coop. Today the project members are rows in membership-project
(`membership_project.lead`, `membership_project.member`), which no
grant reaches.

## (i) A project member role, one tenure per project

A project member role, and a project lead role beside it, are declared
once, as a role template; each placement on a project is a tenure of
that role naming the project it is held for, RBAC's parameterized role.
A mandate gains a scope that reads that project, "the project its holder
holds the role for", as `own` reads the circle, and core's guard judges
it against the project an op binds.

- **Core's contract.** A tenure gains the record it is held for, a
  Ref, and a mandate's scope one more value; core's guard judges that
  scope by the record an op binds, which the graft ops already register
  ([permission propagation](architecture/grafts.md#permission-propagation)).
  The contract only expands.
- **membership-project.** Its lead and member rows become tenures,
  written by calling core's published tenure write, so the graft keeps
  its commands and stops keeping their state.
- **Role count.** Two roles, whatever the number of projects; the
  tenures grow with the placements.
- **Gain.** A project stays a record of its circle, with no governance
  of its own; the same template serves a task's assignee or a meeting's
  chair later.

## (ii) A circle per project

Each project is a circle, and its project members are that circle's
members; a mandate scoped to the circle covers the project.

- **Core's contract.** Unchanged in shape.
- **Starting a project.** A circle is created by the assembly's motion
  (`create-circle`), so a project would need a motion, or a new power to
  create a circle without one.
- **Governance.** Every circle carries a procedure, a participant role,
  the features it enables and its layout; each project carries them
  all. Circles never nest, so a project's circle stands beside its
  owning circle, not inside it, and the project's record and its circle
  are two things kept in step.
- **Role count.** A participant role per project circle, and a circle
  per project in every list of circles.
- **Gain.** No new concept: a project member is a circle member.

## The question

How does a role carry a power over one project alone: (i) a project
member role whose tenure names its project, with a mandate scoped to
that project, or (ii) a circle per project? **Recommended: (i)**, since
a project is lighter than a circle, needs no governance of its own, and
the contract only expands.
