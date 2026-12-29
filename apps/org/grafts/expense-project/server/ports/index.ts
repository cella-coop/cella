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
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/rebills.ts`, implements it.
export interface Rebills {
  // Reads the expense the command names and the project it names, as
  // the connection it is opened on reads them: opened on the reader's,
  // before the write's transaction, each null where there is none or its
  // reader cannot read it.
  load(expense: string, project: string): Promise<{ expense: Claimed | null; project: Project | null }>
  // Reads the project the expense is filed under as evolve holds it,
  // null where it is filed under none, with who writes and the verdict
  // date, as the write's transaction reads them.
  filed(expense: string): Promise<{ filed: Rebill | null; by: By }>
  // Writes the filing evolve left, replacing any the expense was under:
  // a rebill is confluent, the last filing winning, so it checks no
  // version.
  append(next: Rebill): Promise<void>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the
// rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Rebills
