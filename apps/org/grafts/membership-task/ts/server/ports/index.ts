import type { Db } from '@cella/org-db'
import type { Assign } from '../../shared/models/actions.ts'

// What membership-task's handler needs of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/assignments.ts`, implements it.
export interface Assignments {
  // The circle a task sits in, or null where there is no such task.
  circle(task: string): Promise<string | null>
  // Gives the task to the member named, or takes it from whoever had it
  // where the member is none.
  assign(input: Assign): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenAssignments = (tx: Db) => Assignments
