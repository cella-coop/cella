import type { Db } from '@cella/org-db'
import { fields, type Committed, type Credits } from '../../../shared/models/evolve.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// credits `db`, a folded scope, holds differ from `state`, evolved from
// its log: a credit on one side alone or one whose row is unlike its
// other, every column but its circle, its shares and its amount; and a
// commitment of its shares or amount the fold applied that evolve does
// not hold, or one evolve holds that the fold did not apply, an erasure
// taking it from both.
export async function against(db: Db, state: Credits): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT c.distribution, c.member, c.account, c.currency, to_char(c.until, 'YYYY-MM-DD') AS until, c.entry
     FROM account_membership_returns_transaction.credit c ORDER BY c.distribution, c.member`,
  )
  const held = new Map(rows.map((r) => [`${r.distribution} ${r.member}`, r]))
  const differ: string[] = []
  const made = new Set<string>()
  const of = (field: string, member: string, c: Committed | null) => {
    if (c?.commitment) {
      made.add(`${field} ${member} ${c.n} ${c.commitment}`)
    }
  }
  for (const [k, c] of state) {
    const { shares, amount, ...rest } = c
    of(fields.shares, c.member, shares)
    of(fields.amount, c.member, amount)
    const keys = Object.keys(rest).sort()
    const want = JSON.stringify(rest, keys)
    const row = held.get(k)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`credit ${k}: evolved ${want}, folded ${got}`)
    }
  }
  for (const k of held.keys()) {
    if (!state.has(k)) {
      differ.push(`credit ${k}: folded, and evolved from no entry`)
    }
  }
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT c.field || ' ' || c.subject || ' ' || c.n || ' ' || encode(c.commitment, 'hex') AS c FROM cella.commitment c WHERE c.field = ANY($1)`,
    [[fields.shares, fields.amount]],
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
