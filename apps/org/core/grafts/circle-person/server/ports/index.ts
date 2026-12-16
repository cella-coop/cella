import type { Db } from '@cella/org-db'
import type { AgentMandate, SupportMandate } from '../../shared/models/evolve.ts'

// What circle-person's handlers need of storage to keep an agent's
// mandate, said by what the graft does (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/mandates.ts`, implements it.
export interface Mandates {
  // The agent named, with its owning circle, null where it is no agent;
  // its mandate, null where it holds none; who writes and the verdict
  // date.
  load(agent: string): Promise<{ agent: { address: string; circle: string } | null; mandate: AgentMandate | null; actor: string; today: string }>
  // Writes the mandate evolve left, replacing the agent's row.
  put(next: AgentMandate): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Mandates

// What its handlers need to keep a support mandate. Its pg driver,
// `drivers/pg/supports.ts`, implements it.
export interface Supports {
  // The support mandate of the person in the circle and role, null where
  // there is none, and the verdict date, read once the person's other
  // grants and ends under way have committed.
  load(person: string, circle: string, role: string): Promise<{ support: SupportMandate | null; today: string }>
  // Why a grant on these terms is not sound on the verdict date, or null:
  // the SQL the notary judges it by (`circle_person.support_flaw`).
  flaw(circle: string, person: string, role: string, until: string): Promise<string | null>
  // Writes the support mandate evolve left, replacing its row, false where
  // the person holds one in another circle or role on the day it is
  // granted, which it leaves as it was.
  put(next: SupportMandate): Promise<boolean>
}

export type OpenSupports = (tx: Db) => Supports
