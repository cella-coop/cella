import type { Deps } from '@cella/org-db'
import * as meetings from '../handlers/meeting.ts'
import { saveBody as savingBody } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/meetings.ts'
import type { Add, Minute, Move, Remove, Schedule, Settle } from '../../shared/models/meeting.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Meetings port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares; an item's are named by
// its verb and the entity, `addItem`. `adding` and `minuting` are one
// item's write, which a graft runs in its own.

type Asked = { atomic?: boolean }

export const schedule = (items: Schedule[], deps: Deps, o: Asked = {}) => meetings.schedule(items, deps, postgres, o)
export const adding = (input: Add) => meetings.adding(input, postgres)
export const addItem = (items: Add[], deps: Deps, o: Asked = {}) => meetings.add(items, deps, postgres, o)
export const moveItem = (items: Move[], deps: Deps, o: Asked = {}) => meetings.move(items, deps, postgres, o)
export const removeItem = (items: Remove[], deps: Deps, o: Asked = {}) => meetings.remove(items, deps, postgres, o)
export const hold = (items: Settle[], deps: Deps, o: Asked = {}) => meetings.hold(items, deps, postgres, o)
export const cancel = (items: Settle[], deps: Deps, o: Asked = {}) => meetings.cancel(items, deps, postgres, o)
export const minuting = (input: Minute) => meetings.minuting(input, postgres)
export const minute = (items: Minute[], deps: Deps, o: Asked = {}) => meetings.minute(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => savingBody(items, deps, postgres, o)
