import type { Db } from '@cella/org-db'
import type { People } from '../../ports/index.ts'

// The fields a profile sets, in a fixed order; nothing else reaches SQL.
const columns = ['name', 'email', 'phone'] as const

// The People port over `person.*`, each statement on the transaction it
// is opened on, which `write` hands a handler's state.
export const postgres = (tx: Db): People => ({
  async profile(person, given) {
    const fields = columns.filter((c) => given[c] !== undefined)
    if (fields.length) {
      const sets = fields.map((c, i) => `${c} = $${i + 2}`).join(', ')
      await tx.query(`UPDATE person.person SET ${sets} WHERE address = $1`, [person, ...fields.map((c) => given[c])])
    }
  },

  async enter(input) {
    const { rowCount } = await tx.query(
      'INSERT INTO person.person (address, name, email, phone) VALUES ($1, $2, $3, $4) ON CONFLICT (address) DO NOTHING',
      [input.address, input.name, input.email ?? null, input.phone ?? null],
    )
    return rowCount === 1
  },

  async enrolled(key) {
    return Boolean((await tx.query(`SELECT FROM person.device WHERE key = decode($1, 'hex')`, [key])).rowCount)
  },

  async enrol(input, by) {
    if (by === null) {
      const { rows } = await tx.query<{ enrolled: string }>(
        `INSERT INTO person.device (key, address, label, enrolled) VALUES (decode($1, 'hex'), $2, $3, cella.verdict_date())
         RETURNING to_char(enrolled, 'YYYY-MM-DD') AS enrolled`,
        [input.key, input.address, input.label],
      )
      return rows[0].enrolled
    }
    const { rows } = await tx.query<{ enrolled: string }>(
      `INSERT INTO person.device (key, address, label, enrolled, enrolled_by)
       VALUES (decode($1, 'hex'), $2, $3, cella.verdict_date(), decode($4, 'hex'))
       ON CONFLICT (key) DO NOTHING
       RETURNING to_char(enrolled, 'YYYY-MM-DD') AS enrolled`,
      [input.key, input.address, input.label, by],
    )
    return rows[0]?.enrolled ?? ''
  },

  async revoke(key) {
    const { rows } = await tx.query<{ revoked: string }>(
      `UPDATE person.device SET revoked = cella.verdict_date()
       WHERE key = decode($1, 'hex') AND revoked IS NULL
       RETURNING to_char(revoked, 'YYYY-MM-DD') AS revoked`,
      [key],
    )
    return rows[0]?.revoked ?? ''
  },
})
