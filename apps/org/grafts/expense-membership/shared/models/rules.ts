import type { Declared } from '@cella/org-models'

// Expense-membership's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its one guard, in `server/drivers/pg/002-approved.sql`,
// reads the actor's mandates for approve-expense and every expense they
// approved over each mandate's period, authority and several records:
// its pg driver lists it sqlOnly, so no rule of its own judges it here.
export const rules: readonly Declared[] = Object.freeze([])
