import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// postings `db`, a folded scope, links differ from `state`, evolved from
// its log: an entry linked on one side alone, or to another run or
// event on its other. Every column but a link's circle.
// Where `only` names entries, those alone.
export async function against(db: Db, state: Map<string, Link>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Link>(`SELECT entry, month, event FROM payslip_transaction.posting WHERE $1::text[] IS NULL OR entry = ANY($1) ORDER BY entry`, [only ?? null])
  const held = new Map(rows.map((r) => [r.entry, r]))
  const differ: string[] = []
  for (const l of [...state.values()].filter((l) => !only || only.includes(l.entry))) {
    const row = held.get(l.entry)
    if (!row) {
      differ.push(`payslip posting ${l.entry}: evolved ${l.month}'s ${l.event}, and not folded`)
    } else if (row.month !== l.month || row.event !== l.event) {
      differ.push(`payslip posting ${l.entry}: evolved ${l.month}'s ${l.event}, folded ${row.month}'s ${row.event}`)
    }
  }
  for (const entry of held.keys()) {
    if (!state.has(entry)) {
      differ.push(`payslip posting ${entry}: folded, and evolved from no entry`)
    }
  }
  return differ
}
