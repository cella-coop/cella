import type { Deps } from '@cella/org-db'
import * as attends from '../handlers/attend.ts'
import { postgres } from '../drivers/pg/marking.ts'
import type { Attend } from '../../shared/models/attendance.ts'

// The graft's writes, each handler bound to the Marking port's pg
// driver, so the shell and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").
export const mark = (input: Attend, deps: Deps) => attends.mark(input, deps, postgres)
export const record = (input: Attend, deps: Deps) => attends.record(input, deps, postgres)
