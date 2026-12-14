import type { Db, Read } from '@cella/org-db'
import type { Contact } from '../../../shared/models/contact.ts'

// A person contact's name, email and phone are core person's, which
// `contact.named` reads beside a company's own.
const columns = 'id, kind, person, name, form, email, phone, parent, tags, client, archived'

// The contacts not archived as the collection lists them, by name, each
// form as its column shows it: the contact's kind where it has none. Its
// client stage is null for a contact that is no client, which the Clients
// view leaves out.
export const listing: Read = {
  sql: `SELECT id, kind, person, name, coalesce(form, kind) AS form, email, phone, parent, tags, client, circle
        FROM contact.named WHERE NOT archived`,
  order: 'name',
}

// Every contact not archived, by name.
export async function contacts(db: Db): Promise<Contact[]> {
  const { rows } = await db.query<Contact>(`SELECT ${columns} FROM contact.named WHERE NOT archived ORDER BY name`)
  return rows
}

// The contacts of the ids asked, in their order, one the reader cannot
// read or that is not there left out.
export async function contact(db: Db, ids: readonly string[]): Promise<Contact[]> {
  const { rows } = await db.query<Contact>(`SELECT ${columns} FROM contact.named WHERE id = ANY($1::text[])`, [ids])
  const by = new Map(rows.map((r) => [r.id, r]))
  return ids.flatMap((id) => by.get(id) ?? [])
}
