import { whole, type Db } from '@cella/org-db'
import type { Committed, Evolved, Made } from '../../../shared/models/evolve.ts'

const fields = ['returns.part.quantity', 'returns.part.amount'] as const

// A part as the fold writes it: every column but the circle, its
// quantity and amount null under their commitments, compared apart.
const written = ({ quantity: _q, amount: _a, ...p }: Made) => ({ ...p, quantity: null, amount: null })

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

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// terms, distributions, shares and parts `db`, a folded scope, holds
// differ from `state`, evolved from its log: a record on one side alone
// or one whose row is unlike its other, every column but each record's
// body and circle, the values terms copy from their rule and a
// distribution's basis, which they make, each amount in minor units and
// a share's percent in hundredths; and a part's quantity's or amount's
// commitment the fold applied that evolve does not hold, or one evolve
// holds that the fold did not apply, an erasure taking it from both.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const { rows: terms } = await db.query<Record<string, unknown>>(
    `SELECT t.id, t.policy, to_char(t.adopted, 'YYYY-MM-DD') AS adopted FROM returns.terms t ORDER BY t.id`,
  )
  const { rows: distributions } = await db.query<Record<string, unknown>>(
    `SELECT d.id, d.year, d.currency, cella.minor(d.surplus) AS surplus,
       to_char(d.approved, 'YYYY-MM-DD') AS approved, to_char(d.distributed, 'YYYY-MM-DD') AS distributed
     FROM returns.distribution d ORDER BY d.id`,
  )
  const { rows: shares } = await db.query<Record<string, unknown>>(
    `SELECT s.distribution, s.kind, (s.percent * 100)::integer AS hundredths, cella.minor(s.amount) AS amount
     FROM returns.share s ORDER BY s.distribution, s.kind`,
  )
  const { rows: parts } = await db.query<Record<string, unknown>>(
    `SELECT p.distribution, p.worker, p.basis, p.paid_in, p.quantity::text AS quantity, cella.minor(p.amount) AS amount
     FROM returns.part p ORDER BY p.distribution, p.worker, p.basis`,
  )
  const differ = [
    ...compare('terms', (r) => String(r.id), terms, state.terms),
    ...compare('distribution', (r) => String(r.id), distributions.map((d) => ({ ...d, surplus: whole(d.surplus) })), state.distributions),
    ...compare('share', (r) => `${r.distribution}:${r.kind}`, shares.map((s) => ({ ...s, amount: whole(s.amount) })), state.shares),
    ...compare('part', (r) => `${r.distribution}:${r.worker}:${r.basis}`, parts, new Map([...state.parts].map(([k, p]) => [k, written(p)]))),
  ]
  const made = new Set(
    [...state.parts.values()].flatMap((p) =>
      ([[fields[0], p.quantity], [fields[1], p.amount]] as [string, Committed | null][]).flatMap(([field, c]) =>
        c?.commitment ? [`${field} ${p.worker} ${c.n} ${c.commitment}`] : [],
      ),
    ),
  )
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT field || ' ' || subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = ANY ($1)`,
    [[...fields]],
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
