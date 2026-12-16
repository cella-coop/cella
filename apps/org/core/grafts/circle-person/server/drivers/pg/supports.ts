import type { Db } from '@cella/org-db'
import type { SupportMandate } from '../../../shared/models/evolve.ts'
import type { OpenSupports, Supports } from '../../ports/index.ts'

const day = (c: string) => `to_char(${c}, 'YYYY-MM-DD')`

// The Supports port over `circle_person.support_mandate`, on a write's
// transaction.
export const postgres: OpenSupports = (tx: Db): Supports => ({
  // The person's lock first, held until the transaction ends, so a grant
  // or an end for them waits on one under way and reads what it committed.
  async load(person, circle, role) {
    await tx.query(`SELECT pg_advisory_xact_lock(hashtext('circle_person.support_mandate'), hashtext($1))`, [person])
    const { rows } = await tx.query<{ s: SupportMandate | null; today: string }>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT s.person, s.circle, s.role, s.organisation, ${day('s.granted')} AS granted,
            ${day('s.until')} AS until, ${day('s.revoked')} AS revoked
          FROM circle_person.support_mandate s WHERE s.person = $1 AND s.circle = $2 AND s.role = $3) r) AS s,
         ${day('cella.verdict_date()')} AS today`,
      [person, circle, role],
    )
    return { support: rows[0].s, today: rows[0].today }
  },

  async flaw(circle, person, role, until) {
    const { rows } = await tx.query<{ f: string | null }>('SELECT circle_person.support_flaw($1, $2, $3, $4, cella.verdict_date()) AS f', [circle, person, role, until])
    return rows[0].f
  },

  // Replaces the person's row but where it holds in another circle or
  // role on the day the next one is granted.
  async put(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO circle_person.support_mandate AS h (circle, person, role, organisation, granted, until, revoked)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (person) DO UPDATE SET circle = excluded.circle, role = excluded.role, organisation = excluded.organisation,
         granted = excluded.granted, until = excluded.until, revoked = excluded.revoked
       WHERE (h.circle, h.role) = (excluded.circle, excluded.role)
         OR h.granted > excluded.granted OR h.until <= excluded.granted OR h.revoked <= excluded.granted`,
      [next.circle, next.person, next.role, next.organisation, next.granted, next.until, next.revoked],
    )
    return rowCount === 1
  },
})
