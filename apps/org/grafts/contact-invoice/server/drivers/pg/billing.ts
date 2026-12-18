import { whole, numbered, type Db } from '@cella/org-db'
import type { Bill, Billed } from '../../../shared/models/billing.ts'

// Whom each invoice of the ids it reads bills, in their order, none
// where it is linked to no contact, each with the clients it may be
// linked to, read once for the call. Its billings read through core's
// `circle.linked`, each of an invoice its reader reads, so a contact
// they cannot read is Restricted: linked, its id and name null.
export async function billed(db: Db, invoices: readonly string[]): Promise<Billed[]> {
  const linked = await db.query<{ invoice: string; id: string | null; name: string | null }>(
    `SELECT b.invoice, c.id, c.name FROM circle.linked(NULL::contact_invoice.billing) b
     JOIN invoice.billing i ON i.id = b.invoice LEFT JOIN contact.named c ON c.id = b.contact
     WHERE b.invoice = ANY($1::text[])`,
    [invoices],
  )
  const all = await db.query<{ id: string; name: string }>(`SELECT id, name FROM contact.named WHERE client IS NOT NULL AND NOT archived ORDER BY name`)
  const by = new Map(linked.rows.map(({ invoice, ...c }) => [invoice, c]))
  return invoices.map((i) => ({ contact: by.get(i) ?? null, contacts: all.rows }))
}

// The contact each invoice bills, by invoice: its name, and its id, by
// which a contact's Invoices tab lists its invoices; one its reader
// cannot read named Restricted, with no id.
export const contactOf = `SELECT b.invoice AS id, coalesce(c.name, 'Restricted') AS contact, c.id AS contact_id
  FROM circle.linked(NULL::contact_invoice.billing) b LEFT JOIN contact.named c ON c.id = b.contact`

// What each contact owes and is owed back, by contact, per currency: each
// currency it is billed in with its amounts, as text, none where nothing
// is owed either way.
export const standing = `SELECT contact AS id,
  coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'amount', owed::text) ORDER BY currency) FILTER (WHERE owed <> 0), '[]') AS owed,
  coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'amount', credit::text) ORDER BY currency) FILTER (WHERE credit <> 0), '[]') AS credit
  FROM contact_invoice.standing GROUP BY contact`

// The invoices each contact of the ids it reads is billed by, in their
// order, latest first. Its billings read through core's `circle.linked`,
// each of a contact its reader reads, so an invoice they cannot read is
// a Restricted row after those they read, every field null.
export async function bills(db: Db, contacts: readonly string[]): Promise<Bill[][]> {
  const { rows } = await db.query<Bill & { contact: string }>(
    `SELECT b.contact, i.id, i.label, to_char(i.issued, 'YYYY-MM-DD') AS issued, i.currency, s.total::bigint AS total, s.owed::bigint AS owed, s.state
     FROM circle.linked(NULL::contact_invoice.billing) b JOIN contact.named c ON c.id = b.contact
     LEFT JOIN (invoice.billing i JOIN invoice.standing s ON s.id = i.id) ON i.id = b.invoice
     WHERE b.contact = ANY($1::text[]) ORDER BY i.id IS NULL, i.issued DESC, ${numbered('i.id', 'DESC')}`,
    [contacts],
  )
  return contacts.map((c) => rows.filter((r) => r.contact === c).map(({ contact: _, ...r }) => ({ ...r, total: whole(r.total, true), owed: whole(r.owed, true) })))
}
