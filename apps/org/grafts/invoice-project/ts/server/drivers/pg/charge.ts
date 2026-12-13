import { numbered, plus, whole, type Db } from '@cella/org-db'
import type { Charged, Invoiced } from '../../../shared/models/charge.ts'

// The project each invoice bills, by invoice.
export const projectOf = 'SELECT c.invoice AS id, p.title AS project FROM invoice_project.charge c JOIN project.project p ON p.id = c.project'

export async function charged(db: Db, invoice: string): Promise<Charged> {
  const linked = await db.query<{ id: string; title: string }>(
    'SELECT p.id, p.title FROM invoice_project.charge c JOIN project.project p ON p.id = c.project WHERE c.invoice = $1',
    [invoice],
  )
  const all = await db.query<{ id: string; title: string }>('SELECT id, title FROM project.project WHERE archived IS NULL ORDER BY title')
  return { project: linked.rows[0] ?? null, projects: all.rows }
}

// What each project invoiced, net of VAT and voids, by project, per
// currency, each amount its minor units as text; none where it has no
// invoice.
export const invoicedBy = `SELECT p.id, coalesce((SELECT jsonb_agg(jsonb_build_object('currency', i.currency, 'amount', i.net::text) ORDER BY i.currency)
    FROM invoice_project.invoiced i WHERE i.project = p.id AND i.net <> 0), '[]') AS invoiced
  FROM project.project p`

// A project's invoices, the latest first.
export async function invoiced(db: Db, project: string): Promise<Invoiced> {
  const { rows } = await db.query<{ id: string; label: string; issued: string; currency: string; net: string; voided: string | null }>(
    `SELECT i.id, i.label, to_char(i.issued, 'YYYY-MM-DD') AS issued, i.currency, cella.minor(i.net) AS net, to_char(i.voided, 'YYYY-MM-DD') AS voided
     FROM invoice_project.charge c JOIN invoice.invoice i ON i.id = c.invoice
     WHERE c.project = $1 ORDER BY i.issued DESC, ${numbered('i.id', 'DESC')}`,
    [project],
  )
  const invoices = rows.map((r) => ({ ...r, net: whole(r.net) }))
  // What they invoiced, net of voids, per currency: never one sum of unlike ones.
  const live = invoices.filter((i) => !i.voided)
  const nets = [...new Set(live.map((i) => i.currency))].map((currency) => ({ currency, amount: plus(...live.filter((i) => i.currency === currency).map((i) => i.net)) }))
  return { invoices, nets }
}
