import type { Db } from '@cella/org-db'
import { fields, type Committed, type Instalments } from '../../../shared/models/evolve.ts'

// Each way `rows`, a folded table keyed by `key`, differs from
// `evolved`, by `what` and the key: a record on one side alone or one
// whose row is unlike its other.
function compare<T extends object>(what: string, key: (r: Record<string, unknown>) => string, rows: Record<string, unknown>[], evolved: Map<string, T>): string[] {
  const held = new Map(rows.map((r) => [key(r), r]))
  const differ: string[] = []
  for (const [k, v] of evolved) {
    const keys = Object.keys(v).sort()
    const want = JSON.stringify(v, keys)
    const row = held.get(k)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${what} ${k}: evolved ${want}, folded ${got}`)
    }
  }
  for (const k of held.keys()) {
    if (!evolved.has(k)) {
      differ.push(`${what} ${k}: folded, and evolved from no entry`)
    }
  }
  return differ
}

// A row as evolve holds it, its commitment left out, compared apart.
const bare = <T extends object>(m: Map<string, T>, drop: keyof T) =>
  new Map([...m].map(([k, x]) => {
    const { [drop]: _, ...rest } = x
    return [k, rest]
  }))

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// instalments `db`, a folded scope, holds differ from `state`, evolved
// from its log: a plan, what a month withheld or a payment in through pay
// on one side alone or one whose row is unlike its other, every column
// but its circle and a personal figure; and a commitment of such a figure,
// every instalment a spread committed to among them, the fold applied that evolve does not hold, or one evolve holds that
// the fold did not apply, an erasure taking it from both. A payment in's
// commitments the founding carried are account-membership-transaction's
// to compare, with every other of its table's: of them only those of a
// run's payment evolve withheld by are compared here.
export async function against(db: Db, state: Instalments): Promise<string[]> {
  const { rows: plans } = await db.query<Record<string, unknown>>(
    `SELECT p.member, p.instalments, p.currency, to_char(p.since, 'YYYY-MM-DD') AS since, p.prior FROM account_membership_payslip_transaction.plan p ORDER BY p.member`,
  )
  const { rows: withheld } = await db.query<Record<string, unknown>>(
    `SELECT w.month, w.member, w.currency, w.entry FROM account_membership_payslip_transaction.withheld w ORDER BY w.month, w.member`,
  )
  const { rows: paid } = await db.query<Record<string, unknown>>(
    `SELECT p.entry, p.member, p.currency, p.via FROM account_membership_transaction.paid p WHERE p.via = 'pay' ORDER BY p.entry, p.member`,
  )
  const differ = [
    ...compare('plan', (r) => String(r.member), plans, bare(state.plans, 'each')),
    ...compare('withheld', (r) => `${r.month} ${r.member}`, withheld, bare(state.withheld, 'amount')),
    ...compare('payment in through pay', (r) => `${r.entry} ${r.member}`, paid, bare(state.paid, 'committed')),
  ]
  const made = new Set<string>()
  const of = (field: string, member: string, c: Committed | null) => {
    if (c?.commitment) {
      made.add(`${field} ${member} ${c.n} ${c.commitment}`)
    }
  }
  for (const p of state.spreads.values()) of(fields.each, p.member, p.each)
  for (const w of state.withheld.values()) of(fields.withheld, w.member, w.amount)
  for (const p of state.paid.values()) if (p.committed?.n !== 1) of(fields.paid, p.member, p.committed)
  const withholding = [...new Set([...state.withheld.values()].flatMap((w) => (w.amount && w.amount.n !== 1 ? [w.amount.n] : [])))]
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT c.field || ' ' || c.subject || ' ' || c.n || ' ' || encode(c.commitment, 'hex') AS c FROM cella.commitment c
     WHERE c.field = ANY($1) OR (c.field = $2 AND c.n = ANY($3::bigint[]))`,
    [[fields.each, fields.withheld], fields.paid, withholding],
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
