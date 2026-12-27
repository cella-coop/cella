import type { Declared } from '@cella/org-models'

// Employment-payslip's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its one guard, in `server/drivers/pg/003-whose.sql`, reads
// every payslip of the run and every worker's last salary, several
// records: its pg driver lists it sqlOnly, so no rule of its own judges
// it here.
export const rules: readonly Declared[] = Object.freeze([])
