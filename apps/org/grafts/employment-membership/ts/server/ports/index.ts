import type { Db } from '@cella/org-db'
import type { Open, Opened } from '../../shared/models/path.ts'

// What employment-membership's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/candidacy.ts`, implements it.
export interface Candidacies {
  // Opens a worker's candidacy on the verdict date, from their hire to
  // the day before, pledging the shares, and returns it with the worker's
  // circle; null where the address names no worker hired before that day.
  open(input: Open): Promise<(Opened & { circle: string }) | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenCandidacies = (tx: Db) => Candidacies
