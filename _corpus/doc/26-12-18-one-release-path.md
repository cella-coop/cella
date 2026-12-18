+++
title = "How a total of members' figures is released, one path for every feat: a research memo, 18 December"
updated = 2026-12-18
+++

# How a total of members' figures is released

> A research memo for the operator's question of 18 December on how a
> graft's shared total reads the feat it sums
> ([the shared-sum stream](https://corpus.pub/workshop/cella/stream/26-12-17-a-graft-s-shared-sum-reads-its-feat-through-a-published-query)):
> "5 seems subtle. I think we also have an analytics view which would
> likewise benefit from deep thought about this. I agree that feats
> should be able to publish anonymization requirements. But I wanna know
> how this looks like in a world where stats aggregated across feats. My
> take: this warrants a small research job, exploring modern approaches
> to privacy-preserving analytics, anonymity, etc." The research itself,
> by the laptop, is [its page](https://claude.ai/artifact/Syt4U8Lf9MTVkEGXqmRpmh);
> this memo keeps what it found and what the operator ruled on it, the
> same day at about 20:10 CET: "yes to d."
> [The disclosure study](disclosure.md) stays the ground it builds on.

## The question

Five grafts read a feat's tables for a total every reader sees, each
through a view that reads as its owner: expense-project's `spent`,
invoice-project's `invoiced`, project-timesheet's `burn`,
payslip-returns' `work_share` and returns-timesheet's `time_share`.
Postgres reads a reader's view nested in an owner's view as the reader,
so neither published read the 14 December ruling names serves them: a
published query keeps too few rows, and a guard query is read only in a
guard. The research page weighs four options, (a) to (d); option (d)
gives every such total one path, the one the analytics port already
takes for a counted view.

## What was ruled: one release path

Option (d) replaces (a), (b) and (c).

- **A feat publishes each person's part of what it lets out**, its
  contributions, and a **default floor** beside them: the fewest
  contributors and the largest shares a total of them may carry. Only
  core's release check reads the parts; no report, page or graft does.
- **A total reads exact to whoever can read all its rows.** Elsewhere it
  is shown where the coop's disclosure values allow, and withheld
  otherwise.
- **One privacy unit**, the core person, whichever feats a total
  draws on.
- **The strictest of the inputs' values** binds a total that draws on
  several feats, and it is **tested on the released cell's own
  contributors**, never on each input apart.
- **A pairwise difference check in the port**: two cells a run releases
  over the same measure are checked on their difference as on a cell, so
  a total is never worked out by subtracting one shared total from
  another.
- `spent` and `burn` route through the port. `work_share` and
  `time_share` are releases by right, through a definer function that
  filters to its reader's right. `invoiced` holds no personal figure, so
  it carries no floor.

## Lanterne's values

The operator ruled these userland, Lanterne's defaults, set by its
disclosure rule and not by the platform:

| Total | Read exact by | Elsewhere |
|---|---|---|
| `invoiced` | everyone | no floor |
| `spent` | the project's members and finance | at least 3 contributors, the largest at most 80 % |
| `burn` | the project's members | at least 5 contributors, the largest at most 50 % |
| `work_share`, `time_share` | whoever reads the distribution | not shown, a release by right |
| payslips | whoever reads all their rows | at least 8 contributors, the two largest at most 80 % |

## When a floor binds

The operator ruled it the same evening, at about 20:20 CET: "I agree
there are legitimate exceptions, and the law is definitely something we
want to comply with." A coop is free by default: its disclosure rule
loosens or removes any floor by motion, so radical transparency is a
first-class choice. Two exceptions bind whatever a motion says:

- **A person outside the motion's electorate**, as an employee or a
  trial member without a vote, a volunteer or a contractor, keeps the
  feat's floor on their own figures, unless they opt in themselves,
  one by one.
- **A legally special category**, as health under GDPR article 9 (sick
  leave, a disability adjustment) or a wage garnishment, keeps its
  floor, never loosened by motion. A feat marks which of its parts are
  special.

## Out of scope now

A noise mode inside a coop, and the protected unit of a federation's
figures.
