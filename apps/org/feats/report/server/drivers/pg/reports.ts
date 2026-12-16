import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'
import type { Open, Reports } from '../../ports/index.ts'

// A report's version: its every column but its body, which a body's save
// changes apart, hashed, so any save over it changes it.
const version = `md5(row(r.circle, r.title, r.caption, r.definition::text, r.owner, r.saved)::text)`

// The Reports port over `report.report`, on the reader's connection for a
// load and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Reports => ({
  // Under the row-level policies of whoever the connection reads as, so a
  // report its reader cannot read is none.
  async load(id) {
    const { rows } = await tx.query<Evolved & { version: string; circle: string }>(
      `SELECT r.id, r.title, r.caption, r.definition, r.owner, to_char(r.saved, 'YYYY-MM-DD') AS saved, r.circle, ${version} AS version
       FROM report.report r WHERE r.id = $1`,
      [id],
    )
    if (!rows[0]) {
      return null
    }
    const { version: v, circle, ...report } = rows[0]
    return { report, version: v, circle }
  },

  async by(id) {
    const { rows } = await tx.query<{ drawn: boolean; today: string }>(
      `SELECT EXISTS (SELECT FROM report.drawn d WHERE d.id = $1) AS drawn, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [id],
    )
    return rows[0]
  },

  async append(next, from) {
    const definition = JSON.stringify(next.definition)
    if (from === null) {
      const { rows } = await tx.query<{ circle: string }>(
        `INSERT INTO report.report (id, title, caption, definition, owner, saved)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING RETURNING circle`,
        [next.id, next.title, next.caption, definition, next.owner, next.saved],
      )
      return rows[0]?.circle ?? null
    }
    const { rows } = await tx.query<{ circle: string }>(
      `UPDATE report.report r SET title = $3, caption = $4, definition = $5, saved = $6
       WHERE r.id = $1 AND ${version} = $2 RETURNING r.circle`,
      [next.id, from.version, next.title, next.caption, definition, next.saved],
    )
    return rows[0]?.circle ?? null
  },

  async lock(report) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM report.report WHERE id = $1 FOR UPDATE`,
      [report],
    )
    return rows[0]?.replaced ?? ''
  },

  async body(report, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE report.report SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('report.report', 'id', id::text, body) AS snapshot`,
      [report, snapshot],
    )
    return rows[0] ?? null
  },
})
