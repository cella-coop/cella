import type { Db } from '@cella/org-db'
import type { Assignee } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// A task as membership-task's rules read it, with its owning circle,
// which the guards read.
export interface Held {
  circle: string
  id: string
}

// What membership-task's handler needs of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/assignments.ts`, implements it.
export interface Assignments {
  // Reads the task the command names, null where there is none, and its
  // assignee as evolve holds it, null where it has none, with who writes
  // and the verdict date.
  load(task: string): Promise<{ task: Held | null; assigned: Assignee | null; by: By }>
  // Writes the assignee evolve left the task, or deletes its row where
  // evolve left it none: an assignment is confluent, the last one
  // winning, so it checks no version.
  append(task: string, next: Assignee | null): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenAssignments = (tx: Db) => Assignments
