import type { Declared } from '@cella/org-models'

// Payslip-timesheet's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its one guard, `payslip_timesheet.timed` in
// `server/drivers/pg/001-payslip-timesheet.sql`, reads every payslip of the month
// against its member's months and their minutes, several records, so it
// is SQL's alone, listed `sqlOnly` by its pg driver, and no rule here
// judges its command.
export const rules: readonly Declared[] = Object.freeze([])
