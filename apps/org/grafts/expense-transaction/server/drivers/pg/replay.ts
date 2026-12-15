import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// postings `db`, a folded scope, links differ from `state`, evolved from
// its log: an entry linked on one side alone, or to another expense or
// event on its other. Every column but a link's circle.
// Where `only` names entries, those alone.
export async function against(db: Db, state: Map<string, Link>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Link>(`SELECT entry, expense, event FROM expense_transaction.posting WHERE $1::text[] IS NULL OR entry = ANY($1) ORDER BY entry`, [only ?? null])
  const held = new Map(rows.map((r) => [r.entry, r]))
  const differ: string[] = []
  for (const l of [...state.values()].filter((l) => !only || only.includes(l.entry))) {
    const row = held.get(l.entry)
    if (!row) {
      differ.push(`posting ${l.entry}: evolved ${l.expense}'s ${l.event}, and not folded`)
    } else if (row.expense !== l.expense || row.event !== l.event) {
      differ.push(`posting ${l.entry}: evolved ${l.expense}'s ${l.event}, folded ${row.expense}'s ${row.event}`)
    }
  }
  for (const entry of held.keys()) {
    if (!state.has(entry)) {
      differ.push(`posting ${entry}: folded, and evolved from no entry`)
    }
  }
  return differ
}
