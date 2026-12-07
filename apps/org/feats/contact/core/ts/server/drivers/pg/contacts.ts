import type { Db } from '@cella/org-db'
import type { Contacts, Open } from '../../ports/index.ts'

// The Contacts port over `contact.contact`, on a write's transaction.
export const postgres: Open = (tx: Db): Contacts => ({
  async add(id, kind, person, name) {
    await tx.query('INSERT INTO contact.contact (id, kind, person, name) VALUES ($1, $2, $3, $4)', [id, kind, person, name])
  },

  // Each field's column is one the port names, never a value, so only
  // its value is a parameter: the id is $1 and each field's value the
  // next, in the order given.
  async set(id, fields) {
    const sets = fields.map(([c], i) => `${c} = $${i + 2}`).join(', ')
    const { rowCount } = await tx.query(`UPDATE contact.contact SET ${sets} WHERE id = $1`, [id, ...fields.map(([, v]) => v)])
    return Boolean(rowCount)
  },

  async circle(id) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM contact.contact WHERE id = $1', [id])
    return rows[0]?.circle ?? null
  },

  async person(id) {
    const { rows } = await tx.query<{ person: string | null }>('SELECT person FROM contact.contact WHERE id = $1', [id])
    return rows[0]?.person ?? null
  },

  async lock(contact) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM contact.contact WHERE id = $1 FOR UPDATE`,
      [contact],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(contact, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE contact.contact SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('contact.contact', 'id', id::text, body) AS snapshot`,
      [contact, snapshot],
    )
    return rows[0] ?? null
  },
})
