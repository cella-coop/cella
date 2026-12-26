+++
title = "expense-membership"
updated = 2027-01-01
+++

Whose an expense is, by name. The expense feat holds the claimant's
address, as a timesheet entry does; this graft names them, member or
not. Who may claim is whom the org grants `claim-expense` to, which
core's guard on every power checks, and that the claim is the actor's
own `expense.captures`'s, so this graft refuses no claim; it holds an
approval to its mandate's budget ([circles](#circles)). Declared by
`expense`.

## Schema

`expense_membership` (`server/drivers/pg/`): `claim`, each expense with its claimant's
and decider's names, read from core's person. The graft writes nothing of the expense feat's. It reads as its reader, so it shows the claims on the expenses its reader reads.

It reads the feats it joins only through their published queries, expense's `expense.claims` and membership's `membership.roster` ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: `claim`, and the approvals a budget sums, `approved` and `unlike`, read each expense as their reader, and the inbox's `expenses` reads each expense waiting on its reader through `expense.claims`, the day it was submitted among its columns, and its claimant's name through `membership.roster` and core's people. The budget's guard runs as `cella_guards`, which reads every expense, so it sums every approval of the approver's, and needs no guard query. `_tests/claim.test.ts` (`cella test slice expense-membership`) holds that a reader in no circle, whose claim it is not, reads no claim.

## Circles

A mandate's budget, spent by the expenses its holder approves
(`002-approved.sql`). A budget is a total over a month or a year;
approving an expense spends it. It needs core's mandate and seat and the
expenses the member decided, so it lives here.

- `expense_membership.approved(member, day, per)`: what a member
  approved of expenses over the month or year of a day, in cents of the
  org's base, which a budget is in; `unlike(member, day, per)` names
  the currencies of those approved in any other.
- `expense_membership.within`, on `expense:expense:approve`: the actor
  holds `approve-expense` on the verdict date through a mandate with no
  budget, or through one whose budget their approvals over its period,
  this one included, stay within. That they hold the power at all, and
  within its limit for the one expense, is core's guard on every power.
  One mandate must allow the approval whole: one with no budget, or one
  whose period holds approvals in the base alone and stays within its
  budget; a budget never sums unlike currencies, and foreign exchange is
  not yet supported, so a period holding another currency is refused,
  naming it, never passed by a second mandate's budget. Its body is
  `allows(actor)`, the guard `allows` of the write's actor.

`within` reads the actor's mandates, those their seats hold on the
verdict date (`circle_person.holds`), and every expense they approved over
each one's period, authority and several records, and is no `SELECT
CASE`, so its conditions are no rule's: its driver,
`server/drivers/pg/rules.ts`, lists it `sqlOnly` with why, and its rules,
`shared/models/rules.ts`, are none ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)).
`_tests/conformance.test.ts` (`cella test conformance
expense-membership`) holds every guard it registers listed, and no
`THEN` of a guard from rules saying words of its own, there being none
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).
Still, `within` says its reason and its fix as a rule would, with the
values it read, the period, the currencies, what the approvals come to
in minor units of the base and the budget, never the approver: `the
approver's approvals this month come to 42 in minor units of EUR,
beyond their approve-expense budget of 30. Have it approved by someone
whose approve-expense budget allows it.` `_tests/claim.test.ts`
holds those words.

A budget is spent per holder of the mandate: each lead has their own
1 000 € a month. The guard runs under the log's head lock, so two
approvals by one member are judged one after the other. Budgets over
other spending, such as a circle's purchases, come with the writes that
spend them.

In the shell, the graft adds to the acting member's inbox each expense
submitted by someone else that they may approve today, holding
`approve-expense` within its limit for the expense's total, and each
approved one they may reimburse, holding `reimburse-expense`; one in
another currency than the base waits only on a mandate with no limit,
as core's guard judges it, never on its total compared with a limit in
the base. Whether an
approval stays within their budget is `within`'s, judged when they
approve. In Lanterne, Hugo approves Sofia's 180 € proofs within his
1 000 € for October; a further 960 € plotter repair is beyond it, and
Camille approves it within her 2 000 € limit as manager.

## Tests

`_tests/claim.test.ts` (`cella test slice expense-membership`): a
claim is named for its claimant, an invited worker's as a member's, and
for who decided it; no guard of this graft's is on the capture, and no
trigger on the expenses; a budget sums only the approvals in the base,
and names the currency of an ISK one beside them; one mandate clear of
krónur but over its budget and another within its budget but holding
them refuse the approval between them, and a third that is both allows
it.

## Calls

The graft declares no command. Its read of whose an expense is and who
decided it, `claim`, takes the expenses it reads and answers one for
each, in their order, null for one it cannot read, in one query for the
call; the inbox's rows are the acting member's. It is held by
`tools/calls.mjs` ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Code

Expense-membership is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | who claimed an expense and who decided it, and its rules, none |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its reads of an expense's member and decider and of the expenses waiting on a member; and its guard, listed `sqlOnly` |
| `server/api/` | api | its slice; `./api` |
| `client/api/views/` | app | its extension of the expenses collection, which the shell mounts; `./app` |

It has no handler, and so no port; its guard is in `server/drivers/pg/`.

## Shell

Adds the claimant's name to each expense, which the text filter finds;
the board's cards and the expense's page show the member, and the page
who decided it, as people, the expense's own fields, so the drawer never
names one person twice. A person's expenses are a jump in their page's
Related, by the expense's member.

## Lanterne

Sofia, Thomas, Chloé and Léa have each claimed one in October; in the
people scenario Inès, employed and no member, claims one by the grant to
Web's members, the working circle her hire names.
