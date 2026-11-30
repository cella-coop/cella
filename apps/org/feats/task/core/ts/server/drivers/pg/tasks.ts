import type { Db } from '@cella/org-db'
import type { OpenTasks, Tasks } from '../../ports/index.ts'

// The Tasks port over `task.task`, on a write's transaction.
export const postgres: OpenTasks = (tx: Db): Tasks => ({
  async create(input) {
    const { rows } = await tx.query<{ id: string; circle: string; created: string }>(
      `INSERT INTO task.task (title, priority, due, status, created)
       VALUES ($1, $2, $3, $4, cella.verdict_date())
       RETURNING id, circle, to_char(created, 'YYYY-MM-DD') AS created`,
      [input.title, input.priority ?? 'normal', input.due || null, input.status ?? 'next'],
    )
    return { task: rows[0].id, circle: rows[0].circle, created: rows[0].created }
  },

  async move(input) {
    const { rows } = await tx.query<{ circle: string }>(
      'UPDATE task.task SET status = $2, completed = NULL WHERE id = $1 RETURNING circle',
      [input.task, input.status],
    )
    return rows[0]?.circle ?? null
  },

  async change(input) {
    const { rows } = await tx.query<{ circle: string }>(
      `UPDATE task.task
       SET priority = coalesce($2::text, priority), due = CASE WHEN $3::boolean THEN $4::date ELSE due END
       WHERE id = $1 RETURNING circle`,
      [input.task, input.priority ?? null, input.due !== undefined, input.due ?? null],
    )
    return rows[0]?.circle ?? null
  },

  async circle(task) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM task.task WHERE id = $1', [task])
    return rows[0]?.circle ?? null
  },

  async complete(task) {
    const { rows } = await tx.query<{ completed: string; circle: string }>(
      `UPDATE task.task SET status = 'done', completed = coalesce(completed, cella.verdict_date())
       WHERE id = $1 RETURNING to_char(completed, 'YYYY-MM-DD') AS completed, circle`,
      [task],
    )
    return rows[0] ?? null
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
