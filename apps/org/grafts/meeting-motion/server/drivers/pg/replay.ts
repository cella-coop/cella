import type { Db } from '@cella/org-db'
import type { Tabling } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// tablings `db`, a folded scope, holds differ from `state`, evolved from
// its log: a tabling on one side alone, or of another meeting or motion
// on its other. Every column but a tabling's circle. Where `only` names
// meetings, those alone.
export async function against(db: Db, state: Map<number, Tabling>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<{ item: string; meeting: string; motion: string }>(
    `SELECT item::text AS item, meeting, motion FROM meeting_motion.tabled WHERE $1::text[] IS NULL OR meeting = ANY($1) ORDER BY item`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [Number(r.item), { item: Number(r.item), meeting: r.meeting, motion: r.motion }]))
  const differ: string[] = []
  for (const t of [...state.values()].filter((t) => !only || only.includes(t.meeting))) {
    const row = held.get(t.item)
    if (!row) {
      differ.push(`tabling ${t.item}: evolved ${t.motion} at ${t.meeting}, and not folded`)
    } else if (row.meeting !== t.meeting || row.motion !== t.motion) {
      differ.push(`tabling ${t.item}: evolved ${t.motion} at ${t.meeting}, folded ${row.motion} at ${row.meeting}`)
    }
  }
  for (const item of held.keys()) {
    if (!state.has(item)) {
      differ.push(`tabling ${item}: folded, and evolved from no entry`)
    }
  }
  return differ
}
