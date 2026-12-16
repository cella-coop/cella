import type { Db } from '@cella/org-db'
import type { Filing } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// filings `db`, a folded scope, holds differ from `state`, evolved from
// its log: a task filed on one side alone, or under another project or
// milestone on its other. Every column but a filing's circle.
// Where `only` names tasks, those alone.
export async function against(db: Db, state: Map<string, Filing>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Filing>(`SELECT task, project, milestone FROM project_task.filing WHERE $1::text[] IS NULL OR task = ANY($1) ORDER BY task`, [only ?? null])
  const held = new Map(rows.map((r) => [r.task, r]))
  const place = (f: Filing) => (f.milestone === null ? f.project : `${f.project}#${f.milestone}`)
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.task))) {
    const row = held.get(r.task)
    if (!row) {
      differ.push(`filing ${r.task}: evolved filed under ${place(r)}, and not folded`)
    } else if (place(row) !== place(r)) {
      differ.push(`filing ${r.task}: evolved filed under ${place(r)}, folded under ${place(row)}`)
    }
  }
  for (const task of held.keys()) {
    if (!state.has(task)) {
      differ.push(`filing ${task}: folded, and evolved from no entry`)
    }
  }
  return differ
}
