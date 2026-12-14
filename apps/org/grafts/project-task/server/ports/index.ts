import type { Db } from '@cella/org-db'
import type { File } from '../../shared/models/actions.ts'

// What project-task's handlers need of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/filings.ts`, implements it.
export interface Filings {
  // Files a task under a project, and one of its milestones if named;
  // filing it again moves it.
  file(f: File): Promise<void>
  // The circle a task sits in, or null where there is no such task.
  circle(task: string): Promise<string | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenFilings = (tx: Db) => Filings
