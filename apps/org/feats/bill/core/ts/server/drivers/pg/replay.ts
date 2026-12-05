import { whole, type Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// bills `db`, a folded scope, holds differ from `state`, evolved from its
// log: a bill on one side alone, or one whose row, every column but its
// body, each amount in its currency's minor units, is unlike its other.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT b.circle, b.id, b.supplier, b.reference, to_char(b.issued, 'YYYY-MM-DD') AS issued, to_char(b.due, 'YYYY-MM-DD') AS due,
       b.label, b.category, b.currency, cella.minor(b.net) AS net, cella.minor(b.vat) AS vat, cella.minor(b.total) AS total,
       b.status, to_char(b.recorded, 'YYYY-MM-DD') AS recorded, b.recorder, to_char(b.approved, 'YYYY-MM-DD') AS approved,
       b.approver, to_char(b.paid, 'YYYY-MM-DD') AS paid
     FROM bill.bill b ORDER BY b.id`,
  )
  const held = new Map(rows.map((r) => [r.id, { ...r, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total) }]))
  const differ: string[] = []
  for (const b of state.values()) {
    const keys = Object.keys(b).sort()
    const want = JSON.stringify(b, keys)
    const row = held.get(b.id)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${b.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.has(id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  return differ
}
