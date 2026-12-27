import type { Deps } from '@cella/org-db'
import * as timesheets from '../handlers/timesheet.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/timesheets.ts'
import type { Correct, Log, Period } from '../../shared/models/timesheet.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Timesheets port's pg
// driver, so the shell, a graft and a test call them by name and never
// see the port (architecture/package.md, "Ports and drivers, laid out"). Each command takes
// a list of items and answers what applied and what was refused
// (architecture/record-changes.md, "Plural calls"), atomic as its label declares; each
// spec is one item's write, which a graft wraps in a write of its own.

type Asked = { atomic?: boolean }

export const logging = (input: Log) => timesheets.logging(input, postgres)
export const correcting = (input: Correct) => timesheets.correcting(input, postgres)
export const submitting = (input: Period) => timesheets.submitting(input, postgres)

export const logEntry = (items: Log[], deps: Deps, o: Asked = {}) => timesheets.log(items, deps, postgres, o)
export const correctEntry = (items: Correct[], deps: Deps, o: Asked = {}) => timesheets.correct(items, deps, postgres, o)
export const submitPeriod = (items: Period[], deps: Deps, o: Asked = {}) => timesheets.submit(items, deps, postgres, o)
export const approvePeriod = (items: Period[], deps: Deps, o: Asked = {}) => timesheets.approve(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
