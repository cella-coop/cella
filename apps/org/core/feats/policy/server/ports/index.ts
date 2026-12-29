import type { Db } from '@cella/org-db'
import type { Adopting, Kind } from '../../shared/models/index.ts'

// A default of a legal form as a founding takes it: its id, its place in
// the form's order, its kind, and its wordings and protecting procedure
// as they read on the verdict date.
export interface Offered {
  id: string
  n: number
  kind: Kind
  legal: string
  friendly: string | null
  protected: string | null
}

// What policy's part of a founding needs of storage, said by what the
// feat does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/found.ts`, implements it, on
// the write's transaction.
export interface Founding {
  // How many entries the log holds: none before the founding.
  logged(): Promise<number>
  // The write's verdict date, YYYY-MM-DD.
  today(): Promise<string>
  // The defaults of a form, in its order, each as its wording in force
  // on the verdict date reads; none for a form cella offers none of.
  offered(form: string): Promise<Offered[]>
  // What keeps a policy of these terms from taking the default `takes`,
  // as the register judges it on the verdict date (`policy.takes_flaw`),
  // or null where it takes it as it reads.
  flaw(takes: string, p: { kind: string; legal: string; friendly: string | null; protected: string | null }): Promise<string | null>
  // Adopts a policy through the register's own function, which refuses
  // what it refuses; the id and the hash in hex it keeps.
  adopt(p: Adopting): Promise<{ id: string; hash: string }>
}

// The port opened on a write's transaction.
export type Open = (tx: Db) => Founding
