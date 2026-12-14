import type { Deps } from '@cella/org-db'
import * as timesheets from '../handlers/timesheet.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/timesheets.ts'
import type { Correct, Log, Period } from '../../shared/models/timesheet.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Timesheets port's pg
// driver, so the shell, a graft and a test call them by name and never
// see the port (architecture.md, "Ports and drivers").

export const logging = (input: Log) => timesheets.logging(input, postgres)
export const correcting = (input: Correct) => timesheets.correcting(input, postgres)
export const submitting = (input: Period) => timesheets.submitting(input, postgres)

export const log = (input: Log, deps: Deps) => timesheets.log(input, deps, postgres)
export const correct = (input: Correct, deps: Deps) => timesheets.correct(input, deps, postgres)
export const submit = (input: Period, deps: Deps) => timesheets.submit(input, deps, postgres)
export const approve = (input: Period, deps: Deps) => timesheets.approve(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
