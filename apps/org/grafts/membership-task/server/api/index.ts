// The graft's writes, POST /api/membership-task/<op> once the server exists,
// its reads, and its slice, which the shell mounts.
import { plural, type Deps, type FormFields, type Slice } from '@cella/org-db'
import * as assigns from '../handlers/assign.ts'
import { postgres } from '../drivers/pg/assignments.ts'
import { assigned, assignees } from '../drivers/pg/assignment.ts'
import type { Assign } from '../../shared/models/commands.ts'
import { contract } from './contract.ts'

export { assigned, assignees } from '../drivers/pg/assignment.ts'
export { against } from '../drivers/pg/replay.ts'

// The graft's write, its handler bound to the Assignments port's pg
// driver, so the shell, a graft and a test call it by name and never see
// the port (architecture/package.md, "Ports and drivers, laid out"). It takes a list of
// items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), each item alone, as its label declares.
export const assignTask = (items: Assign[], deps: Deps, o: { atomic?: boolean } = {}) => assigns.assign(items, deps, postgres, o)

// What assigning a task reads: the member who does it, empty to leave it
// unassigned.
const assigning = { member: { kind: 'text' } } as const satisfies FormFields

// Who does a task, and giving it to someone.
export const slice: Slice = {
  name: 'membership-task',
  queries: contract,
  extends: {
    tasks: {
      list: assignees,
      item: async (db, id) => (await assigned(db, [id]))[0],
      actions: {
        assign: plural('membership-task:task:assign', (form, id) => ({ task: id ?? '', member: form.get('member') || null }), assignTask, assigning),
      },
    },
  },
}
