import { numbered, plus, whole, type Db } from '@cella/org-db'
import type { Billed, Charged, Invoiced } from '../../../shared/models/charge.ts'

// The project each invoice bills, by invoice; one its reader cannot read
// named Restricted.
export const projectOf = `SELECT c.invoice AS id, coalesce(p.title, 'Restricted') AS project
  FROM circle.linked(NULL::invoice_project.charge) c LEFT JOIN project.portfolio p ON p.id = c.project`

// Which project each invoice of the ids it reads bills, in their order,
// none where it names none, each with the live projects it may name, read
// once for the call. Its charges read through core's `circle.linked`,
// each of an invoice its reader reads, so a project they cannot read is
// Restricted: charged, its id and title null.
export async function charged(db: Db, invoices: readonly string[]): Promise<Charged[]> {
  const linked = await db.query<{ invoice: string; id: string | null; title: string | null }>(
    `SELECT c.invoice, p.id, p.title FROM circle.linked(NULL::invoice_project.charge) c
     JOIN invoice.billing i ON i.id = c.invoice LEFT JOIN project.portfolio p ON p.id = c.project
     WHERE c.invoice = ANY($1::text[])`,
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
// latest first. Its charges read through core's `circle.linked`, each of
// a project its reader reads, so an invoice they cannot read is a
// Restricted row after those they read, every field null, and none of
// what its nets sum.
export async function invoiced(db: Db, projects: readonly string[]): Promise<Invoiced[]> {
  const { rows } = await db.query<{ project: string; id: string | null; label: string | null; issued: string | null; currency: string | null; net: string | null; voided: string | null }>(
    `SELECT c.project, i.id, i.label, to_char(i.issued, 'YYYY-MM-DD') AS issued, i.currency, cella.minor(i.net) AS net, to_char(i.voided, 'YYYY-MM-DD') AS voided
     FROM circle.linked(NULL::invoice_project.charge) c JOIN project.portfolio p ON p.id = c.project
     LEFT JOIN invoice.billing i ON i.id = c.invoice
     WHERE c.project = ANY($1::text[]) ORDER BY i.id IS NULL, i.issued DESC, ${numbered('i.id', 'DESC')}`,
    [projects],
  )
  return projects.map((p) => {
    const invoices: Billed[] = rows.filter((r) => r.project === p).map(({ project: _, ...r }) => ({ ...r, net: whole(r.net, true) }))
    // What they invoiced, net of voids, per currency, of the invoices its
    // reader reads: never one sum of unlike ones.
    const live = invoices.filter((i): i is Billed & { currency: string; net: number } => i.currency !== null && i.net !== null && !i.voided)
    const nets = [...new Set(live.map((i) => i.currency))].map((currency) => ({ currency, amount: plus(...live.filter((i) => i.currency === currency).map((i) => i.net)) }))
    return { invoices, nets }
  })
}
