import type { Db } from '@cella/org-db'
import type { Rebill } from '../../../shared/models/rebill.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// filings `db`, a folded scope, holds differ from `state`, evolved from
// its log: an expense filed on one side alone, or under another project
// on its other. Every column but a filing's circle.
// Where `only` names expenses, those alone.
export async function against(db: Db, state: Map<string, Rebill>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Rebill>(`SELECT expense, project FROM expense_project.rebill WHERE $1::text[] IS NULL OR expense = ANY($1) ORDER BY expense`, [only ?? null])
  const held = new Map(rows.map((r) => [r.expense, r]))
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.expense))) {
    const row = held.get(r.expense)
    if (!row) {
      differ.push(`rebill ${r.expense}: evolved filed under ${r.project}, and not folded`)
    } else if (row.project !== r.project) {
      differ.push(`rebill ${r.expense}: evolved filed under ${r.project}, folded under ${row.project}`)
    }
  }
  for (const expense of held.keys()) {
    if (!state.has(expense)) {
      differ.push(`rebill ${expense}: folded, and evolved from no entry`)
    }
  }
  return differ
}
