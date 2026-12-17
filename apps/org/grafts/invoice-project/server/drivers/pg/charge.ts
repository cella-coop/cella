import { numbered, plus, whole, type Db } from '@cella/org-db'
import type { Charged, Invoiced } from '../../../shared/models/charge.ts'

// The project each invoice bills, by invoice.
export const projectOf = 'SELECT c.invoice AS id, p.title AS project FROM invoice_project.charge c JOIN project.portfolio p ON p.id = c.project'

// Which project each invoice of the ids it reads bills, in their order,
// none where it names none, each with the live projects it may name, read
// once for the call.
export async function charged(db: Db, invoices: readonly string[]): Promise<Charged[]> {
  const linked = await db.query<{ invoice: string; id: string; title: string }>(
    'SELECT c.invoice, p.id, p.title FROM invoice_project.charge c JOIN project.portfolio p ON p.id = c.project WHERE c.invoice = ANY($1::text[])',
    [invoices],
  )
  const all = await db.query<{ id: string; title: string }>('SELECT id, title FROM project.portfolio WHERE archived IS NULL ORDER BY title')
  const by = new Map(linked.rows.map(({ invoice, ...p }) => [invoice, p]))
  return invoices.map((i) => ({ project: by.get(i) ?? null, projects: all.rows }))
}

// What each project invoiced, net of VAT and voids, by project, per
// currency, each amount its minor units as text; none where it has no
// invoice.
export const invoicedBy = `SELECT p.id, coalesce((SELECT jsonb_agg(jsonb_build_object('currency', i.currency, 'amount', i.net::text) ORDER BY i.currency)
    FROM invoice_project.invoiced i WHERE i.project = p.id AND i.net <> 0), '[]') AS invoiced
  FROM project.portfolio p`

// The invoices of each project of the ids it reads, in their order, the
// latest first.
export async function invoiced(db: Db, projects: readonly string[]): Promise<Invoiced[]> {
  const { rows } = await db.query<{ project: string; id: string; label: string; issued: string; currency: string; net: string; voided: string | null }>(
    `SELECT c.project, i.id, i.label, to_char(i.issued, 'YYYY-MM-DD') AS issued, i.currency, cella.minor(i.net) AS net, to_char(i.voided, 'YYYY-MM-DD') AS voided
     FROM invoice_project.charge c JOIN invoice.billing i ON i.id = c.invoice
     WHERE c.project = ANY($1::text[]) ORDER BY i.issued DESC, ${numbered('i.id', 'DESC')}`,
    [projects],
  )
  return projects.map((p) => {
    const invoices = rows.filter((r) => r.project === p).map(({ project: _, ...r }) => ({ ...r, net: whole(r.net) }))
    // What they invoiced, net of voids, per currency: never one sum of unlike ones.
    const live = invoices.filter((i) => !i.voided)
    const nets = [...new Set(live.map((i) => i.currency))].map((currency) => ({ currency, amount: plus(...live.filter((i) => i.currency === currency).map((i) => i.net)) }))
    return { invoices, nets }
  })
}
