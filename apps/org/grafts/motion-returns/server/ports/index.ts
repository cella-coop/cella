import type { Db } from '@cella/org-db'

// What motion-returns's reaction needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/terms.ts`, implements it.
export interface Terms {
  // Whether the policy is a rule marking a value of the returns feat's
  // that its work share's terms read.
  reads(policy: string): Promise<boolean>
}

// Opens the port on a connection, so its statements run where the
// handler runs.
export type Open = (tx: Db) => Terms
