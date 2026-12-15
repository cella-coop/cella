import type { Db } from '@cella/org-db'
import type { Commission } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// commissions `db`, a folded scope, holds differ from `state`, evolved
// from its log: a project linked on one side alone, or to another contact
// on its other. Every column but a commission's circle.
// Where `only` names projects, those alone.
export async function against(db: Db, state: Map<string, Commission>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Commission>(`SELECT project, contact FROM contact_project.commission WHERE $1::text[] IS NULL OR project = ANY($1) ORDER BY project`, [only ?? null])
  const held = new Map(rows.map((r) => [r.project, r]))
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.project))) {
    const row = held.get(r.project)
    if (!row) {
      differ.push(`commission ${r.project}: evolved for ${r.contact}, and not folded`)
    } else if (row.contact !== r.contact) {
      differ.push(`commission ${r.project}: evolved for ${r.contact}, folded for ${row.contact}`)
    }
  }
  for (const project of held.keys()) {
    if (!state.has(project)) {
      differ.push(`commission ${project}: folded, and evolved from no entry`)
    }
  }
  return differ
}
