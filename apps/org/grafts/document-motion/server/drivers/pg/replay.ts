import type { Db } from '@cella/org-db'
import type { Moved } from '../../../shared/models/evolve.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way what
// `document_motion.adoption` reads in `db`, a folded scope, differs from
// `state`, evolved from its log: a motion moving to adopt a version more
// or fewer times on one side than on the other. The view names no
// action's place, so the two compare by each motion's and version's
// count. Where `only` names motions, those alone.
export async function against(db: Db, state: Map<string, Moved>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<{ motion: string; version: string; count: number }>(
    `SELECT motion, version, count(*)::integer AS count FROM document_motion.adoption
     WHERE $1::text[] IS NULL OR motion = ANY($1) GROUP BY motion, version ORDER BY motion, version`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [`${r.motion} ${r.version}`, r.count]))
  const evolved = new Map<string, number>()
  for (const a of [...state.values()].filter((a) => !only || only.includes(a.motion))) {
    const key = `${a.motion} ${a.version}`
    evolved.set(key, (evolved.get(key) ?? 0) + 1)
  }
  const differ: string[] = []
  for (const key of new Set([...evolved.keys(), ...held.keys()])) {
    const [e, f] = [evolved.get(key) ?? 0, held.get(key) ?? 0]
    if (e !== f) {
      differ.push(`adoption ${key.replace(' ', ' of ')}: evolved ${e} times, folded ${f}`)
    }
  }
  return differ
}
