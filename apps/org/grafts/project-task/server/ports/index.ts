import type { Db } from '@cella/org-db'
import type { Filing } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// A task as project-task's handlers read it, with its owning circle,
// which the guards read.
export interface Held {
  circle: string
  id: string
}

// What project-task's handlers need of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/filings.ts`, implements it.
export interface Filings {
  // Reads the task named, null where there is none, and its filing as
  // evolve holds it, null where it is filed under none, with who writes
  // and the verdict date.
  load(task: string): Promise<{ task: Held | null; filed: Filing | null; by: By }>
  // Writes the filing evolve left, moving the task from any project it
  // was under: a filing is confluent, the last one winning, so it checks
  // no version.
  append(next: Filing): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenFilings = (tx: Db) => Filings
