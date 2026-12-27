import type { Db } from '@cella/org-db'
import type { Timed } from '../../../shared/models/evolve.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// commitments `db`, a folded scope, applied to `payslip.payslip.minutes`
// differ from `state`, evolved from its log: a commitment the fold
// applied that evolve does not hold, or one evolve holds that the fold
// did not apply, an erasure taking it from both. Where `only` names
// months, the commitments of the entries that timed their payslips
// alone.
export async function against(db: Db, state: Map<string, Timed>, only?: string[]): Promise<string[]> {
  const timed = [...state.values()].filter((t) => !only || only.includes(t.month))
  const made = new Set(timed.flatMap((t) => (t.minutes.commitment ? [`${t.member} ${t.minutes.n} ${t.minutes.commitment}`] : [])))
  const ns = only ? [...new Set(timed.map((t) => t.minutes.n))] : null
  const { rows } = await db.query<{ c: string }>(
    `SELECT subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment
     WHERE field = 'payslip.payslip.minutes' AND ($1::bigint[] IS NULL OR n = ANY ($1))`,
    [ns],
  )
  const folded = new Set(rows.map((r) => r.c))
  const differ: string[] = []
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`minutes ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`minutes ${c}: evolved, and not folded`)
    }
  }
  return differ
}
