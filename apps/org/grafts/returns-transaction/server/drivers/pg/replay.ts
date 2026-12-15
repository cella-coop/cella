import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// distributions' entries `db`, a folded scope, links differ from
// `state`, evolved from its log: a distribution linked on one side alone,
// or to another entry on its other. Every column but a link's circle.
// Where `only` names distributions, those alone.
export async function against(db: Db, state: Map<string, Link>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Link>(`SELECT distribution, entry FROM returns_transaction.distribution WHERE $1::text[] IS NULL OR distribution = ANY($1) ORDER BY distribution`, [only ?? null])
  const held = new Map(rows.map((r) => [r.distribution, r]))
  const differ: string[] = []
  for (const l of [...state.values()].filter((l) => !only || only.includes(l.distribution))) {
    const row = held.get(l.distribution)
    if (!row) {
      differ.push(`distribution's entry ${l.distribution}: evolved ${l.entry}, and not folded`)
    } else if (row.entry !== l.entry) {
      differ.push(`distribution's entry ${l.distribution}: evolved ${l.entry}, folded ${row.entry}`)
    }
  }
  for (const distribution of held.keys()) {
    if (!state.has(distribution)) {
      differ.push(`distribution's entry ${distribution}: folded, and evolved from no entry`)
    }
  }
  return differ
}
