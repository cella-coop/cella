import type { Db } from '@cella/org-db'
import type { Kept } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// minutes `db`, a folded scope, holds differ from `state`, evolved from
// its log: minutes on one side alone, or kept in another document on its
// other. Every column but the minutes' circle. Where `only` names
// meetings, those alone.
export async function against(db: Db, state: Map<string, Kept>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Kept>(
    `SELECT meeting, document FROM document_meeting.minutes WHERE $1::text[] IS NULL OR meeting = ANY($1) ORDER BY meeting`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [r.meeting, r]))
  const differ: string[] = []
  for (const k of [...state.values()].filter((k) => !only || only.includes(k.meeting))) {
    const row = held.get(k.meeting)
    if (!row) {
      differ.push(`minutes of ${k.meeting}: evolved kept in ${k.document}, and not folded`)
    } else if (row.document !== k.document) {
      differ.push(`minutes of ${k.meeting}: evolved kept in ${k.document}, folded in ${row.document}`)
    }
  }
  for (const meeting of held.keys()) {
    if (!state.has(meeting)) {
      differ.push(`minutes of ${meeting}: folded, and evolved from no entry`)
    }
  }
  return differ
}
