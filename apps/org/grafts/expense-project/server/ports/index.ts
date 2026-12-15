import type { Db } from '@cella/org-db'
import type { Rebill } from '../../shared/models/rebill.ts'
import type { Rebilling } from '../../shared/models/rules.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// An expense as expense-project's rules read it, with its owning circle,
// which the guards read.
export interface Claimed {
  circle: string
  id: string
  member: string
  status: NonNullable<Rebilling['status']>
}

// A project as expense-project's rules read it: archived on a day, or
// live.
export interface Project {
  id: string
  archived: string | null
}

// What expense-project's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/rebills.ts`, implements it.
export interface Rebills {
  // Reads the expense the command names, the project it is filed under
  // as evolve holds it and the project the command names, each null
  // where there is none, with who writes and the verdict date.
  load(expense: string, project: string): Promise<{ expense: Claimed | null; filed: Rebill | null; project: Project | null; by: By }>
  // Writes the filing evolve left, replacing any the expense was under:
  // a rebill is confluent, the last filing winning, so it checks no
  // version.
  append(next: Rebill): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Rebills
