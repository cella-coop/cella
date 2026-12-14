import type { Declared } from '@cella/org-models'

// Account-returns' rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its one guard, in `server/drivers/pg/001-account-returns.sql`, reads
// every period of a distribution's year, several records of the account
// feat's: its pg driver lists it sqlOnly, so no rule of its own judges it
// here.
export const rules: readonly Declared[] = Object.freeze([])
