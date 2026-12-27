import type { Db } from '@cella/org-db'
import { figures, type Evolved, type Slip } from '../../../shared/models/evolve.ts'

const fields = figures.map((f) => `payslip.payslip.${f}`)

// A payslip as the fold writes it: its month, member and currency, each
// figure null, the fold opening no commitment and an amount taking
// none; its circle, its body and its minutes left out.
const written = (p: Slip) => ({ month: p.month, member: p.member, currency: p.currency, ...Object.fromEntries(figures.map((f) => [f, null])) })

// A run as the fold writes it: every column but its circle.
const run = ({ payslips: _, ...r }: Evolved) => r

// Each way `held` and `want`, rows by key, differ: a row on one side
// alone or one unlike its other.
function differ(held: Map<string, Record<string, unknown>>, want: Map<string, Record<string, unknown>>): string[] {
  const found: string[] = []
  for (const [key, w] of want) {
    const keys = Object.keys(w).sort()
    const row = held.get(key)
    const a = JSON.stringify(w, keys)
    const b = row ? JSON.stringify(row, keys) : 'nothing'
    if (a !== b) {
      found.push(`${key}: evolved ${a}, folded ${b}`)
    }
  }
  for (const key of held.keys()) {
    if (!want.has(key)) {
      found.push(`${key}: folded, and evolved from no entry`)
    }
  }
  return found
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// runs and payslips `db`, a folded scope, holds differ from `state`,
// evolved from its log: a run or a payslip on one side alone or one
// whose row is unlike its other, and a figure's commitment the fold
// applied that evolve does not hold, or one evolve holds that the fold
// did not apply, an erasure taking it from both. Where `only` names
// months, those runs alone, and the commitments of the entries that
// made their payslips.
export async function against(db: Db, state: Map<string, Evolved>, only?: string[]): Promise<string[]> {
  const months = only ?? null
  const evolved = [...state.values()].filter((r) => !months || months.includes(r.month))
  const { rows: runs } = await db.query<Record<string, unknown> & { month: string }>(
    `SELECT r.month, to_char(r.generated, 'YYYY-MM-DD') AS generated, to_char(r.approved, 'YYYY-MM-DD') AS approved,
       r.approver, to_char(r.paid, 'YYYY-MM-DD') AS paid
     FROM payslip.run r WHERE $1::text[] IS NULL OR r.month = ANY ($1) ORDER BY r.month`,
    [months],
  )
  const { rows: slips } = await db.query<Record<string, unknown> & { month: string; member: string }>(
    `SELECT p.month, p.member, p.currency::text AS currency, cella.minor(p.gross) AS gross, cella.minor(p.employee) AS employee,
       cella.minor(p.employer) AS employer, cella.minor(p.net) AS net
     FROM payslip.payslip p WHERE $1::text[] IS NULL OR p.month = ANY ($1) ORDER BY p.month, p.member`,
    [months],
  )
  const slip = (p: { month: string; member: string }) => `${p.month}~${p.member}`
  const found = [
    ...differ(new Map(runs.map((r) => [r.month, r])), new Map(evolved.map((r) => [r.month, run(r)]))),
    ...differ(new Map(slips.map((p) => [slip(p), p])), new Map(evolved.flatMap((r) => r.payslips.map((p) => [slip(p), written(p)])))),
  ]
  const made = new Set(
    evolved.flatMap((r) => r.payslips.flatMap((p) =>
      figures.flatMap((f) => (p[f].commitment ? [`payslip.payslip.${f} ${p.member} ${p[f].n} ${p[f].commitment}`] : [])))),
  )
  const ns = months ? [...new Set(evolved.flatMap((r) => r.payslips.flatMap((p) => figures.map((f) => p[f].n))))] : null
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT field || ' ' || subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment
     WHERE field = ANY ($1) AND ($2::bigint[] IS NULL OR n = ANY ($2))`,
    [fields, ns],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      found.push(`commitment ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      found.push(`commitment ${c}: evolved, and not folded`)
    }
  }
  return found
}
