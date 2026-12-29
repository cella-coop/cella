import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

const field = 'task.task.title'

// A row as the fold writes it: every column but its circle and its body,
// its title `redacted`, the fold opening no commitment.
const written = (t: Evolved) => ({ ...t, title: 'redacted' })

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// tasks `db`, a folded scope, holds differ from `state`, evolved from its
// log: a task on one side alone or one whose row is unlike its other,
// and a title's commitment the fold applied that evolve does not hold,
// or one evolve holds that the fold did not apply, an erasure taking it
// from both.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT t.id, t.title, t.status, t.priority, to_char(t.due, 'YYYY-MM-DD') AS due,
       to_char(t.created, 'YYYY-MM-DD') AS created, to_char(t.completed, 'YYYY-MM-DD') AS completed
     FROM task.task t ORDER BY t.id`,
  )
  const held = new Map(rows.map((r) => [r.id, r]))
  const differ: string[] = []
  for (const t of state.values()) {
    const keys = Object.keys(written(t)).sort()
    const want = JSON.stringify(written(t), keys)
    const row = held.get(t.id)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${t.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.has(id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  const made = new Set([...state.values()].flatMap((t) => (t.title.commitment ? [`${t.id} ${t.title.n} ${t.title.commitment}`] : [])))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = $1`,
    [field],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${field} ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${field} ${c}: evolved, and not folded`)
    }
  }
  return differ
}
