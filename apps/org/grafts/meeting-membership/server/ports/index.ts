import type { Db } from '@cella/org-db'
import type { Marked } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// A meeting as a mark needs it: its circle and where it stands.
export interface Meeting {
  id: string
  circle: string
  status: string
  settled: string | null
}

// What meeting-membership's writes need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/marking.ts`, implements it.
export interface Marking {
  // Reads the meeting a mark names, none where there is no such meeting,
  // the member's mark at it as evolve holds it, null where they have
  // none, and who writes on the verdict date.
  load(meeting: string, member: string): Promise<{ meeting: Meeting | undefined; mark: Marked | null; by: By }>
  // Writes the mark evolve left, replacing the one before it: a mark is
  // confluent, so it checks no version.
  append(next: Marked): Promise<void>
}

// Opens the port on a write's transaction, so its statements run where
// the handler runs.
export type Open = (tx: Db) => Marking
