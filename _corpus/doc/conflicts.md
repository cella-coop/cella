+++
title = "Conflicts"
updated = 2027-01-01
+++

# Conflicts

Every action in org's `commands.ts` files, paired against the invariants and the
other writes it can contend with, to test its label. The test for each pair
is the same: run it in both orders, then ask what breaks if both writes
were confluent. A write may be confluent only if every invariant it touches
holds in any order; it is bounded if the only thing that can break is a
right running out; otherwise it is ordered. Each invariant is owned at the
lowest level that sees all of it ([architecture](architecture/guards.md)).

This page recommends; the labels themselves change only in `commands.ts`, by
decision. At rung 1 nothing reads a label to run its write differently
([trust](trust.md#three-kinds-of-action)): every write still takes the
server's one synchronous path, and each verdict below comes from the
feats' and grafts' own triggers and locks, not from the label. Lanterne's
state is that of 24 October 2026.

## The verdicts

| Action | Label | Verdict |
|---|---|---|
| `person.enrol` | ordered | **applied**: ordered against revoke ([keys](#a-revoked-key-signs-nothing-new)) |
| `person.revoke`, `person.recover` | ordered | right |
| `circle-person:agent.add` | ordered | right: an agent's address is unique in the scope, so of two adds at one address the second is refused, and who answers for its operator is read on the verdict date, so an add after the actor's tenure ends is refused ([bringing an agent in](../../apps/org/core/grafts/circle-person/index.md#bringing-an-agent-in)) |
| `circle:seat.add`, `.remove` | ordered | right; **applied**: core's circles' seats; both decided |
| `circle:circle.arrange`, `circle:feature.arrange` | ordered | right: each replaces the org's whole layout of features, at the root, from the one its entry says it was, so two arrangements do not commute; the first by the motion it cites, the second at once by a holder of `arrange-features` over the root ([features](../../apps/org/core/feats/circle/index.md#features)) |
| `circle:circle.show`, `.hide-item`, `circle:group.show`, `circle:item.hide` | ordered | right, on its one row: each sets one row of a circle's, a group of the layout it shows or a menu item it hides, keyed by the circle and the group or the item, its entry carrying the row and what it was (`was`), read under the circle's lock. Ordered, not confluent: two opposite writes of one row do not commute, nor does a show before an arrangement drops its group against one after, so a write whose `was` is stale, as one that changes nothing, is refused and its fold compares `was`. The order is only on the row: writes of two rows need none between them, and none needs an order over the whole listing, as an arrangement does; the first two by the motion they cite, the others at once by a holder of `arrange-features` over the circle. An arrangement dropping a group or a menu item drops every circle's row of it in its own write, so a row written after it of what it dropped is refused, naming the layout's groups and items |
| `circle:circle.enable`, `circle:feature.enable` | ordered | right, on its one row, as a group's shown: each sets whether a circle enables one feature, its own setting apart from what it shows, its entry carrying the row and what it was (`was`), read under the circle's lock, so a write whose `was` is stale, as one that changes nothing, is refused and its fold compares `was`; the first by the motion it cites, the second at once by a holder of `arrange-features` over the circle |
| `motion.policy.adopt`, `.end` of a mandate | ordered | right; **applied**: decided, by a circle holding a mandate to issue it under, or the assembly, core's mandate copied or revoked in the same write ([mandates](../../apps/org/core/feats/circle/index.md#mandates)) |
| `circle.message` | confluent | right |
| `document.create`, `.edit`, `.comment` | confluent | right |
| `document.version` | confluent | **applied**: declared; two saves are two versions, numbered under a lock |
| `document.adopt` | ordered | right; **applied**: the comment now names the adopted version, not the draft |
| `account.draw` | bounded | right; **applied**: a member's own, on the draw limit granted them ([capital](#capital-is-paid-in-and-repaid-by-the-statutes)) |
| `account.terms.adopt` | ordered | right: decided, citing the members' decision; the capital's clauses |
| `returns.distribution.approve` | ordered | right; **applied**: decided, citing the assembly's decision ([surplus](#a-surplus-is-split-once-and-as-the-law-requires)) |
| `returns.distribution.distribute` | ordered | right: the approved split posted once, decided, following the approval and citing its motion ([surplus](#a-surplus-is-split-once-and-as-the-law-requires)) |
| `returns.part.employ` | ordered | right: an associate's part employed in shares once, decided, following the distribution and citing its motion ([work share](#the-work-share-divides-as-the-years-terms-say)) |
| `returns.terms.adopt` | ordered | right: decided, citing the members' decision; never over a year already approved ([work share](#the-work-share-divides-as-the-years-terms-say)) |
| `returns.terms.draft`, `returns.distribution.draft` | confluent | right: registers, the latest draft standing until it is adopted or approved; a draft after that is refused ([surplus](#a-surplus-is-split-once-and-as-the-law-requires)) |
| `account.period.open` | ordered | right: the months follow one another, so a month opens after the one before it ([closed period](#nothing-posts-into-a-closed-period)) |
| `account.period.close` | ordered | right |
| `account.capital.pay` | confluent | right: a deposit; payments commute, and at rung 1 none passes what is owed ([capital](#capital-is-paid-in-and-repaid-by-the-statutes)) |
| `account.capital.spread` | confluent | right: the associate's own register, the latest standing |
| `account.capital.repay` | ordered | right: each repayment once, in its turn and not before its day |
| `transaction.post` | confluent | **applied**: one write replaces `credit` and `.debit`; an entry's balance is checked on the entry alone |
| `transaction.pay` | confluent | right: entries commute; it is a write money leaves the bank through, under its own power, and a post touches no cash account; **applied**: `.payroll` is gone, pay runs post through `payslip` |
| `expense.capture`, `.submit` | confluent | right: the member's own facts |
| `expense.approve` | bounded on the approver's budget | right ([expenses](#an-expense-is-decided-once-within-a-budget)) |
| `expense.refuse`, `.reimburse` | ordered | right: one decision per expense, one payment |
| `expense-project:expense.rebill` | confluent | right: a register |
| `payslip:run.generate`, `.approve`, `.pay` | ordered | right ([pay](#a-pay-run-reads-approved-time)) |
| `transaction.adjust` | ordered, `base: 'corrected'` | **applied**: the decision is now a circle setting, not part of the label |
| `invoice.issue` | bounded | right; rung 2 needs late-write guards |
| `invoice.send` | confluent | right |
| `invoice.payment` | confluent | right; **applied**: overpayment is a credit owed, not a refusal; same reference merges |
| `invoice.void` | ordered | right |
| `contact.add`, `.update`, `.archive` | confluent | right: field registers, the client role one of them; **applied**: erasure wins ([erasure](#erasure-wins)) |
| `contact.erase`, `membership.erase`, `person.forget` | ordered | right: a tombstone against every later value |
| `membership.invite`, `person.profile` | confluent | right; **applied**: an invitation is taken up by its link; erasure wins |
| `membership.link` | confluent | right: links are facts; the first taken up ends them all |
| `membership.accept` | ordered | right: it enrols a first device, ordered against revoke as `person.enrol` is ([membership](#membership-changes-are-decided)) |
| `membership.admit`, `.suspend`, `.exclude`, `.withdraw` | ordered | right; **applied**: each decided but the withdrawal, the member's own right; an admission settles inside its motion's close ([admission](#an-admission-settles-with-its-close)) |
| `motion.propose` | confluent | right; **applied**: what it decides is fixed with it, before any stance |
| `motion.vote` | confluent | right at rung 1; **needs a parent at rung 2** |
| `motion.close` | ordered | right; **applied**: a passing close admits and seats in its own verdict |
| `motion:message.post` | confluent | right: messages commute, each its author's, ordered by receipt; a closed motion takes none, as it takes no stance ([who votes](#who-votes)) |
| `project.create`, `project:milestone.add`, `.complete`, `project.archive` | confluent | right; rung 2 numbers milestones by device ([work](#work-is-registers)) |
| `project.budget` | ordered | right: against the shares ([shares](#a-share-never-exceeds-the-budget)) |
| `membership-project:project.share` | bounded on the budget | right |
| `task.create`, `.move`, `.complete` | confluent | right: field registers, the last writer wins |
| `membership-task:task.assign`, `project-task:task.file` | confluent | right: registers |
| `contact-invoice:billing.link` | confluent | right: a register, the last writer wins; an invoice bills one client; **applied**: the contact holds the client role when the link is made, read in the same transaction, so a link after the role is cleared is refused and one before it stands |
| `contact-project:project.link`, `invoice-project:invoice.link` | confluent | right: registers, as `contact-invoice`'s |
| `timesheet.log`, `timesheet:period.submit` | confluent | right |
| `timesheet:entry.correct` | confluent | right: a correction only lowers an entry, so two of one leave the lower in either order; against an approval, as a log ([time](#no-time-goes-into-an-approved-month)) |
| `timesheet:period.approve` | ordered | right: it fixes which entries were approved ([time](#no-time-goes-into-an-approved-month)); **applied**: within what the approver's mandate covers ([scope](#a-mandate-covers-what-its-scope-names)); any person sits in a circle, member or not, so a worker who is no member is approved within their working circle; one whose seat counts nowhere, by any holder of the power |
| `employment.hire` | confluent | right: a fact; two hires of one worker cannot both stand, whichever comes first ([employment](#a-workers-time-and-pay-rest-on-their-employment)) |
| `membership:member.apply` | confluent | right: a fact, once to a person, the employee's own after a year's employment, and only before they are a member; the motion it puts is a proposal, confluent as any |
| `employment-membership:candidacy.open` | confluent | right: once to a worker, their own on their application, and only before they are a member |
| `document-membership:version.read` | confluent | right: the member's own register, its first day standing |
| `meeting.schedule`, `.minute` | confluent | right: a fact, and idempotent |
| `meeting:item.add`, `.move`, `.remove` | confluent | right: an item's place is its own register; fixed by the hold ([meetings](#a-meeting-is-held-once)) |
| `meeting.hold`, `.cancel` | ordered | right: one of them stands, and the hold fixes the agenda and who came |
| `meeting-membership:attendance.mark`, `.record` | confluent | right: a register per member; fixed by the hold |
| `file.upload` | confluent | right: a fact, the uploader's own; two uploads commute ([files](#files-are-facts-and-imports-are-the-writes-they-carry)) |
| `expense-file:expense.attach`, `blob:attachment.attach` | confluent | right: facts, a file attached once; a receipt is refused once its expense is refused or reimbursed |
| `import:run.record` | confluent | right: the importer's own record; each line is the write it carries, with that write's label |
| `account-transaction:entry.carry` | confluent | right: entries add up in any order, and an account two carries open keeps the first's label |

## Nothing posts into a closed period

Owner: the `account-transaction` graft. The period is an account's, the
entry a transaction's; only the graft sees both. Every write that posts an
entry contends with `account.period.close`: `transaction.post`, `.pay`
and `.adjust` directly; `invoice.issue`, `.payment` and `.void` through
`invoice-transaction`; `account.draw` and `returns.distribution.distribute`,
`expense.approve` and `.reimburse`, `payslip:run.approve` and `.pay`
through their grafts; and `account.capital.subscribe` and `.withdraw`,
which follow an admission and an exit. An admission never waits on the
books: where the day's period is not open, it settles, and the
subscription that follows it is refused, saying so.

| Pair | Post first | Close first | Both confluent |
|---|---|---|---|
| any post vs `period.close` | the entry is in the period, which then closes with it | the entry is refused for that period | an entry lands in a period already closed and declared; the VAT return and the books disagree |

`period.close` works like `motion.close`: it fixes, by receipt order,
which entries made the period. That lets every post stay confluent or
bounded while the close alone is ordered. At rung 1 the graft's trigger
reads the period row `FOR SHARE` and the close updates it, so Postgres
serialises a post against a concurrent close.

`period.open` contends only with what follows it: a post dated in a
month not yet open is refused, and posts once it opens; a month opens
only after the one before it, so two openings received out of order
refuse the later month, where both settling would leave the books a
month they skip.

**Rung 2.** A post made offline and dated in a period that closed before
it arrived needs a late-write guard. The accountant's practice is the rule
to adopt: the entry is refused for its period and re-dated into the first
open one, flagged as late.

**Lanterne.** Julien closed September on 5 October. Had Yusuf's phone,
offline at Clairval on 30 September, queued the 180 € plotter repair dated
that day, it would land on 6 October and post in October, flagged.

## An entry is balanced and permanent

Owner: the `transaction` feat.

`transaction.credit` and `transaction.debit` were seedling's single-sided
transactions. In double entry every entry both debits and credits: a
supplier payment debits `401` and credits `512`; an invoice payment debits
`512` and credits `411`. A "credit" write that is confluent and a "debit"
write that is bounded cannot describe one balanced entry, and which label
an entry gets would depend on which side the caller chose to name.

The spending authority `debit` carried (`bounded('share')`) was the same
right `account.draw` spends. Two writes spending one share could each pass
the check alone and together exceed it.

**Applied.** One write, `transaction.post`, confluent: an entry's balance
is checked on the entry alone, and sums of entries commute. The authority
to take money out is the writes' that carry their own right: `pay`, a
member's `account.draw` on their limit, an expense's reimbursement and a
pay run's payment.

`transaction.adjust` posts a correcting entry. Two corrections of one
entry contend: both settle and the books are corrected twice.

| Pair | First settles | Second | Both confluent |
|---|---|---|---|
| `adjust` vs `adjust` of the same entry | the entry is corrected | refused: its base moved | the error is reversed twice |
| `adjust` vs `period.close` | as any post | as any post | as any post |

Ordered is right, but `decide: 'majority'` was not: an assembly vote for
every reversing entry makes the monthly close unworkable, and nothing in
the conflict needs one. **Applied.** The order comes from the base
(`ordered({ base: 'corrected' })`): an adjustment names the entry it
corrects and its current correction. Whether a correction also needs a
decision is the circle's rule, a parameter, not the write's type.

**Lanterne.** `je-0028`, the August VAT return, carries negative amounts
and a zero line. Julien corrects it with one reversing entry and one
correct entry; Hugo, reviewing on his laptop, must not be able to post a
second reversal of the same entry.

## Payments never exceed the total

Owner: the `invoice` feat; the payments are its collection.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `payment` vs `payment` | both recorded | both recorded | the same transfer recorded twice, or two payments that together exceed the total |
| `payment` vs `void` | void refused: a payment arrived | payment lands on a voided invoice | a voided invoice with cash against it; the credit note reverses revenue the client paid |

Payments are facts from the bank: refusing one does not return the money.
A confluent payment cannot uphold an upper bound, and an ordered one would
refuse a transfer that already happened. **Applied.** The invariant is
stated as a reading rather than a refusal: an invoice paid beyond its
total shows the excess as a credit owed to the client, refunded or
applied elsewhere. The same bank reference recorded twice merges into one
payment, which removes the common case.
[Architecture](architecture/guards.md) stated the guard as a refusal; it now
reads this way.

`void` is ordered against the payments: it settles only if no payment's
receipt precedes it. A payment that arrives after is an unapplied credit.
Both labels are right.

**Rung 2.** Julien records Vélo Solidaire's second 1 980 € on his phone in
a dead zone while Camille voids 0051 at the studio: the void settles, the
payment arrives later, and 0051 shows 1 980 € owed back or carried to its
reissue.

**Lanterne.** 0050 was voided the day after issue with nothing paid, so the
void settled and posted the credit note `je-0026`.

## Who votes

Owners: the `membership-motion` graft for membership (admitted, suspended,
exited); the roll of a circle's motion needs seats too, which are
core's, counting as the membership feat says. The roll, and whether a motion passes on it, are
the `motion` feat's ([the roll](../../apps/org/feats/motion/index.md#the-roll)).

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `motion.vote` vs `motion.close` | the vote counts | the vote is too late | the outcome changes after it was announced |
| `motion.vote` vs `membership.suspend` / `.exit` | the vote counts if suspension follows close | the vote is dropped | a suspended member's vote decides |
| `motion.close` vs `membership.admit` | the new member was not on the roll | the new member is on the roll | the roll depends on which server saw what |
| `motion.close` vs `circle:seat.add` / `.remove` | as admit | as admit | as admit |
| `motion.vote` vs `motion.vote`, same member | the later receipt counts | the later receipt counts | — |
| `motion:message.post` vs `motion.close` | the message is part of the deliberation | the message is refused: the deliberation is over | — |

**Applied.** The roll is fixed at the proposal: the members holding a
seat in the motion's circle on the day it was proposed, of whom
those active at the close count. It is closer to a ballot list and harder
to game than a roll read at the close. The labels hold: votes confluent,
close, admit, suspend, exit and seats ordered. The procedure, its
share of the votes cast and its quorum, is fixed with the proposal too,
and a procedure any motion names cannot change, so the close counts
by the terms the members saw. Messages are confluent: the close orders
them as it orders stances, and none outlives it.

**Rung 2.** "A member's latest stance counts" uses receipt order, which is
not signing order once one member has two devices offline. Hugo objects on
his laptop on 21 October and consents on his phone on the 23rd; if the
phone syncs last, his consent stands, as intended; if the laptop's queue
syncs last, his old objection wins. A stance should name the stance it
replaces, as an adoption names its base; two stances with the same parent
are concurrent, and the member is asked to restate. A vote signed offline
before the deadline and received after the close does not count.

**Lanterne.** Seven consents and Hugo's latest consent are in on
d-2026-012. Inès is not on its roll: her admission is what it decides.

## A mandate's limit

Owner: the membership feat, through `circle_person.may(actor, power,
cents, about, day)`, which reads mandates (the `circle` feat's), seats (its own)
and whether the member is active (the `membership` feat's). It spans every
feat that spends, but org's core may read no feat's schema; each feat
names the power its actions need in `cella.power`, a core registry, and the
graft attaches its guard to every action listed, as `motion.cites` does for
the roll.

| Pair | Spend first | Revoke first | Both confluent |
|---|---|---|---|
| `expense.approve` vs the end of a mandate policy | the approval stands | refused: no power | someone without authority spends |
| spend vs `circle:seat.remove` | the spend stands | refused | as above |
| spend vs `membership.suspend` / `.exit` | the spend stands | refused | as above |
| `expense.approve` vs `expense.approve`, one budget | both, if the budget covers both | both, if it covers both | the budget is overspent |

The spend is bounded, the revocation ordered: a revocation stops new
shares, and spends within a share already granted stand. The loss a
revocation cannot stop is bounded by the share, which is the point of the
label. Both labels are right.

Lanterne's mandates carried `max_amount` with two meanings: Julien "pays
suppliers up to 3 000 €" (a cap per write) and a lead "spends up to
1 000 € a month for the circle" (a budget). A cap per write is a
permission check; a budget is a share that runs out. **Applied.** A
mandate names them apart: `limit` caps a single write, in cents;
`budget`, with `per` ("month" or "year"), caps a cumulative total over a
period. **Applied**: a budget is enforced on the writes that spend it,
by the graft that sees the mandate, the seat and the spend:
`expense-membership` sums what the approver approved over the
budget's period, this approval included. Two approvals by one member are
judged one after the other under the log's head lock.

**Rung 2.** A lead's phone holds the circle's share offline; a revocation
cannot reach it until it syncs. What it spends meanwhile stands, up to the
share. Shares should be small and expire.

**Lanterne.** Hugo, as Brand's lead, approves Sofia's 180 € print proofs
on the train while coordination revokes his `approve-expense` mandate:
the approval stands, his remaining 820 € is gone at the next sync.

## Circles never nest

Owner: the `circle` feat.

No write places a circle, so no pair of writes can make a cycle: a
circle has no parent, and what is under it is what it issued, the
mandates' provenance, whose own pairs are the mandates' (a grant or a
revocation, each an ordered adoption or end of a policy, read under the
log's lock with `circle.narrows`).

## A revoked key signs nothing new

Owner: the `person` feat; signatures are checked at ingress, before any guard.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `person.revoke` K vs a write signed by K | the write stands | the write is refused | a thief's writes count |
| `person.revoke` K vs `person.enrol` signed by K | the new device stays enrolled | the enrolment is refused | a stolen key enrols a device that outlives it |
| `person.recover` vs `person.recover` | the second refused | the first refused | two new keys for one address |
| `person.recover` vs `person.revoke` | as two orderings | as two orderings | an attacker's recovery survives the member's revocation |

`enrol` was labelled confluent, but it is not: enrol-then-revoke and
revoke-then-enrol end differently, and the first order lets a stolen key
plant a device the revocation does not touch. **Applied**: `enrol` is now
ordered. Enrolment is rare and cheap to order. The alternative, revocation
cascading to every key the revoked key enrolled, also revokes devices the
member enrolled legitimately.

Recovery is ordered, rightly; it should also open a window in which any
current key of the member cancels it.

**Rung 2.** Writes signed offline by a device before its revocation and
received after are refused; the member re-signs them from another device.

**Lanterne.** Hugo's old laptop was revoked on 12 May 2026. Had it been
stolen, an enrolment it signed on the 11th would still stand under the
current label.

## An adoption names what was read

Owner: the `document` feat for the base; that a motion approved the
adoption is the `document-motion` graft's.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `document.edit` vs `document.adopt` | the edit is in the draft, not the version | the edit is in the draft, not the version | no conflict: a version is an immutable frontier |
| `adopt` @2 vs `adopt` @3, same base | @3 refused: base moved | @2 refused | the adopted text depends on arrival order |
| `adopt` vs `motion.close` | adopt waits on the outcome | adopt settles if the outcome passed | adopted without consent |

The labels are right. The `commands.ts` comment "refused if that moved on" read
as if editing the draft refuses an adoption; it does not, and must not, or
no living document could be adopted. What must not have moved is the
adopted version (`base: 'adopted'`). **Applied**: the comment and the doc
now say so.

A decision names the content it adopts by its canonical hash
([trust](trust.md#what-a-motion-adopts)), so a version saved later with
other content cannot ride on its consent, and one saved at the same
frontier, holding the same content, can.

**Lanterne.** Malik keeps editing the rate card after d-2026-011 names
version 2 by its hash; if the decision passes on 9 November, version 2 is
adopted as read.

## Invoice numbers are gapless and chronological

Owner: the `invoice` feat.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `issue` vs `issue`, one series | the next number | the next number | duplicate numbers |
| `issue` vs `period.close` | as any post | refused for the period | an invoice dated in closed books |
| `issue` vs the end of the mandate policy for `issue-invoice` | stands | refused | issued without the power |

Bounded is right. At rung 1 the server holds the only series. **Rung 2**
gives each device a series of its own, and three things need guards first:

- an invoice is dated when issued and cannot be back-dated into a closed
  period; one issued offline whose period closed before it arrived is
  voided and reissued, not re-dated;
- a lost device leaves unused numbers: the gap is declared in the log;
- French law allows several series only if each is continuous and
  chronological, and some countries allow none: check before rung 2.

**Lanterne.** F-2026 runs to 0055. At rung 2, Julien's phone might hold
F-2026-J-0001 onwards for invoicing at a client's.

## A surplus is split once, and as the law requires

Owners: the `returns` feat for the sums and the floors it sees, and the
lifecycle; the `returns-transaction` graft for the legal reserve's,
which needs the books, and the entry; `account-returns` for the closed
year; the `motion-returns` graft for the approval.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `distribution.approve` vs `distribution.approve`, one year | the second refused | the first refused | the surplus is split twice |
| `distribution.approve` vs `motion.close` | waits for the outcome | settles if it passed | split without the assembly |
| `distribution.approve` vs the year's last `period.close` | refused: the year is open | settles | a split of a surplus not yet final |
| `distribution.approve` vs a post to `1061` or to capital | the floor was read before it | the floor reads it | the legal reserve's 15 % waived on a reserve or a capital that moved |
| `distribution.distribute` vs `distribution.distribute` | the second refused | the first refused | the split posted twice |
| `distribution.distribute` vs `distribution.approve` | refused: not approved | settles | a split posted before the assembly approved it |
| `distribution.draft` vs `distribution.approve` | the approval splits the draft | the draft is refused: the split is approved | a split changed after the assembly approved it |
| `distribution.draft` vs `distribution.draft`, one year | the later stands | the later stands | — |

All ordered; right. **Applied**: the floors are those of loi n° 78-763
du 19 juillet 1978, art. 33, read on Légifrance in its text in force since
2 August 2014: 15 % to the legal reserve until it reaches the highest
amount the capital reached (1°), a development fund (2°), at least 25 %
to the workers (3°), and interest on capital no more than the reserves'
allocations nor the workers' (4°). The guards cite the article when they
refuse.

**Lanterne.** d-2026-006 approved the 2025 split in June: 45 % work,
15 % legal reserve, 25 % development fund, 15 % interest. Its result was
carried over undistributed: approving the distribution cites the
decision, and its posting follows the approval as a write of its own.

## The work share divides as the year's terms say

Owners: the `returns` feat for the terms, the portions and their sums;
the grafts that know each basis for its parts: `payslip-returns` by
pay and in equal parts, `returns-timesheet` by time worked;
`account-membership-returns` for the split between shares and cash;
`account-membership-returns-transaction` for the shares credited;
`motion-returns` for the adoption.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `distribution.approve` vs `terms.adopt` over its year | the adoption refused: the year is approved | the approval divides by the new terms | a split made by terms adopted after it |
| `distribution.approve` vs a salary or `timesheet:period.approve` in its year | the parts were fixed by the approval | the parts read it | parts that no longer add up to what was paid or worked |
| `part.employ` vs `membership.exit` | the shares are credited, then frozen with the rest | no share is credited, and all of the part is owed in cash | shares issued to someone who has left |
| `part.employ` vs `part.employ`, one associate | the second refused: credited | the first refused | shares bought twice with one part |
| `terms.adopt` vs `terms.adopt`, one year | the later adopted governs | the later adopted governs | two terms for one year |

All ordered; right. **Applied**: the parts are made by triggers in the
write that approves, from the terms, the salaries and the approved time
as they stand at its verdict, and never change after; each basis's guard
checks its parts against what it gives, and `returns.divides` that
each portion adds up. The shares are credited by the writes that follow
the distribution, one an associate, from the members as they stand at each one's verdict. The work
share divides by pay, time worked, equal parts or a mix (Code du travail,
art. L3324-5; BOI-BIC-PTP-10-30, § 170 and 280), among every employee,
associate or not (loi n° 78-763, art. 33, 3°); shares bought with it are
reserved to the associates employed (art. R3323-11) and blocked five
years from the first day of the sixth month after the year (art.
L3324-10). Each credit posts an entry of its own, `424` debited and the
associate's capital account credited.

**Lanterne.** The statutes' returns terms, `st-2021`, divide the work share by
pay and employ half of each associate's part in shares at 50 €.

## Membership changes are decided

Owners: the `membership` feat for status; the `membership-motion` graft for the
deciding vote.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `membership.admit` vs `membership.invite` | refused: not invited | admitted | admitted without an invitation |
| `membership.exit` vs `account.draw` | the draw is refused | the draw stands | an exited member spends |
| `membership.exit` vs the capital account | — | — | the freeze follows the exit as a write of its own, and a draw between them is refused, the member no longer active |
| `membership.accept` vs `membership.accept`, one invitation | the second refused: taken up | the first refused | one invitation enrols two first devices |
| `membership.accept` vs `membership.admit` | admitted, signing with the device | refused: no device signs for them | a member admitted unable to sign |
| `membership.suspend` vs `motion.vote` by that member | the stance refused: not active | the stance stands; if before the close, it is counted only if they are active at the close | a suspended member's stance decides |

`invite` and `profile` are rightly confluent; `admit`, `suspend` and `exit`
rightly ordered (an exit is a withdrawal or an exclusion). **Applied**: suspension and exclusion are decided, citing the
assembly's decision, and carried out once its close settles; until then
they needed a power no mandate granted.

## An admission settles with its close

Owners: the `motion` feat, which counts the roll; the `membership-motion`
graft, which admits and seats; the `membership` feat, which refuses an admission of someone holding no device, and core's circles
for the state each admission changes.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| close admitting M vs `circle:seat.add` of M | the seat refused: M sits there | the close refused, all of it: M already sits | an admitted member twice seated, or seated and not admitted |
| close admitting M vs the admission alone | — | — | an active member with no seat and no device, who cannot vote or sign |
| `motion.propose` vs `motion.vote` on it | the motion is fixed before the stance | no motion is added after it | members consent to one thing and are counted for another |

The close, the admissions it makes and their seats settle in one
transaction under one verdict, or not at all. Before, the close settled and each admission and seat followed as
writes of their own, and a refused seat left an active member with none.
**Applied**: the motion feat's close is a write a graft extends, and
`membership-motion` extends it; the guards of each slice run on the
close (`motion.counted_roll`, `membership_motion.closes`, and
`membership`'s trigger). What else a motion decides, a suspension, a
seat, a nesting, a mandate, is carried out after the close, each its own
decided write: a refusal there leaves the motion passed and its action
undone, which its outcome shows.

**Lanterne.** d-2026-012 closes on 31 October: Inès is admitted with her
20 shares, seated in the assembly and her laptop enrolled, in one verdict.

## A mandate covers what its scope names

Owners: the membership feat for what a mandate covers
(`circle_person.may`, reading its scope against the circle a write's
payload names); the feat whose record a write concerns for naming its
circle.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `timesheet:period.approve` by a lead vs `circle:seat.remove` of the lead's tenure | approved | refused: the lead holds no mandate covering the month's circle | a lead approves a month of a circle they no longer lead |
| `project.budget` by a lead vs `motion.policy.end` of the lead's `set-budget` | set | refused: the lead holds no mandate covering the project's circle | a lead budgets a project after their mandate ends |

A mandate covers what its scope names: a circle's records, those of the
circle its holder holds the role in, or, marked none, the whole org's,
never by where a circle sits. Both writes are ordered, and so are seats
and the adoption and end of a policy, so what a mandate covers is read
under the log's lock.

**Lanterne.** Hugo, Brand's lead, may not approve Thomas's October, which
is Web's; Yusuf may.

## Erasure wins

Owner: the feat holding the data (`contact`, `person`), with the vault.

| Pair | A first | B first | Both confluent, last writer wins |
|---|---|---|---|
| erase a person vs `contact.update` / `person.profile` | the update is erased | the update re-adds the data | personal data returns after erasure |

Field registers with the last writer winning are right for `contact` and
`person.profile`, except against erasure: an erasure is a tombstone that
wins over every update, whichever arrives first. **Applied**:
`contact.erase`, `membership.erase` and `person.forget` are ordered, and the
notary, under the log's lock, refuses any later value of an erased
subject's class (`vault.erased`); an update that settled first is erased
with the rest. **Rung 2**: an update queued offline before the erasure
must not resurrect the data.

## A share never exceeds the budget

Owner: the `membership-project` graft, which sees both the budget (the
`project` feat's) and the shares (its own).

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `share` vs `share`, one project | both, if what is left covers both | both, if it covers both | the budget is overspent |
| `share` vs `budget` lowered | the budget is refused below the shares | the share is refused beyond the new budget | shares above the budget |
| `share` vs `archive` | the share stands | refused: the project is archived | a share of a frozen project |
| `share` vs the end of the mandate policy for `set-budget` | the share stands | refused: no power | as any spend ([a mandate's limit](#a-mandates-limit)) |

The share is bounded, as `account.draw` is: the only thing two shares can
break together is the budget running out, the right they spend. Setting
the budget is ordered against them, by `membership_project.covers`. At rung 1
the share's trigger locks the project's row, so shares and a budget
change are serialised. **Rung 2**: a lead's device holds a slice of the
budget offline and grants shares from it.

**Lanterne.** Hugo grants Sofia 13 000 € of Ferrand's packaging budget
while 12 000 € is left: refused. Once he grants her 600 € beside his own
2 000 €, lowering the budget to 2 000 € is refused too.

## No time goes into an approved month

Owner: the `timesheet` feat; the entries and the months are its own.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `log` vs `approve`, same month | the entry is in what was approved | the entry is refused | an entry lands in a month already approved, and paid or counted on it |
| `submit` vs `approve` | the approval settles | refused: not submitted | approved without its member's say |
| `approve` vs `approve` | the second refused | the first refused | approved twice, by two people |
| `log` vs `log` | both stand | both stand | — |
| `correct` vs `approve`, same month | the lower time is what was approved | the correction is refused | a month changes after it is approved, and paid or counted on it |
| `correct` vs `correct`, one entry | the lower stands | the lower stands | — |

`approve` works like `account.period.close`: it fixes, by receipt order,
which entries made the month, so every log stays confluent while the
approval alone is ordered. At rung 1 the entry's trigger reads the month
`FOR SHARE` and the approval updates it. A day of more than 24 hours is
two logs each fine alone, so it is not refused; it reads as an anomaly.
A correction lowers an entry, to none where none was worked, and never
raises it, so corrections need no order among themselves; time missed
is an entry of its own. After the approval the month's entries stand.

**Rung 2.** An entry logged offline for a month approved before it
arrived needs a late-write guard, as a post into a closed period does: it
is refused for its month and logged into the first open one, flagged.

**Lanterne.** Thomas logs the 30 October on 2 November, after Yusuf
approved his October that morning: refused.

## Work is registers

Owners: the `task` feat for a task's fields; `membership-task` for its
assignee; `project-task` for its project; `project` for milestones.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `task.move` vs `task.move` | the later receipt's status | the later receipt's status | — |
| `task.move` vs `task.complete` | done | moved, its day cleared | — |
| `assign` vs `assign` | the later receipt's assignee | the later receipt's | — |
| `file` vs `project.archive` | the task stays in the archived project | refused: archived | a task filed into a frozen project |
| `milestone.add` vs `milestone.add` | numbered n and n+1 | numbered n and n+1 | two milestones numbered n |

A task's fields are registers, the last writer winning each, so every
task write is confluent. Filing into a project archived meanwhile is
harmless and reads as such. **Rung 2**: milestones numbered under the
project's lock collide when two devices add one offline; a milestone
needs an id of its own, its number a position.

## Capital is paid in and repaid by the statutes

Owners: `account-membership` for the freeze, a trigger on the member's
status in the write that ends the membership, whichever it is;
`account-membership-transaction` for the draws, the subscription, the
payments in and, on exit, the move to what is owed and the repayments;
`account-membership-payslip-transaction` for the instalments withheld from
pay; the `account` feat for the statutes' clauses.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `account.draw` vs `membership.exit` | the draw stands, within the limit | refused: the account is frozen | a departing member empties their account |
| `account.draw` vs `account.draw`, one member | both, if the limit covers both | both, if it covers both | the limit is overdrawn |
| `membership.admit` vs `account.period.close` of its month | the subscription posts in the month | the close settles; the admission and its subscription are forgone, the month closed | a member admitted without their capital |
| `account.capital.pay` vs `account.capital.pay`, one member | both, if what is owed covers both | both, if it covers both | a subscription paid beyond what it cost |
| `account.capital.pay` vs `membership.exit` | the payment stands; the exit cancels the rest | refused: the exit cancelled what was owed | money taken on a cancelled subscription |
| `payslip:run.pay` vs `account.capital.spread` | the instalment at the old plan | at the new one | none: the payment reads the plan that stands |
| `account.capital.repay` vs `account.capital.repay`, one repayment | the second refused: it is paid | the first refused | a repayment paid twice |
| `membership.exit` vs `account.period.close` of its month | the capital moves to 4567 and is drawn up | the exit settles; the withdrawal is refused and the capital stays frozen | an exit refused by the books |

The draw is bounded on the member's limit, a right granted in advance;
the exit is ordered and a draw needs an active member, so no draw
settles between the exit and the freeze that follows it. A frozen
account never thaws; what it held moves to 4567 by the withdrawal that
follows the exit and is repaid from there. An admission requires its
subscription: a subscription under the statutes' minimum, or into a
closed month, is refused in the close's transaction and forgoes the
admission with it, each saying why, while the close and the motion's
other effects stand. A payment in is a deposit, so it is confluent; at rung 2 two
offline payments could pass what is owed, which the server's guard
refuses today and which then needs a late-write guard, as an invoice's
overpayment has. A repayment is ordered: it is paid once, and after the
one before it.

**Lanterne.** Thomas draws 300 € of his 500 €; a second 300 € is refused,
200 € being left. Had Sofia left, her account would freeze in the exit's
own verdict, and her draw after it would be refused. Inès's 20 shares are
called in the verdict that admits her, and she spreads them over ten
instalments, the first withheld when November's run is paid. Paul, who
left in November 2025, is owed 1 500 € in three yearly repayments; the
first is refused on 29 November 2026 and paid on the 30th, once.

## An expense is decided once, within a budget

Owner: the `expense` feat for the lifecycle; `expense-membership` for
the budget; the membership feat for the power and its limit.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `approve` vs `refuse`, one expense | refused: it is approved | refused: it is refused | an expense both paid and refused |
| `approve` vs `approve`, one expense | the second refused: approved already | as A | charged twice |
| `approve` vs the end of a mandate policy | the approval stands | refused: no power | as any spend |
| `approve` vs `approve`, one approver's month | both, if the budget covers both | both, if it covers both | the budget overspent |
| `reimburse` vs `reimburse` | the second refused | as A | paid back twice |

`approve` is bounded on the approver's budget; `refuse` and `reimburse`
are ordered, since only one decision and one payment may stand. At rung 1
the lifecycle trigger refuses the second of each.

**Lanterne.** Hugo approves Sofia's 180 € proofs; her 960 € plotter repair
is beyond what is left of his 1 000 €, and Camille approves it as
gérante, within her 2 000 € limit; Thomas's 2 520 € laptop is beyond
even hers, and needs the assembly.

## A pay run reads approved time

Owners: the `payslip` feat for the run; `payslip-timesheet` for the time
it reads; `payslip-transaction` for its postings.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `generate` vs `timesheet:period.approve`, one month | refused: a month is not approved | the run reads the approved time | pay computed from time still changing |
| `generate` vs `timesheet.log` into the month | the log is refused once approved | as A | as above |
| `generate` vs `generate`, one month | the second refused | as A | two runs for a month |
| `approve` vs `pay` | the payment follows | refused: not approved | pay leaves the bank before it is approved |
| `pay` vs `pay` | the second refused: paid | as A | paid twice |
| `approve` vs `account.period.close` of the month | the accrual lands in the month | refused: the month is closed | as any post |

All three are ordered. The run waits for every month's approval, which
is ordered and fixes the month's entries, so the time a run reads never
changes after it.

**Lanterne.** October's run is refused on 2 November until every
worker's October is approved, Inès's with the members'; prepared then,
approved by Camille, it accrues on 31 October and Julien pays it from
the bank.

## A worker's time and pay rest on their employment

Owners: the `employment` feat for the contract; `employment-timesheet` and
`employment-payslip` for the time and pay that rest on it; `employment-membership`
for the candidacy.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `hire` vs `hire`, one worker | the second refused | the first refused | two contracts for one person, neither the other's end |
| `hire` vs `timesheet:entry.log` by them | the log stands | refused: no mandate for `log-time` through a working circle the hire has not yet made them a member of | — |
| `candidacy.open` vs `candidacy.open`, one worker | the second refused | as A | two probations, two pledges |
| `candidacy.open` vs `membership.admit` | the admission follows | refused: a member is no candidate | — |
| `membership.apply` vs `membership.apply`, one employee | the second refused before the notary: one applies once | as A | two motions to admit one person |
| `employment:worker.end` vs `timesheet:entry.log` by them, a day after the last | the log refused: no longer employed | the log stands, and the leaving ends the contract before it | time logged on a day no contract runs |
| `employment:worker.end` vs `employment:worker.end`, one worker | the second refused where the contract has ended or it names a later last day | as A | two last days for one contract |

The hire and the candidacy are facts, once each, so they stay
confluent: what can break is only a second of one, which the key
refuses in either order. The leaving (`employment:worker:end`) contends
with the logs and payslips of the days after it, as approving a month
does with its entries, so it is ordered.

**Lanterne.** Inès, hired in September 2025 and no member, logs her own
time and is paid in October's run; Camille hires Bastien, an apprentice,
and opens no candidacy for him; a year on, he applies by his right, which
opens his own and puts his admission to the assembly; applying eight
months in is refused.

## A meeting is held once

Owners: the `meeting` feat for the meeting and its agenda;
`meeting-membership` for who came; `meeting-membership` for who is
expected and who may record them.

| Pair | A first | B first | Both confluent |
|---|---|---|---|
| `hold` vs `cancel` | the cancel refused: held | the hold refused: cancelled | a meeting both held and cancelled |
| `hold` vs `item.add`, `.move`, `.remove` | the edit refused: the agenda is fixed | the item is in the agenda held | an agenda changed after the meeting it records |
| `hold` vs `attendance.mark`, `.record` | the mark refused: who came is fixed | the mark counts | who came, and the quorum, change after the meeting |
| `item.move` vs `item.move`, two items | both stand | both stand | — |
| `item.move` vs `item.move`, one item | the later receipt's place | the later receipt's place | — |
| `item.move` vs `item.remove` | the item is removed | the move refused: no item | — |
| `attendance.mark` vs `attendance.record`, one member | the later receipt's mark | the later receipt's mark | — |
| `minute` vs `minute` | one document, the first's | one document, the first's | two documents of one meeting's minutes |

Hold is ordered, as a month's approval is: it fixes, by receipt order,
which items made the agenda and who was marked, so every edit and mark
stays confluent while the hold alone is ordered. At rung 1 the item and
attendance triggers read the meeting `FOR SHARE` and the hold updates
it. A move sets only its own item's position, the midpoint of its new
neighbours', so two moves of different items never touch one row; an
item's place is a register, its last move winning. Quorum is read from
the marks and the seats on the meeting's day, after the hold, and
refuses nothing.

**Rung 2.** Positions are numbers the server picks; two devices moving
offline can pick one, so an item needs a fractional index of its own,
as a milestone needs an id. A mark made offline before the hold and
received after it needs a late-write guard: refused, and the minutes say
who came. Minutes begun on two devices offline make two documents; the
second should take the first's on sync.

**Lanterne.** Malik holds coordination on 2 November while Hugo, on his
phone, marks himself present: had the mark arrived first it would
count; arriving after, it is refused and he stays excused.

## Files are facts, and imports are the writes they carry

Owners: the `file` feat for the files; `expense-file` for the receipts it
attaches, and core `blob` for every record's attachments; the `import` feat for the record;
`account-transaction` for the carry.

A file never changes, so uploading one is a fact: `file.upload`, and the
write that stores a file and attaches it, `expense-file:expense.attach`,
and blob's own, `blob:attachment.attach`, an attachment on any record, are
confluent. Two attached commute, a file is attached once, and a receipt
is refused once its expense is refused or reimbursed, which the expense
feat orders. The claim that carries its receipt is `expense.capture`
with the file in the same write, as confluent as the claim.

An import adds no write of its own beyond its record,
`import:run.record`, a confluent fact: each line is the write it would be
by hand, with that write's label, so a FEC's entry is as confluent as a
post and an imported invitation as an invitation. Carrying an entry over,
`account-transaction:entry.carry`, opens the accounts it names that the
chart lacks; two carries opening one code keep the first's label and the
second reads it, so opening within a carry commutes, unlike the missing
`account.open` below, which names a code and its label alone.

**Lanterne.** Thomas claims his train with its receipt in one write;
Léa attaches hers to her own expense and is refused on Sofia's. Julien
carries October over from the old books: the rental paid from the bank
opens 6135; the fees entry does not balance and is refused, opening
nothing.

## Uncontested writes

| Action | Why nothing contends |
|---|---|
| `circle.message`, `document.comment` | appended; no guard reads them |
| `invoice.send` | idempotent; a send that races a void is followed by the void's credit note |
| `motion.propose` | a fact; the roll and the motions are fixed when the server receives it, and the cutoff by `close` |
| `membership.invite` | two invitations do no harm, unless they carry one device key, which is refused |
| `contact.add` | duplicates are merged by hand |
| `project.create`, `task.create` | facts; a project's slug taken twice is refused, a task's number is the server's |
| `project:milestone.complete` | idempotent: the first day stands |
| `timesheet:period.submit` | idempotent: the first day stands |
| `document.create`, `meeting.schedule` | facts; a document's slug taken twice is refused, a second meeting of a circle on one day is numbered |
| `meeting.minute` | idempotent: the first day stands, and the minutes are the document already kept |
| `file.upload`, `import:run.record` | facts; a file never changes, and an import's record is its importer's own |

## Missing writes

The matrix found writes no `commands.ts` declares:

| Missing | Label it needs | Why |
|---|---|---|
| granting a share or a series | ordered | bounded writes spend rights nothing grants |
| `account.open` | ordered | account codes are unique in the scope |
| `document.version` | confluent | adoption names versions nothing saves; **applied**, now declared |
| `invoice.draft` | confluent | issue numbers a draft nothing creates |
| erasing a person | ordered | the tombstone must be fixed in the log; **applied**, now `contact.erase`, `membership.erase` and `.forget` |
| setting a draw limit or a salary | ordered | draws and pay runs spend and read what nothing writes but the seed |
| a deduction for losses from a repayment | ordered | the repaid value is the nominal one less the losses the year's accounts show, which nothing reads |
| opening a period | ordered | the fiscal year's months exist only as the seed made them; **applied**, now `account.period.open` |
| drafting the work share's terms, or a distribution | confluent | adoption and approval act on drafts nothing writes but the seed; **applied**, now `returns.terms.draft` and `.distribution.draft`, and a decision's motion moves to approve a draft |
| paying out the work share's cash | confluent | what `424` still owes after the shares, which nothing pays |

## Recommended label changes

1. **Applied.** `person.enrol`: confluent → **ordered**. Enrol and revoke do
   not commute; a stolen key can plant a device the revocation misses.
2. **Applied.** `transaction.credit` and `.debit` → **one
   `transaction.post`, confluent**. An entry debits and credits; the
   spending right is `account.draw`'s, so `debit`'s bounded share
   duplicated it.
3. **Applied.** `transaction.adjust`: `ordered({ decide: 'majority' })` →
   **`ordered({ base: 'corrected' })`**. The conflict is two corrections of
   one entry; a decision is the circle's parameter, not the write's type.
4. **Applied.** `invoice.payment` stays confluent; **its invariant
   changes** from a refusal to an overpaid credit, and payments merge by
   bank reference.
5. **Not yet.** `motion.vote` stays confluent; **at rung 2 a stance
   names its parent**, since receipt order is not signing order across a
   member's devices.
6. **Applied.** No other label changes. `document.adopt`'s comment now says
   that the base is
   the adopted version, not the draft.
7. **Applied, beyond this page's recommendations.** Seats are
   core's circles, `circle:seat.add` and `.remove`, both ordered. A mandate's
   cap splits into `limit` (per write) and `budget` (cumulative, over
   `per`).
