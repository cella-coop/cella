import type { Deps } from '@cella/org-db'
import * as attends from '../handlers/attend.ts'
import { postgres } from '../drivers/pg/marking.ts'
import type { Attend } from '../../shared/models/attendance.ts'

// The graft's writes, each handler bound to the Marking port's pg
// driver, so the shell and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"). Each takes a list of items
// and answers what applied and what was refused (architecture.md,
// "Plural calls"), atomic as its label declares.
type Asked = { atomic?: boolean }

export const markAttendance = (items: Attend[], deps: Deps, o: Asked = {}) => attends.mark(items, deps, postgres, o)
export const recordAttendance = (items: Attend[], deps: Deps, o: Asked = {}) => attends.record(items, deps, postgres, o)
