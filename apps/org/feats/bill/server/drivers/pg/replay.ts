import { whole, type Db } from '@cella/org-db'
import type { Entry, Evolved } from '../../../shared/models/evolve.ts'

// The log's settled entries, in order, each applied item of a call
// (`cella.items`) in the call's order, as `cella.fold_log` hands it to a
// fold; a forgone entry and a refused item, which no fold reads, left out.
export async function logged(db: Db): Promise<Entry[]> {
  const { rows } = await db.query<Entry>(
    `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
     FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
     WHERE l.settled ORDER BY l.n, i.at`,
  )
  return rows
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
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
