import type { Db } from '@cella/org-db'
import type { Store } from '../../shared/models/file.ts'

// What file's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/files.ts`, implements it.
export interface Files {
  // Stores a file uploaded by the actor on the verdict date, and returns
  // its id and the BLAKE3 of its bytes, in hex, which the database
  // computes.
  store(input: Store, actor: string): Promise<{ id: string; hash: string }>
  // Locks a file's row and returns the hash of its saved body, empty for
  // none.
  lock(file: string): Promise<string>
  // Saves a file's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such file.
  save(file: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Files
