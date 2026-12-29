import { whole, type Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

// Each row unlike its other, by key: one on one side alone, or one whose
// columns differ.
function compare(want: Map<string, object>, held: Map<string, Record<string, unknown>>, differ: string[]) {
  for (const [key, w] of want) {
    const keys = Object.keys(w).sort()
    const evolved = JSON.stringify(w, keys)
    const row = held.get(key)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (evolved !== got) {
      differ.push(`${key}: evolved ${evolved}, folded ${got}`)
    }
  }
  for (const key of held.keys()) {
    if (!want.has(key)) {
      differ.push(`${key}: folded, and evolved from no entry`)
    }
  }
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// projects `db`, a folded scope, holds differ from `state`, evolved from
// its log: a project or a milestone on one side alone, or one whose row,
// every column but a project's body, its budget in its currency's minor
// units, is unlike its other.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows: projects } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT p.id, p.title, p.circle, p.summary, to_char(p.started, 'YYYY-MM-DD') AS started, to_char(p.due, 'YYYY-MM-DD') AS due,
       p.currency, cella.minor(p.budget) AS budget, to_char(p.archived, 'YYYY-MM-DD') AS archived, p.icon
     FROM project.project p ORDER BY p.id`,
  )
  const { rows: milestones } = await db.query<Record<string, unknown> & { project: string; n: number }>(
    `SELECT m.circle, m.project, m.n, m.title, to_char(m.due, 'YYYY-MM-DD') AS due, to_char(m.completed, 'YYYY-MM-DD') AS completed
     FROM project.milestone m ORDER BY m.project, m.n`,
  )
  const differ: string[] = []
  compare(
    new Map([...state.values()].map(({ milestones: _, ...p }) => [p.id, p])),
    new Map(projects.map((r) => [r.id, { ...r, budget: whole(r.budget, true) }])),
    differ,
  )
  compare(
    new Map([...state.values()].flatMap((p) => p.milestones.map((m) => [`${m.project} milestone ${m.n}`, m] as const))),
    new Map(milestones.map((r) => [`${r.project} milestone ${r.n}`, r])),
    differ,
  )
  return differ
}
