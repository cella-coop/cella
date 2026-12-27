import { whole, type Db } from '@cella/org-db'
import type { Committed, Entry, Evolved } from '../../../shared/models/evolve.ts'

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

const fields = ['invoice.invoice.bill_to', 'invoice.invoice.bill_address', 'invoice.invoice.reason'] as const

// A value as JSON with its objects' keys in order, so a seller compares
// whatever order its log or its jsonb kept them in.
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_, w) =>
    w && typeof w === 'object' && !Array.isArray(w) ? Object.fromEntries(Object.entries(w).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : w,
  )

// A personal column as the fold writes it: `redacted` where a commitment
// stands and null where none does.
const redacted = (c: Committed | null) => (c ? 'redacted' : null)

// A row as the fold writes it: every column but the body and circle, its
// personal ones as `redacted`, its seller as canonical JSON.
const written = (i: Evolved) => ({
  ...i,
  bill_to: redacted(i.bill_to),
  bill_address: redacted(i.bill_address),
  reason: redacted(i.reason),
  seller: canonical(i.seller),
})

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// invoices `db`, a folded scope, holds differ from `state`, evolved from
// its log: an invoice on one side alone or one whose row, each amount in
// its currency's minor units, is unlike its other, and a commitment the
// fold applied that evolve does not hold, or one evolve holds that the
// fold did not apply, an erasure taking it from both.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT i.id, i.series, i.number, to_char(i.issued, 'YYYY-MM-DD') AS issued, to_char(i.due, 'YYYY-MM-DD') AS due,
       i.bill_to, i.bill_address, i.seller, i.label, i.currency, cella.minor(i.net) AS net, cella.minor(i.vat) AS vat,
       cella.minor(i.total) AS total, to_char(i.sent, 'YYYY-MM-DD') AS sent, to_char(i.voided, 'YYYY-MM-DD') AS voided, i.reason
     FROM invoice.invoice i ORDER BY i.id`,
  )
  const held = new Map(
    rows.map((r) => [r.id, { ...r, seller: canonical(r.seller), net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total) }]),
  )
  const differ: string[] = []
  for (const i of state.values()) {
    const keys = Object.keys(written(i)).sort()
    const want = JSON.stringify(written(i), keys)
    const row = held.get(i.id)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${i.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.has(id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  const made = new Set(
    [...state.values()].flatMap((i) =>
      ([[fields[0], i.bill_to], [fields[1], i.bill_address], [fields[2], i.reason]] as const).flatMap(([field, c]) =>
        c?.commitment ? [`${field} ${i.id} ${c.n} ${c.commitment}`] : [],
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
