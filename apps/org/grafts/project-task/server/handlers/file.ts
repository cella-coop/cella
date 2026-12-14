import type { Refused, Settled } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import { creating } from '@cella/org-task/api'
import type { Create, Created } from '@cella/org-task/models'
import type { File, actions } from '../../shared/models/actions.ts'
import type { OpenFilings } from '../ports/index.ts'

const op = 'project-task:task:file' satisfies keyof typeof actions

// Files a task under a project, and one of its milestones if named;
// filing it again moves it. The graft's trigger refuses a task, project or
// milestone that does not exist, or an archived project. The payload
// names the task's circle, which the guards read. It reaches the database
// only through the Filings port, which `open` opens on the write's
// transaction; the api hands it the pg driver.
export async function file(input: File, deps: Deps, open: OpenFilings): Promise<Settled<File & { circle?: string }> | Refused> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const filings = open(tx)
      await filings.file(input)
      return { ...input, circle: (await filings.circle(input.task)) ?? undefined }
    },
    payload: (v) => ({ ...v }),
  })
}

export interface Within extends Create {
  project: string
  milestone?: number
}

// A new task already in a project: the task feat's creation and its
// filing, in one transaction under one verdict, the creation's op.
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
