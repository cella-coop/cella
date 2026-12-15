import type { Db } from '@cella/org-db'
import type { Booking } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// bookings `db`, a folded scope, holds differ from `state`, evolved from
// its log: an entry booked on one side alone, or to another project on
// its other. Every column but a booking's circle.
// Where `only` names entries, those alone.
export async function against(db: Db, state: Map<string, Booking>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Booking>(
    `SELECT entry::text AS entry, project FROM project_timesheet.booking WHERE $1::text[] IS NULL OR entry::text = ANY($1) ORDER BY entry`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [r.entry, r]))
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.entry))) {
    const row = held.get(r.entry)
    if (!row) {
      differ.push(`booking ${r.entry}: evolved booked to ${r.project}, and not folded`)
    } else if (row.project !== r.project) {
      differ.push(`booking ${r.entry}: evolved booked to ${r.project}, folded to ${row.project}`)
    }
  }
  for (const entry of held.keys()) {
    if (!state.has(entry)) {
      differ.push(`booking ${entry}: folded, and evolved from no entry`)
    }
  }
  return differ
}
