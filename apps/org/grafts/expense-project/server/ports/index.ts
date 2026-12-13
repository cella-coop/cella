import type { Db } from '@cella/org-db'

// What expense-project's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/rebills.ts`, implements it.
export interface Rebills {
  // The circle an expense is in, none where it does not exist.
  circle(expense: string): Promise<string | undefined>
  // Files the expense under the project, replacing any it was under.
  rebill(expense: string, project: string): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Rebills
