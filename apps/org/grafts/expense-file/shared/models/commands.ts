import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a receipt is a fact, the claimant's own: two attached commute; each
  // receipt of a call attached alone
  'expense-file:expense:attach': confluent({ power: 'claim-expense', atomic: false }),
} satisfies Commands
