import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

const field = 'employment.worker.name'

// A row as the fold writes it: every column but the circle, the name
// `redacted` where a commitment stands and null where none does.
const written = (w: Evolved) => ({ ...w, name: w.name ? 'redacted' : null })

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// workers `db`, a folded scope, holds differ from `state`, evolved from
// its log: a worker on one side alone or one whose row is unlike its
// other, and a name's commitment the fold applied that evolve does not
// hold, or one evolve holds that the fold did not apply, an erasure
// taking it from both.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { address: string }>(
    `SELECT w.address, w.name, w.job, w.contract, to_char(w.start, 'YYYY-MM-DD') AS start, to_char(w.until, 'YYYY-MM-DD') AS until,
            w.minutes, to_char(w.hired, 'YYYY-MM-DD') AS hired, w.membership::float8 AS membership
     FROM employment.worker w ORDER BY w.address`,
  )
  const held = new Map(rows.map((r) => [r.address, r]))
  const differ: string[] = []
  for (const w of state.values()) {
    const keys = Object.keys(written(w)).sort()
    const want = JSON.stringify(written(w), keys)
    const row = held.get(w.address)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${w.address}: evolved ${want}, folded ${got}`)
    }
  }
  for (const address of held.keys()) {
    if (!state.has(address)) {
      differ.push(`${address}: folded, and evolved from no entry`)
    }
  }
  const made = new Set(
    [...state.values()].flatMap((w) => (w.name?.commitment ? [`${field} ${w.address} ${w.name.n} ${w.name.commitment}`] : [])),
  )
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT field || ' ' || subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = $1`,
    [field],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${c}: evolved, and not folded`)
    }
  }
  return differ
}
