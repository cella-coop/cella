import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a register on the expense, its claimant's own: the last filing wins;
  // each expense of a call filed alone
  'expense-project:expense:rebill': confluent({ power: 'claim-expense', atomic: false }),
} satisfies Commands
