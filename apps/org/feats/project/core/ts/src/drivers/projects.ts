import type { Db } from '@cella/org-db'
import type { OpenProjects, Projects } from '../interfaces/index.ts'

// The Projects port over `project.project` and `project.milestone`, on a
// write's transaction.
export const postgres: OpenProjects = (tx: Db): Projects => ({
  async taken(project) {
    const taken = await tx.query('SELECT FROM project.project WHERE id = $1', [project])
    return Boolean(taken.rowCount)
  },

  async create(project, input) {
    const { rows } = await tx.query<{ started: string; circle: string }>(
      `INSERT INTO project.project (id, title, circle, summary, started, due)
       VALUES ($1, $2, $3, $4, cella.verdict_date(), $5)
       RETURNING to_char(started, 'YYYY-MM-DD') AS started, circle`,
      [project, input.title, input.circle || null, input.summary ?? '', input.due || null],
    )
    return rows[0]
  },

  async hold(project) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM project.project WHERE id = $1 FOR UPDATE', [project])
    return rows[0]?.circle ?? null
  },

  // Numbered under the lock `hold` took, so two added at once take two
  // numbers.
  async add(project, title, due) {
    const { rows } = await tx.query<{ n: number }>(
      `INSERT INTO project.milestone (project, n, title, due)
       SELECT $1, coalesce(max(n), 0) + 1, $2, $3 FROM project.milestone WHERE project = $1
       RETURNING n`,
      [project, title, due],
    )
    return rows[0].n
  },

  async complete(project, n) {
    const { rows } = await tx.query<{ completed: string; circle: string }>(
      `UPDATE project.milestone SET completed = coalesce(completed, cella.verdict_date())
       WHERE project = $1 AND n = $2 RETURNING to_char(completed, 'YYYY-MM-DD') AS completed, circle`,
      [project, n],
    )
    return rows[0] ?? null
  },

  async budget(project, amount) {
    const { rows } = await tx.query<{ circle: string; currency: string }>(
      'UPDATE project.project SET budget = cella.amount($2) WHERE id = $1 RETURNING circle, currency',
      [project, amount],
    )
    return rows[0] ?? null
  },

  async archive(project) {
    await tx.query('UPDATE project.project SET archived = cella.verdict_date() WHERE id = $1 AND archived IS NULL', [project])
    const { rows } = await tx.query<{ archived: string | null; circle: string }>(
      `SELECT to_char(archived, 'YYYY-MM-DD') AS archived, circle FROM project.project WHERE id = $1`,
      [project],
    )
    return rows[0] ?? null
  },

  async icon(project, icon) {
    const { rows } = await tx.query<{ circle: string }>('UPDATE project.project SET icon = $2 WHERE id = $1 RETURNING circle', [project, icon])
    return rows[0]?.circle ?? null
  },

  async lock(project) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM project.project WHERE id = $1 FOR UPDATE`,
      [project],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(project, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE project.project SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('project.project', 'id', id::text, body) AS snapshot`,
      [project, snapshot],
    )
    return rows[0] ?? null
  },
})
