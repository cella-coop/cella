import type { Db } from '@cella/org-db'
import type { Committed, Evolved, Personal } from '../../../shared/models/evolve.ts'
import type { By, Contacts, Open } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// A contact's version: its every column but its body, which a body's save
// changes apart, hashed, so any write to its fields changes it.
const version = `md5(row(c.circle, c.kind, c.person, c.name, c.form, c.email, c.phone, c.address, c.parent, c.tags, c.client, c.archived)::text)`

// Its columns but its personal ones, which a write sets only where its
// evolve changed them, in a fixed order; nothing else reaches SQL.
const plain = ['kind', 'person', 'form', 'parent', 'tags', 'client', 'archived'] as const
const personals = ['name', 'email', 'phone', 'address'] as const satisfies readonly Personal[]

type Row = Omit<Evolved, Personal | 'commitments'> & Record<Personal, boolean> & { circle: string; version: string }

// A personal value the column keeps, as evolve holds one the log has not
// committed to yet.
const kept = (there: boolean): Committed | null => (there ? { commitment: null, n: 0 } : null)

// A personal value as its column takes it: an address as JSON.
const column = (field: Personal, v: unknown) => (field === 'address' && v !== null && v !== undefined ? JSON.stringify(v) : (v ?? null))

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// The Contacts port over `contact.contact`, on the reader's connection for
// a load and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Contacts => ({
  // Under the row-level policies of whoever the connection reads as, so a
  // contact its reader cannot read is none.
  async load(id) {
    const { rows } = await tx.query<Row>(
      `SELECT c.circle, c.id, c.kind, c.person, c.form, c.parent, c.tags, c.client, c.archived,
         c.name IS NOT NULL AS name, c.email IS NOT NULL AS email, c.phone IS NOT NULL AS phone, c.address IS NOT NULL AS address,
         ${version} AS version
       FROM contact.contact c WHERE c.id = $1`,
      [id],
    )
    if (!rows[0]) {
      return null
    }
    const { circle, version: v, name, email, phone, address, ...rest } = rows[0]
    const contact: Evolved = { ...rest, name: kept(name), email: kept(email), phone: kept(phone), address: kept(address), commitments: [] }
    return { contact, version: v, circle }
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  // Each column is one the port names, never a value, so only its value
  // is a parameter: the id is $1, the version $2 and each value the
  // next, in order.
  async append(next, from, values) {
    const given = personals.filter((f) => f in values)
    if (from === null) {
      const { rowCount } = await tx.query(
        `INSERT INTO contact.contact (id, kind, person, form, parent, tags, client, archived, name, email, phone, address)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [next.id, ...plain.map((f) => next[f]), ...personals.map((f) => column(f, values[f]))],
      )
      return rowCount === 1
    }
    const sets: [string, unknown][] = [
      ...plain.filter((f) => !same(next[f], from.contact[f])).map((f): [string, unknown] => [f, next[f]]),
      ...given.map((f): [string, unknown] => [f, column(f, values[f])]),
    ]
    if (!sets.length) {
      const { rowCount } = await tx.query(`SELECT FROM contact.contact c WHERE c.id = $1 AND ${version} = $2`, [next.id, from.version])
      return rowCount === 1
    }
    const { rowCount } = await tx.query(
      `UPDATE contact.contact c SET ${sets.map(([f], i) => `${f} = $${i + 3}`).join(', ')} WHERE c.id = $1 AND ${version} = $2`,
      [next.id, from.version, ...sets.map(([, v]) => v)],
    )
    return rowCount === 1
  },

  async circle(id) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM contact.contact WHERE id = $1', [id])
    return rows[0]?.circle ?? null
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
