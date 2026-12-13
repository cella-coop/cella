import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

const field = 'proposal.proposal.title'

// A row as the fold writes it: every column but the body, its title
// `redacted`, the fold opening no commitment.
const written = (p: Evolved) => ({ ...p, title: 'redacted' })

// Replay equality (architecture.md, "Replay equality"): each way the
// proposals `db`, a folded scope, holds differ from `state`, evolved from
// its log: a proposal on one side alone or one whose row is unlike its
// other, and a title's commitment the fold applied that evolve does not
// hold, or one evolve holds that the fold did not apply, an erasure
// taking it from both.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT p.circle, p.id, p.title, p.joint, p.state, to_char(p.created, 'YYYY-MM-DD') AS created,
       to_char(p.opened, 'YYYY-MM-DD') AS opened, to_char(p.ended, 'YYYY-MM-DD') AS ended, p.motion, p.adopted
     FROM proposal.proposal p ORDER BY p.id`,
  )
  const held = new Map(rows.map((r) => [r.id, r]))
  const differ: string[] = []
  for (const p of state.values()) {
    const keys = Object.keys(written(p)).sort()
    const want = JSON.stringify(written(p), keys)
    const row = held.get(p.id)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${p.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.has(id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  const made = new Set([...state.values()].flatMap((p) => (p.title.commitment ? [`${p.id} ${p.title.n} ${p.title.commitment}`] : [])))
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
