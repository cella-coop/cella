import type { Db } from '@cella/org-db'
import type { Status } from '../../shared/models/attendance.ts'

// What meeting-membership's writes need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/marking.ts`, implements it.
export interface Marking {
  // Marks a member's attendance at a meeting on the verdict date, by
  // the actor, the last mark winning.
  mark(meeting: string, member: string, status: Status, by: string): Promise<void>
  // The circle a meeting sits in, none where there is no such meeting.
  circleOf(meeting: string): Promise<string | undefined>
}

// Opens the port on a write's transaction, so its statements run where
// the handler runs.
export type Open = (tx: Db) => Marking
