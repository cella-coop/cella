import type { Db } from '@cella/org-db'
import type { Assignee } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// assignments `db`, a folded scope, holds differ from `state`, evolved
// from its log: a task assigned on one side alone, or to another member
// on its other. Every column but an assignment's circle.
// Where `only` names tasks, those alone.
export async function against(db: Db, state: Map<string, Assignee>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Assignee>(`SELECT task, member FROM membership_task.assignment WHERE $1::text[] IS NULL OR task = ANY($1) ORDER BY task`, [only ?? null])
  const held = new Map(rows.map((r) => [r.task, r]))
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.task))) {
    const row = held.get(r.task)
    if (!row) {
      differ.push(`assignment ${r.task}: evolved given to ${r.member}, and not folded`)
    } else if (row.member !== r.member) {
      differ.push(`assignment ${r.task}: evolved given to ${r.member}, folded to ${row.member}`)
    }
  }
  for (const task of held.keys()) {
    if (!state.has(task)) {
      differ.push(`assignment ${task}: folded, and evolved from no entry`)
    }
  }
  return differ
}
