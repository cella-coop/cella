import type { Db } from '@cella/org-db'
import type { Charge } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// charges `db`, a folded scope, holds differ from `state`, evolved from
// its log: an invoice linked on one side alone, or to another project on
// its other. Every column but a charge's circle.
// Where `only` names invoices, those alone.
export async function against(db: Db, state: Map<string, Charge>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Charge>(`SELECT invoice, project FROM invoice_project.charge WHERE $1::text[] IS NULL OR invoice = ANY($1) ORDER BY invoice`, [only ?? null])
  const held = new Map(rows.map((r) => [r.invoice, r]))
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.invoice))) {
    const row = held.get(r.invoice)
    if (!row) {
      differ.push(`charge ${r.invoice}: evolved charged to ${r.project}, and not folded`)
    } else if (row.project !== r.project) {
      differ.push(`charge ${r.invoice}: evolved charged to ${r.project}, folded charged to ${row.project}`)
    }
  }
  for (const invoice of held.keys()) {
    if (!state.has(invoice)) {
      differ.push(`charge ${invoice}: folded, and evolved from no entry`)
    }
  }
  return differ
}
