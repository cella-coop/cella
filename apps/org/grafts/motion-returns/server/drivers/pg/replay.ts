import type { Db } from '@cella/org-db'
import type { Moved } from '../../../shared/models/evolve.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way what
// `motion_returns.approval` reads in `db`, a folded scope, differs from
// `state`, evolved from its log: a motion moving to approve a
// distribution more or fewer times on one side than on the other. The
// view names no action's place, so the two compare by each
// distribution's and motion's count. Where `only` names motions, those
// alone.
export async function against(db: Db, state: Map<string, Moved>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<{ motion: string; distribution: string; count: number }>(
    `SELECT motion, distribution, count(*)::integer AS count FROM motion_returns.approval
     WHERE $1::text[] IS NULL OR motion = ANY($1) GROUP BY motion, distribution ORDER BY motion, distribution`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [`${r.distribution} by ${r.motion}`, r.count]))
  const evolved = new Map<string, number>()
  for (const a of [...state.values()].filter((a) => !only || only.includes(a.motion))) {
    const key = `${a.distribution} by ${a.motion}`
    evolved.set(key, (evolved.get(key) ?? 0) + 1)
  }
  const differ: string[] = []
  for (const key of new Set([...evolved.keys(), ...held.keys()])) {
    const [e, f] = [evolved.get(key) ?? 0, held.get(key) ?? 0]
    if (e !== f) {
      differ.push(`approval of ${key}: evolved ${e} times, folded ${f}`)
    }
  }
  return differ
}
