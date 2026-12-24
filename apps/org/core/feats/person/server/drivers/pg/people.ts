import type { Db } from '@cella/org-db'
import type { Committed, DeviceRow, PersonRow } from '../../../shared/models/evolve.ts'
import type { People } from '../../ports/index.ts'

// The fields a profile sets, in a fixed order; nothing else reaches SQL.
const columns = ['name', 'email', 'phone'] as const

// A personal value a row holds, as evolve reads it: there or not. Its
// commitment is the log's, which no write needs.
const held = (v: string | null): Committed | null => (v === null ? null : { commitment: '', n: 0 })

// The People port over `person.*`, each statement on the connection it
// is opened on: the reader's for a load, and for the rest the
// transaction `write` hands a handler's state.
export const postgres = (tx: Db): People => ({
  // Under the row-level policies of whoever the connection reads as, so a
  // person its reader cannot read is none; every reader reads the devices
  // (the keyring's policy).
  async load(only) {
    const people = new Map<string, PersonRow>()
    if (only.person !== undefined) {
      const { rows: found } = await tx.query<{ address: string; name: string | null; email: string | null; phone: string | null; discloses: boolean }>(
        'SELECT address, name, email, phone, discloses FROM person.person WHERE address = $1',
        [only.person],
      )
      for (const p of found) {
        people.set(p.address, { address: p.address, name: held(p.name)!, email: held(p.email), phone: held(p.phone), discloses: p.discloses })
      }
    }
    const devices = new Map<string, DeviceRow>()
    if (only.devices?.length) {
      const { rows: found } = await tx.query<Omit<DeviceRow, 'label'> & { label: string | null }>(
        `SELECT encode(key, 'hex') AS key, alg, address, label, to_char(enrolled, 'YYYY-MM-DD') AS enrolled,
           encode(enrolled_by, 'hex') AS enrolled_by, to_char(revoked, 'YYYY-MM-DD') AS revoked
         FROM person.device WHERE encode(key, 'hex') = ANY($1::text[])`,
        [only.devices.map((k) => k.toLowerCase())],
      )
      for (const d of found) {
        devices.set(d.key, { ...d, label: held(d.label)! })
      }
    }
    return { people, devices, commitments: new Map() }
  },

  async today() {
    const { rows } = await tx.query<{ today: string }>(`SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`)
    return rows[0].today
  },

  async logged() {
    const { rows } = await tx.query<{ n: number }>(`SELECT coalesce((SELECT h.n FROM cella.head h), 0)::float8 AS n`)
    return rows[0].n
  },

  async profile(next, given) {
    const fields = columns.filter((c) => given[c] !== undefined)
    if (!fields.length) {
      return (await tx.query('SELECT FROM person.person WHERE address = $1', [next.address])).rowCount === 1
    }
    const sets = fields.map((c, i) => `${c} = $${i + 2}`).join(', ')
    const { rowCount } = await tx.query(`UPDATE person.person SET ${sets} WHERE address = $1`, [next.address, ...fields.map((c) => given[c])])
    return rowCount === 1
  },

  async disclose(next) {
    const { rowCount } = await tx.query('UPDATE person.person SET discloses = $2 WHERE address = $1', [next.address, next.discloses])
    return rowCount === 1
  },

  async enter(next, given) {
    // The owning circle the write names, or the column's default, which
    // core's graft joining the circles sets.
    const { rowCount } = await tx.query(
      given.circle
        ? 'INSERT INTO person.person (circle, address, kind, name, email, phone) VALUES ($6, $1, $5, $2, $3, $4) ON CONFLICT (address) DO NOTHING'
        : 'INSERT INTO person.person (address, kind, name, email, phone) VALUES ($1, $5, $2, $3, $4) ON CONFLICT (address) DO NOTHING',
      [next.address, given.name, given.email ?? null, given.phone ?? null, given.kind ?? 'person', ...(given.circle ? [given.circle] : [])],
    )
    return rowCount === 1
  },

  // The keyring changes only by person's own functions, which run as
  // their owner: the app role holds no insert or update on it.
  async enrol(next, label) {
    const { rows } = await tx.query<{ done: boolean }>(
      `SELECT person.enrol_device(decode($1, 'hex'), $2, $3, $4, $5::date, decode($6, 'hex')) AS done`,
      [next.key, next.alg, next.address, label, next.enrolled, next.enrolled_by],
    )
    return rows[0].done
  },

  async revoke(next) {
    const { rows } = await tx.query<{ done: boolean }>(
      `SELECT person.revoke_device(decode($1, 'hex'), $2::date) AS done`,
      [next.key, next.revoked],
    )
    return rows[0].done
  },
})
