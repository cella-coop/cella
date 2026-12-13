import { whole, numbered, type Db } from '@cella/org-db'
import type { Bill, Billed } from '../../../shared/models/billing.ts'

export async function billed(db: Db, invoice: string): Promise<Billed> {
  const linked = await db.query<{ id: string; name: string }>(
    'SELECT c.id, c.name FROM contact_invoice.billing b JOIN contact.named c ON c.id = b.contact WHERE b.invoice = $1',
    [invoice],
  )
  const all = await db.query<{ id: string; name: string }>(`SELECT id, name FROM contact.named WHERE client IS NOT NULL AND NOT archived ORDER BY name`)
  return { contact: linked.rows[0] ?? null, contacts: all.rows }
}

// The contact each invoice bills, by invoice: its name, and its id, by
// which a contact's Invoices tab lists its invoices.
export const contactOf = 'SELECT b.invoice AS id, c.name AS contact, b.contact AS contact_id FROM contact_invoice.billing b JOIN contact.named c ON c.id = b.contact'

// What each contact owes and is owed back, by contact, per currency: each
// currency it is billed in with its amounts, as text, none where nothing
// is owed either way.
export const standing = `SELECT contact AS id,
  coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'amount', owed::text) ORDER BY currency) FILTER (WHERE owed <> 0), '[]') AS owed,
  coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'amount', credit::text) ORDER BY currency) FILTER (WHERE credit <> 0), '[]') AS credit
  FROM contact_invoice.standing GROUP BY contact`

// The invoices a contact is billed by, latest first.
export async function bills(db: Db, contact: string): Promise<Bill[]> {
  const { rows } = await db.query<Bill>(
    `SELECT i.id, i.label, to_char(i.issued, 'YYYY-MM-DD') AS issued, i.currency, s.total::bigint AS total, s.owed::bigint AS owed, s.state
     FROM contact_invoice.billing b JOIN invoice.invoice i ON i.id = b.invoice JOIN invoice.standing s ON s.id = i.id
     WHERE b.contact = $1 ORDER BY i.issued DESC, ${numbered('i.id', 'DESC')}`,
    [contact],
  )
  return rows.map((r) => ({ ...r, total: whole(r.total), owed: whole(r.owed) }))
}
