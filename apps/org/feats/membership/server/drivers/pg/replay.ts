import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// memberships `db`, a folded scope, holds differ from `state`, evolved
// from its log: a membership on one side alone, or one whose row, every
// column but its circle, is unlike its other. The shares of each member
// `credited` names, which an extender credited (`membership.fold_credit`),
// are its graft's to evolve, and left out.
export async function against(db: Db, state: Map<string, Evolved>, credited: ReadonlySet<string> = new Set()): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { address: string }>(
    `SELECT m.address, m.status, to_char(m.since, 'YYYY-MM-DD') AS since, m.shares, to_char(m.invited, 'YYYY-MM-DD') AS invited,
       to_char(m.applied, 'YYYY-MM-DD') AS applied, to_char(m.suspended, 'YYYY-MM-DD') AS suspended,
       to_char(m.reinstated, 'YYYY-MM-DD') AS reinstated, to_char(m.exited, 'YYYY-MM-DD') AS exited, m.exit
     FROM membership.member m ORDER BY m.address`,
  )
  const held = new Map(rows.map((r) => [r.address, r]))
  const differ: string[] = []
  for (const m of state.values()) {
    const keys = Object.keys(m).filter((k) => k !== 'shares' || !credited.has(m.address)).sort()
    const want = JSON.stringify(m, keys)
    const row = held.get(m.address)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${m.address}: evolved ${want}, folded ${got}`)
    }
  }
  for (const address of held.keys()) {
    if (!state.has(address)) {
      differ.push(`${address}: folded, and evolved from no entry`)
    }
  }
  return differ
}
