import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What membership's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/members.ts`, implements it.
export interface Members {
  // Reads a membership as evolve holds it, as the connection it is opened
  // on reads: opened on the reader's, before the write's transaction,
  // null where no one holds one under the address or its reader cannot
  // read it.
  load(address: string): Promise<Evolved | null>
  // Who writes, and the verdict date, as the write's transaction reads
  // them.
  by(): Promise<By>
  // How many entries the log holds, as the write's transaction reads
  // it: none before the founding.
  logged(): Promise<number>
  // The root circle an admission makes its member a member of, and the
  // role it seats them in there: `member` while the root circle holds a
  // role of that id, as Lanterne's does until the mandates design's next
  // increment retires it, and none otherwise, a plain circle membership.
  root(): Promise<{ circle: string | null; role: string | null }>
  // Whether a membership is active on the verdict date
  // (`membership.active`), as the write's transaction reads it.
  active(address: string): Promise<boolean>
  // Writes the membership evolve left: one made, `from` null, inserted,
  // in the assembly's circle; one moved only where its status and each
  // value that changes are still as `from` was loaded, its version, and
  // only the values `next` changed. False where it changed no row.
  append(next: Evolved, from: Evolved | null): Promise<boolean>
  // Records a link's digest, in hex, for a member on the verdict date.
  link(member: string, digest: string): Promise<void>
  // The digest, in hex, of the member's link a secret, in hex, is the
  // preimage of, or null where it is no link of theirs.
  linked(secret: string, member: string): Promise<string | null>
  // Whether the member has taken up their invitation.
  accepted(member: string): Promise<boolean>
  // Records the invitation taken up by a device's key, in hex, under its
  // label, on the verdict date, and returns the day.
  accept(member: string, key: string, label: string): Promise<string>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Members
