import { whole, type Db } from '@cella/org-db'
import type { Capital, Committed } from '../../../shared/models/evolve.ts'

const fields = {
  cancelled: 'account_membership_transaction.subscription.cancelled',
  paid: 'account_membership_transaction.paid.amount',
  drew: 'account_membership_transaction.draw.amount',
}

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
// capital `db`, a folded scope, holds differs from `state`, evolved from
// its log: a subscription, a payment in from the bank, a draw, a
// repayment or a withdrawal on one side alone or one whose row is unlike
// its other, every column but its circle and a personal amount; and a
// commitment of such an amount the fold applied that evolve does not
// hold, or one evolve holds that the fold did not apply, an erasure
// taking it from both. A payment withheld from pay, and its commitment,
// are account-membership-payslip-transaction's to evolve, and left out:
// of the payments' commitments, only those of an entry evolve recorded
// one by, or of the founding, are compared.
export async function against(db: Db, state: Capital): Promise<string[]> {
  const { rows: subscriptions } = await db.query<Record<string, unknown>>(
    `SELECT s.member, s.account, s.shares, s.entry, s.currency, cella.minor(s.amount) AS amount FROM account_membership_transaction.subscription s ORDER BY s.member`,
  )
  const { rows: paid } = await db.query<Record<string, unknown>>(
    `SELECT p.entry, p.member, p.currency, p.via FROM account_membership_transaction.paid p WHERE p.via = 'bank' ORDER BY p.entry, p.member`,
  )
  const { rows: draws } = await db.query<Record<string, unknown>>(
    `SELECT d.entry, d.member, d.currency FROM account_membership_transaction.draw d ORDER BY d.entry`,
  )
  const { rows: repayments } = await db.query<Record<string, unknown>>(
    `SELECT r.member, r.n, to_char(r.due, 'YYYY-MM-DD') AS due, r.currency, cella.minor(r.amount) AS amount, r.entry, to_char(r.paid, 'YYYY-MM-DD') AS paid
     FROM account_membership_transaction.repayment r ORDER BY r.member, r.n`,
  )
  const { rows: withdrawals } = await db.query<Record<string, unknown>>(
    `SELECT w.member, w.entry FROM account_membership_transaction.withdrawal w ORDER BY w.member`,
  )
  const differ = [
    ...compare('subscription', (r) => String(r.member), subscriptions.map((r) => ({ ...r, amount: whole(r.amount, true) })), bare(state.subscriptions, 'cancelled')),
    ...compare('payment in', (r) => `${r.entry} ${r.member}`, paid, bare(new Map([...state.paid].filter(([, p]) => p.via === 'bank')), 'committed')),
    ...compare('draw', (r) => String(r.entry), draws, bare(state.draws, 'committed')),
    ...compare('repayment', (r) => `${r.member} ${r.n}`, repayments.map((r) => ({ ...r, amount: whole(r.amount) })), state.repayments),
    ...compare('withdrawal', (r) => String(r.member), withdrawals, state.withdrawals),
  ]
  const made = new Set<string>()
  const of = (field: string, member: string, c: Committed | null) => {
    if (c?.commitment) {
      made.add(`${field} ${member} ${c.n} ${c.commitment}`)
    }
  }
  for (const s of state.subscriptions.values()) of(fields.cancelled, s.member, s.cancelled)
  for (const p of state.paid.values()) of(fields.paid, p.member, p.committed)
  for (const d of state.draws.values()) of(fields.drew, d.member, d.committed)
  const recorded = [1, ...[...state.paid.values()].flatMap((p) => (p.committed ? [p.committed.n] : []))]
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT c.field || ' ' || c.subject || ' ' || c.n || ' ' || encode(c.commitment, 'hex') AS c FROM cella.commitment c
     WHERE c.field = ANY($1) OR (c.field = $2 AND c.n = ANY($3::bigint[]))`,
    [[fields.cancelled, fields.drew], fields.paid, recorded],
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
