import { isDeepStrictEqual } from 'node:util'
import type { Db } from '@cella/org-db'
import { kept, type Replaced } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the rows
// of what a change replaced `db`, a folded scope, holds differ from
// `state`, evolved from its log: a row on one side alone, or replacing
// another value on its other. Every column but a row's circle, the
// motion's. Where `only` names motions, theirs alone.
export async function against(db: Db, state: Map<string, Replaced>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Replaced>(
    `SELECT motion, op, subject, what, was FROM membership_motion.replaced
     WHERE $1::text[] IS NULL OR motion = ANY($1) ORDER BY motion, op, subject, what`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [kept(r), r]))
  const differ: string[] = []
  for (const [k, r] of [...state].filter(([, r]) => !only || only.includes(r.motion))) {
    const row = held.get(k)
    if (!row) {
      differ.push(`replaced ${k}: evolved, and not folded`)
    } else if (!isDeepStrictEqual(row.was ?? null, r.was ?? null)) {
      differ.push(`replaced ${k}: evolved was ${JSON.stringify(r.was)}, folded ${JSON.stringify(row.was)}`)
    }
  }
  for (const k of held.keys()) {
    if (!state.has(k)) {
      differ.push(`replaced ${k}: folded, and evolved from no entry`)
    }
  }
  return differ
}
