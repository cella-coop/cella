import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'
import type { By, OpenTasks, Tasks } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// A task's columns as evolve holds them, but its title.
const columns = `t.id, t.status, t.priority, to_char(t.due, 'YYYY-MM-DD') AS due,
  to_char(t.created, 'YYYY-MM-DD') AS created, to_char(t.completed, 'YYYY-MM-DD') AS completed`

// The Tasks port over `task.task`, on the reader's connection for a load
// and on a write's transaction for the rest.
export const postgres: OpenTasks = (tx: Db): Tasks => ({
  // The number as the id column's DEFAULT makes it, in the circle its
  // DEFAULT names.
  async claim() {
    const { rows } = await tx.query<{ task: string; circle: string } & By>(
      `SELECT 't-' || nextval('task.number') AS task, circle.assembly() AS circle, ${by}`,
    )
    const { actor, today, ...claim } = rows[0]
    return { ...claim, by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // task its reader cannot read is none.
  async load(task) {
    const { rows } = await tx.query<Omit<Evolved, 'title'> & { circle: string }>(`SELECT t.circle, ${columns} FROM task.task t WHERE t.id = $1`, [task])
    if (!rows[0]) {
      return null
    }
    const { circle, ...rest } = rows[0]
    return { task: { ...rest, title: { commitment: null, n: 0 } }, circle }
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  async append(next, from, made) {
    if (from === null) {
      const { rowCount } = await tx.query(
        `INSERT INTO task.task (circle, id, title, status, priority, due, created) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [made?.circle, next.id, made?.title, next.status, next.priority, next.due, next.created],
      )
      return rowCount === 1
    }
    const { rowCount } = await tx.query(
      `UPDATE task.task
       SET status = $2, completed = $3,
         priority = CASE WHEN $4::boolean THEN $5::text ELSE priority END,
         due = CASE WHEN $6::boolean THEN $7::date ELSE due END
       WHERE id = $1 AND status = $8`,
      [next.id, next.status, next.completed, next.priority !== from.priority, next.priority, next.due !== from.due, next.due, from.status],
    )
    return rowCount === 1
  },

  async lock(task) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM task.task WHERE id = $1 FOR UPDATE`,
      [task],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(task, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE task.task SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('task.task', 'id', id::text, body) AS snapshot`,
      [task, snapshot],
    )
    return rows[0] ?? null
  },
})
