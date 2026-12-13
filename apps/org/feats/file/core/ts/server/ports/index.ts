import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// What a file needs before evolve makes it: its number, reserved, its
// circle, the root's, and the write's verdict date.
export interface Claim {
  file: string
  circle: string
  today: string
}

// What file's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/files.ts`, implements it. The bytes are its
// blob's, which blob's own `storing` stores.
export interface Files {
  // Reserves a file's number and names its circle, with the verdict date.
  claim(): Promise<Claim>
  // Inserts the file evolve made, in the circle claimed, pointing at the
  // blob the same write stored. False where it changed no row.
  append(next: Evolved, circle: string): Promise<boolean>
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
