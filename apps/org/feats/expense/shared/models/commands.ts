import { bounded, confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // an employee's own claim, by their right; a fact, two claims do no harm,
  // so each item of a call stands alone
  'expense:expense:capture': confluent({ power: 'claim-expense', atomic: false }),
  // the claimant's own draft, its fields set whole, so the last edit wins
  // and a retry is the same as once; one made once the draft is submitted
  // is refused; each item alone
  'expense:expense:update': confluent({ power: 'claim-expense', atomic: false }),
  // the employee's own, by their right, and idempotent; each item alone
  'expense:expense:submit': confluent({ power: 'claim-expense', atomic: false }),
  // spends the approver's budget for the month, a right granted in advance
  // by their mandate; beyond it, refused; a call is approved whole or not;
  // a verdict, as the budget it reads is the server's
  'expense:expense:approve': bounded('budget', { power: 'approve-expense', amount: 'amount', atomic: true, verdict: true }),
  // decides the expense against an approval: only one of the two stands;
  // whole, unless the caller asks each item alone; a verdict, as it judges
  // the approver's mandate
  'expense:expense:refuse': ordered({ power: 'approve-expense', atomic: 'caller', verdict: true }),
  // money leaves the bank, under its own power and limit; an expense is
  // reimbursed once, and a call paid whole or not; a verdict, as its limit
  // is the server's
  'expense:expense:reimburse': ordered({ power: 'reimburse-expense', amount: 'amount', atomic: true, verdict: true }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'expense:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
