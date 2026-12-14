// The graft's writes, POST /api/membership-task/<op> once the server exists,
// its reads, and its slice, which the shell mounts.
import { action, type Deps, type Slice } from '@cella/org-db'
import * as assigns from '../handlers/assign.ts'
import { postgres } from '../drivers/pg/assignments.ts'
import { assigned, assignees } from '../drivers/pg/assignment.ts'
import type { Assign } from '../../shared/models/actions.ts'
import { contract } from './contract.ts'

export { assigned, assignees } from '../drivers/pg/assignment.ts'

// The graft's write, its handler bound to the Assignments port's pg
// driver, so the shell, a graft and a test call it by name and never see
// the port (architecture.md, "Ports and drivers").
export const assign = (input: Assign, deps: Deps) => assigns.assign(input, deps, postgres)

// Who does a task, and giving it to someone.
export const slice: Slice = {
  name: 'membership-task',
  queries: contract,
  extends: {
    tasks: {
      list: assignees,
      item: assigned,
      actions: {
        assign: action('membership-task:task:assign', (form, id) => ({ task: id ?? '', member: form.get('member') || null }), assign),
      },
    },
  },
}
