import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// postings `db`, a folded scope, links differ from `state`, evolved from
// its log: an entry linked on one side alone, or to another invoice,
// event or payment on its other. Every column but a link's circle.
// Where `only` names entries, those alone.
export async function against(db: Db, state: Map<string, Link>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Omit<Link, 'payment'> & { payment: string | null }>(
    `SELECT entry, invoice, event, payment::text AS payment FROM invoice_transaction.posting WHERE $1::text[] IS NULL OR entry = ANY($1) ORDER BY entry`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [r.entry, { ...r, payment: r.payment === null ? null : Number(r.payment) }]))
  const differ: string[] = []
  const said = (l: Link) => `${l.invoice}'s ${l.event}${l.payment === null ? '' : ` ${l.payment}`}`
  for (const l of [...state.values()].filter((l) => !only || only.includes(l.entry))) {
    const row = held.get(l.entry)
    if (!row) {
      differ.push(`invoice posting ${l.entry}: evolved ${said(l)}, and not folded`)
    } else if (row.invoice !== l.invoice || row.event !== l.event || row.payment !== l.payment) {
      differ.push(`invoice posting ${l.entry}: evolved ${said(l)}, folded ${said(row)}`)
    }
  }
  for (const entry of held.keys()) {
    if (!state.has(entry)) {
      differ.push(`invoice posting ${entry}: folded, and evolved from no entry`)
    }
  }
  return differ
}
