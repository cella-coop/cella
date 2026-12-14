import type { Deps } from '@cella/org-db'
import * as meetings from '../handlers/meeting.ts'
import { saveBody as savingBody } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/meetings.ts'
import type { Add, Minute, Move, Remove, Schedule, Settle } from '../../shared/models/meeting.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Meetings port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"); `adding` and `minuting`
// so bound, the writes a graft runs in its own.

export const schedule = (input: Schedule, deps: Deps) => meetings.schedule(input, deps, postgres)
export const adding = (input: Add) => meetings.adding(input, postgres)
export const add = (input: Add, deps: Deps) => meetings.add(input, deps, postgres)
export const move = (input: Move, deps: Deps) => meetings.move(input, deps, postgres)
export const remove = (input: Remove, deps: Deps) => meetings.remove(input, deps, postgres)
export const hold = (input: Settle, deps: Deps) => meetings.hold(input, deps, postgres)
export const cancel = (input: Settle, deps: Deps) => meetings.cancel(input, deps, postgres)
export const minuting = (input: Minute) => meetings.minuting(input, postgres)
export const minute = (input: Minute, deps: Deps) => meetings.minute(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => savingBody(input, deps, postgres)
