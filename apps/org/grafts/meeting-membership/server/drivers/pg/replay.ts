import type { Db } from '@cella/org-db'
import { attendee, type Marked } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// marks `db`, a folded scope, holds differ from `state`, evolved from its
// log: a mark on one side alone, or with another status, day or marker on
// its other. Every column but a mark's circle. Where `only` names
// meetings, those alone.
export async function against(db: Db, state: Map<string, Marked>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Marked>(
    `SELECT meeting, member, status, to_char(marked, 'YYYY-MM-DD') AS marked, by
     FROM meeting_membership.attendance WHERE $1::text[] IS NULL OR meeting = ANY($1) ORDER BY meeting, member`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [attendee(r), r]))
  const said = (m: Marked) => `${m.status} on ${m.marked} by ${m.by}`
  const differ: string[] = []
  for (const m of [...state.values()].filter((m) => !only || only.includes(m.meeting))) {
    const row = held.get(attendee(m))
    if (!row) {
      differ.push(`mark ${attendee(m)}: evolved ${said(m)}, and not folded`)
    } else if (said(row) !== said(m)) {
      differ.push(`mark ${attendee(m)}: evolved ${said(m)}, folded ${said(row)}`)
    }
  }
  for (const key of held.keys()) {
    if (!state.has(key)) {
      differ.push(`mark ${key}: folded, and evolved from no entry`)
    }
  }
  return differ
}
