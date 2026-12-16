import type { Refused, Settled } from '@cella/org-actions'
import { atomic, call, write, type Called, type Deps, type Write } from '@cella/org-db'
import { creating } from '@cella/org-task/api'
import type { Create, Created } from '@cella/org-task/models'
import { actions, type File } from '../../shared/models/actions.ts'
import type { OpenFilings } from '../ports/index.ts'

const op = 'project-task:task:file' satisfies keyof typeof actions

// One task filed under a project, and one of its milestones if named;
// filing it again moves it. The graft's trigger refuses a task, project or
// milestone that does not exist, or an archived project. The payload
// names the task's circle, which the guards read. It reaches the database
// only through the Filings port, which `open` opens on the write's
// transaction; the api hands it the pg driver.
export const filing = (input: File, open: OpenFilings): Write<File & { circle?: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const filings = open(tx)
    await filings.file(input)
    return { ...input, circle: (await filings.circle(input.task)) ?? undefined }
  },
  payload: (v) => ({ ...v }),
})

// Files tasks, each item alone, as its label declares; a task named twice
// in a call ends filed as its later item says.
export async function file(items: readonly File[], deps: Deps, open: OpenFilings, o: { atomic?: boolean } = {}): Promise<Called<File & { circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => filing(i, open)))
}

export interface Within extends Create {
  project: string
  milestone?: number
}

// A new task already in a project: the task feat's creation and its
// filing, in one transaction under one verdict, the creation's op, one
// task at a time until task's own calls take lists.
export async function within(input: Within, deps: Deps, open: OpenFilings): Promise<Settled<Created & { project: string }> | Refused> {
  const { project, milestone, ...task } = input
  const w = creating(task)
  return write(deps, {
    op: w.op,
    request: input,
    state: async (tx, proof) => {
      const made = await w.state(tx, proof)
      await open(tx).file({ task: made.task, project, milestone })
      return { ...made, project }
    },
    // Where the task was filed, which this graft's fold of the creation
    // writes.
    payload: (v) => ({ ...w.payload(v), project: v.project, milestone: milestone ?? null }),
  })
}
