import type { Db } from '@cella/org-db'
import type { Billing } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// billings `db`, a folded scope, holds differ from `state`, evolved from
// its log: an invoice linked on one side alone, or to another contact on
// its other. Every column but a billing's circle.
// Where `only` names invoices, those alone.
export async function against(db: Db, state: Map<string, Billing>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Billing>(`SELECT invoice, contact FROM contact_invoice.billing WHERE $1::text[] IS NULL OR invoice = ANY($1) ORDER BY invoice`, [only ?? null])
  const held = new Map(rows.map((r) => [r.invoice, r]))
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.invoice))) {
    const row = held.get(r.invoice)
    if (!row) {
      differ.push(`billing ${r.invoice}: evolved billing ${r.contact}, and not folded`)
    } else if (row.contact !== r.contact) {
      differ.push(`billing ${r.invoice}: evolved billing ${r.contact}, folded billing ${row.contact}`)
    }
  }
  for (const invoice of held.keys()) {
    if (!state.has(invoice)) {
      differ.push(`billing ${invoice}: folded, and evolved from no entry`)
    }
  }
  return differ
}
