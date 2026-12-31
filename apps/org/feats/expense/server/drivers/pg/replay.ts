import { whole, type Db } from '@cella/org-db'
import type { Entry, Evolved } from '../../../shared/models/expense.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): a log's entries
// as a fold reads them, and how `expense.expense` and the commitments a
// fold applied differ from the expenses evolve made of them.

// The log's settled entries, in order, each applied item of a call
// (`cella.items`) in the call's order, as `cella.fold_log` hands it to a
// fold; a forgone entry and a refused item, which no fold reads, left out.
export async function logged(db: Db): Promise<Entry[]> {
  const { rows } = await db.query<Entry>(
    `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
     FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
     WHERE l.settled ORDER BY l.n, i.at`,
  )
  return rows
}

const fields = ['expense.expense.label', 'expense.expense.receipt']

// A row as the fold writes it: every column but the body, a personal one
// `redacted` where a commitment stands and null where none does, each
// amount in its currency's minor units.
const written = ({ replaced: _, ...e }: Evolved) => ({
  ...e,
  label: 'redacted',
  receipt: e.receipt ? 'redacted' : null,
})

// Each way the expenses `db`, a folded scope, holds differ from `state`,
// evolved from its log: a row on one side alone or unlike its other, and
// a commitment the fold applied that evolve does not hold, or one evolve
// holds that the fold did not apply, one an edit replaced among them, an
// erasure taking it from both.
// Where `only` names expenses, those alone, and the commitments of the
// entries that made them.
export async function against(db: Db, state: Map<string, Evolved>, only?: string[]): Promise<string[]> {
  const ids = only ?? null
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT e.circle, e.id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.label, e.category, e.currency,
       cella.minor(e.net) AS net, cella.minor(e.vat) AS vat, e.levies, e.receipt, e.status,
       to_char(e.submitted, 'YYYY-MM-DD') AS submitted, to_char(e.decided, 'YYYY-MM-DD') AS decided, e.decider,
       to_char(e.reimbursed, 'YYYY-MM-DD') AS reimbursed
     FROM expense.expense e WHERE $1::text[] IS NULL OR e.id = ANY ($1) ORDER BY e.id`,
    [ids],
  )
  const differ: string[] = []
  const held = new Map(rows.map((r) => [r.id, { ...r, net: whole(r.net), vat: whole(r.vat, true) }]))
  const evolved = [...state.values()].filter((e) => !ids || ids.includes(e.id))
  for (const e of evolved) {
    const row = held.get(e.id)
    const keys = [...Object.keys(written(e)), 'levy', 'cents'].sort()
    const want = JSON.stringify(written(e), keys)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${e.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!evolved.some((e) => e.id === id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  const made = new Set(
    evolved.flatMap((e) => [[fields[0], e.label] as const, [fields[1], e.receipt] as const]
      .flatMap(([field, c]) => (c?.commitment ? [`${field} ${e.member} ${c.n} ${c.commitment}`] : []))
      .concat((e.replaced ?? []).map((r) => `expense.expense.${r.field} ${e.member} ${r.n} ${r.commitment}`))),
  )
  const ns = only ? [...new Set(evolved.flatMap((e) => [e.label.n, e.receipt?.n ?? e.label.n, ...(e.replaced ?? []).map((r) => r.n)]))] : null
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT field || ' ' || subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment
     WHERE field = ANY ($1) AND ($2::bigint[] IS NULL OR n = ANY ($2))`,
    [fields, ns],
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
