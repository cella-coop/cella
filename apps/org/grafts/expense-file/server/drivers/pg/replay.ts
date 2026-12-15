import type { Db } from '@cella/org-db'
import type { Linked } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// receipts `db`, a folded scope, links differ from `state`, evolved from
// its log: a file linked on one side alone, or to another expense on its
// other. Every column but a link's circle.
// Where `only` names files, those alone.
export async function against(db: Db, state: Map<string, Linked>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Linked>(`SELECT expense, file FROM expense_file.receipt WHERE $1::text[] IS NULL OR file = ANY($1) ORDER BY file`, [only ?? null])
  const held = new Map(rows.map((r) => [r.file, r]))
  const differ: string[] = []
  for (const l of [...state.values()].filter((l) => !only || only.includes(l.file))) {
    const row = held.get(l.file)
    if (!row) {
      differ.push(`receipt ${l.file}: evolved attached to ${l.expense}, and not folded`)
    } else if (row.expense !== l.expense) {
      differ.push(`receipt ${l.file}: evolved attached to ${l.expense}, folded to ${row.expense}`)
    }
  }
  for (const file of held.keys()) {
    if (!state.has(file)) {
      differ.push(`receipt ${file}: folded, and evolved from no entry`)
    }
  }
  return differ
}
