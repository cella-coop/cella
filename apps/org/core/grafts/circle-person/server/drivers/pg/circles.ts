import type { Db } from '@cella/org-db'
import type { Offered } from '../../../shared/models/commands.ts'

// The circles a new agent may be owned by: those its reader reads, each
// by its id and its name, the assembly first.
export async function offered(db: Db): Promise<Offered> {
  const { rows } = await db.query<{ id: string; name: string }>('SELECT id, name FROM circle.circle ORDER BY assembly DESC, name')
  return { circles: rows }
}
