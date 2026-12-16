import type { Db } from '@cella/org-db'
import type { AgentMandate } from '../../shared/models/evolve.ts'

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
