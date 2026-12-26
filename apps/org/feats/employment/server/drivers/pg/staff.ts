import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'
import type { By, Open, Staff } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date, and the root circle, which is no working circle.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today, circle.assembly() AS root`

type Row = Omit<Evolved, 'name'> & { name: boolean }

// The Staff port over `employment.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Staff => ({
  async load(address) {
    const { rows } = await tx.query<{ w: Row | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (
         SELECT w.address, w.name IS NOT NULL AS name, w.job, w.contract, to_char(w.start, 'YYYY-MM-DD') AS start,
           to_char(w.until, 'YYYY-MM-DD') AS until, w.minutes, to_char(w.hired, 'YYYY-MM-DD') AS hired, w.membership::float8 AS membership
         FROM employment.worker w WHERE w.address = $1) r) AS w, ${by}`,
      [address],
    )
    const { w, actor, today, root } = rows[0]
    // A name the column keeps, as evolve holds one the log has not
    // committed to yet.
    const worker = w && { ...w, name: w.name ? { commitment: null, n: 0 } : null }
    return { worker, by: { actor, today, root } }
  },

  async holds(circle) {
    const { rows } = await tx.query<{ held: boolean }>('SELECT EXISTS (SELECT FROM circle.circle WHERE id = $1) AS held', [circle])
    return rows[0].held
  },

  async append(next, name) {
    const { rowCount } = await tx.query(
      `INSERT INTO employment.worker (address, name, job, contract, start, until, minutes, hired, membership)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (address) DO NOTHING`,
      [next.address, name, next.job, next.contract, next.start, next.until, next.minutes, next.hired, next.membership],
    )
    return rowCount === 1
  },

  async end(next, from) {
    const { rowCount } = await tx.query(
      `UPDATE employment.worker SET until = $2 WHERE address = $1 AND until IS NOT DISTINCT FROM $3::date`,
      [next.address, next.until, from.until],
    )
    return rowCount === 1
  },
})
