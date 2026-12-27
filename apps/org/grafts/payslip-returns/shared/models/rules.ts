import type { Declared } from '@cella/org-models'

// Payslip-returns' rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its one guard, `payslip_returns.divides` in
// `server/drivers/pg/001-payslip-returns.sql`, reads the year's salaries and the
// distribution's parts against its work share divided, several records,
// so it is SQL's alone, listed `sqlOnly` by its pg driver, and no rule
// here judges its command.
export const rules: readonly Declared[] = Object.freeze([])
