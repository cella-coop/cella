import type { Db } from '@cella/org-db'
import type { Founding, Offered } from '../../ports/index.ts'

// The Founding port's pg driver: the statements policy's part of a
// founding runs, on the write's transaction.
export const postgres = (tx: Db): Founding => ({
  async logged() {
    const { rows } = await tx.query<{ n: number }>(`SELECT coalesce((SELECT h.n FROM cella.head h), 0)::float8 AS n`)
    return rows[0].n
  },

  async today() {
    const { rows } = await tx.query<{ day: string }>(`SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day`)
    return rows[0].day
  },

  async offered(form) {
    const { rows } = await tx.query<Offered>(
      `SELECT d.id, d.n, o.kind, o.legal, o.friendly, o.protected
       FROM policy.default d
       CROSS JOIN LATERAL (
         SELECT x.kind, x.legal, x.friendly, x.protected FROM policy.offering x
         WHERE x.id = d.id AND x.since <= cella.verdict_date()
         ORDER BY x.since DESC LIMIT 1
       ) o
       WHERE d.form = $1
       ORDER BY d.n`,
      [form],
    )
    return rows
  },

  async flaw(takes, p) {
    const { rows } = await tx.query<{ flaw: string | null }>('SELECT policy.takes_flaw($1, $2, $3, $4, $5) AS flaw', [takes, p.kind, p.legal, p.friendly, p.protected])
    return rows[0].flaw
  },

  async adopt(p) {
    const { rows } = await tx.query<{ id: string }>(
      'SELECT policy.adopt($1, $2, $3, $4, $5, $6, $7::date, NULL, NULL, $8, $9) AS id',
      [p.circle, p.kind, p.legal, p.friendly ?? null, p.motion, p.n, p.applies, p.protected ?? null, p.takes ?? null],
    )
    const kept = await tx.query<{ hash: string }>(`SELECT encode(hash, 'hex') AS hash FROM policy.policy WHERE id = $1`, [rows[0].id])
    return { id: rows[0].id, hash: kept.rows[0].hash }
  },
})
