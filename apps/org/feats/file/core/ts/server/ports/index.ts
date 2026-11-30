import type { Db } from '@cella/org-db'
import type { Store } from '../../shared/models/file.ts'

// What file's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/files.ts`, implements it. The bytes are its
// blob's, which blob's own `storing` stores.
export interface Files {
  // Keeps a file pointing at a blob stored by the same write, uploaded by
  // the actor, of the class and about the subject named, and returns its
  // id.
  store(blob: string, input: Pick<Store, 'class' | 'subject'>, actor: string): Promise<string>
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
