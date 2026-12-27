import type { Db } from '@cella/org-db'
import type { Charted, Evolved } from '../../../shared/models/evolve.ts'

const field = 'account.account.label'

// An account as the fold writes it: every column but the body and
// circle, a capital account's label `redacted`, its commitment compared
// apart.
const written = ({ committed, label, ...a }: Charted) => ({ ...a, label: committed ? 'redacted' : label })

// Each way `rows`, a folded table keyed by `key`, differs from
// `evolved`, by `what` and the key: a record on one side alone or one
// whose row is unlike its other.
function compare<T extends object>(what: string, key: string, rows: Record<string, unknown>[], evolved: Map<string, T>): string[] {
  const held = new Map(rows.map((r) => [String(r[key]), r]))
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

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// chart, the periods and the terms `db`, a folded scope, holds differ
// from `state`, evolved from its log: a record on one side alone or one
// whose row is unlike its other, every column but each record's body
// and circle and the values terms copy from their rule; and a capital
// account's label's commitment the fold applied that evolve does not
// hold, or one evolve holds that the fold did not apply, an erasure
// taking it from both.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const { rows: accounts } = await db.query<Record<string, unknown>>(
    `SELECT a.code, a.label, a.kind, a.parent, a.holder, a.frozen, a.cash FROM account.account a ORDER BY a.code`,
  )
  const { rows: periods } = await db.query<Record<string, unknown>>(
    `SELECT p.month, to_char(p.closed, 'YYYY-MM-DD') AS closed FROM account.period p ORDER BY p.month`,
  )
  const { rows: terms } = await db.query<Record<string, unknown>>(
    `SELECT t.id, t.policy, to_char(t.adopted, 'YYYY-MM-DD') AS adopted FROM account.terms t ORDER BY t.id`,
  )
  const differ = [
    ...compare('account', 'code', accounts, new Map([...state.accounts].map(([k, a]) => [k, written(a)]))),
    ...compare('period', 'month', periods, state.periods),
    ...compare('terms', 'id', terms, state.terms),
  ]
  const made = new Set(
    [...state.accounts.values()].flatMap((a) => (a.committed?.commitment ? [`${field} ${a.holder} ${a.committed.n} ${a.committed.commitment}`] : [])),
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
