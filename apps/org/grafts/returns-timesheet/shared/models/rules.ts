import type { Declared } from '@cella/org-models'

// Returns-timesheet's rules (architecture/record-changes.md, "Rules, enforced twice"):
// none. Its one guard, `returns_timesheet.divides` in
// `server/drivers/pg/001-returns-timesheet.sql`, holds a distribution's parts by time
// worked to its portion divided by the minutes approved that year,
// several records: its pg driver lists it SQL's alone, with why.
export const rules: readonly Declared[] = Object.freeze([])
