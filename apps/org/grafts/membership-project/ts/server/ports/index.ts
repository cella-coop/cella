import type { Db } from '@cella/org-db'
import type { Crew, Share } from '../../shared/models/actions.ts'

// What membership-project's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/crews.ts`, implements it.
export interface Crews {
  // The circle a project sits in, or null where there is no such project.
  circle(project: string): Promise<string | null>
  // Replaces a project's lead with the one named, or no one, and its
  // members with the whole list named.
  crew(input: Crew): Promise<void>
  // Grants a member a share of a project's budget on the verdict date, in
  // the project's currency, and returns the share's id, currency and day.
  grant(input: Share): Promise<{ id: string; currency: string; granted: string }>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenCrews = (tx: Db) => Crews
