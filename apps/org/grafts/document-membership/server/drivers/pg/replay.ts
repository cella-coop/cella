import type { Db } from '@cella/org-db'
import { reading } from '../../../shared/models/evolve.ts'
import type { Marked } from '../../../shared/models/reading.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// readings `db`, a folded scope, holds differ from `state`, evolved from
// its log: a reading on one side alone, or on another day on its other.
// Every column but a reading's circle. Where `only` names versions, those
// alone.
export async function against(db: Db, state: Map<string, Marked>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Marked>(
    `SELECT version, member, to_char(read, 'YYYY-MM-DD') AS read FROM document_membership.reading WHERE $1::text[] IS NULL OR version = ANY($1) ORDER BY version, member`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [reading(r), r]))
  const differ: string[] = []
  for (const r of [...state.values()].filter((r) => !only || only.includes(r.version))) {
    const row = held.get(reading(r))
    if (!row) {
      differ.push(`reading ${reading(r)}: evolved read on ${r.read}, and not folded`)
    } else if (row.read !== r.read) {
      differ.push(`reading ${reading(r)}: evolved read on ${r.read}, folded on ${row.read}`)
    }
  }
  for (const key of held.keys()) {
    if (!state.has(key)) {
      differ.push(`reading ${key}: folded, and evolved from no entry`)
    }
  }
  return differ
}
