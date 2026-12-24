import { whole, type Db } from '@cella/org-db'
import type { Evolved, EvolvedMilestone } from '../../../shared/models/evolve.ts'
import type { By, OpenProjects, Projects } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), the verdict
// date and the coop's base currency.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today, cella.base() AS base`

// A project's columns as evolve holds them, but its milestones, its
// budget in minor units as text.
const columns = `p.id, p.title, p.circle, p.summary, to_char(p.started, 'YYYY-MM-DD') AS started, to_char(p.due, 'YYYY-MM-DD') AS due,
  p.currency, cella.minor(p.budget)::text AS budget, to_char(p.archived, 'YYYY-MM-DD') AS archived, p.icon`

// A project's milestones, `$1` its id, as evolve holds them, in order.
const milestones = `coalesce((SELECT json_agg(json_build_object('circle', m.circle, 'project', m.project, 'n', m.n, 'title', m.title,
    'due', to_char(m.due, 'YYYY-MM-DD'), 'completed', to_char(m.completed, 'YYYY-MM-DD')) ORDER BY m.n)
  FROM project.milestone m WHERE m.project = $1), '[]')`

type Loaded = Omit<Evolved, 'budget' | 'milestones'> & { budget: string | null }

// The Projects port over `project.project` and `project.milestone`, on
// the reader's connection for a load and on a write's transaction for the
// rest.
export const postgres: OpenProjects = (tx: Db): Projects => ({
  async claim(project, circle) {
    const { rows } = await tx.query<{ taken: boolean; circle: string | null; base: string } & By>(
      `SELECT EXISTS (SELECT FROM project.project WHERE id = $1) AS taken, (SELECT c.id FROM circle.circle c WHERE c.id = coalesce($2, circle.assembly())) AS circle, ${by}`,
      [project, circle],
    )
    const { actor, today, ...claim } = rows[0]
    return { ...claim, by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // project its reader cannot read is none, and its milestones those they
  // read.
  async load(project) {
    const { rows } = await tx.query<Loaded & { milestones: EvolvedMilestone[] }>(
      `SELECT ${columns}, ${milestones} AS milestones FROM project.project p WHERE p.id = $1`,
      [project],
    )
    const p = rows[0]
    return p ? { ...p, budget: whole(p.budget, true) } : null
  },

  // The project's row locked first, so the milestones read after it, in a
  // statement of their own, are those the last write holding it left: two
  // milestones added at once take two numbers.
  async hold(project) {
    await tx.query('SELECT FROM project.project WHERE id = $1 FOR UPDATE', [project])
    const { rows } = await tx.query<{ milestones: EvolvedMilestone[]; base: string } & By>(`SELECT ${milestones} AS milestones, ${by}`, [project])
    const { milestones: held, base, actor, today } = rows[0]
    return { milestones: held, base, by: { actor, today } }
  },

  async append(next, from) {
    if (from === null) {
      const { rowCount } = await tx.query(
        `INSERT INTO project.project (id, title, circle, summary, started, due, currency) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [next.id, next.title, next.circle, next.summary, next.started, next.due, next.currency],
      )
      return rowCount === 1
    }
    const version = await tx.query('SELECT FROM project.project WHERE id = $1 AND archived IS NOT DISTINCT FROM $2::date', [from.id, from.archived])
    if (version.rowCount !== 1) {
      return false
    }
    const budget = next.budget !== from.budget
    const icon = next.icon !== from.icon
    const archived = next.archived !== from.archived
    if (budget || icon || archived) {
      await tx.query(
        `UPDATE project.project
         SET budget = CASE WHEN $2::boolean THEN cella.amount($3) ELSE budget END,
           icon = CASE WHEN $4::boolean THEN $5::text ELSE icon END,
           archived = CASE WHEN $6::boolean THEN $7::date ELSE archived END
         WHERE id = $1`,
        [next.id, budget, next.budget, icon, next.icon, archived, next.archived],
      )
    }
    for (const m of next.milestones) {
      const was = from.milestones.find((x) => x.n === m.n)
      if (!was) {
        await tx.query('INSERT INTO project.milestone (project, n, title, due, completed) VALUES ($1, $2, $3, $4, $5)', [m.project, m.n, m.title, m.due, m.completed])
      } else if (was.completed !== m.completed) {
        await tx.query('UPDATE project.milestone SET completed = $3 WHERE project = $1 AND n = $2', [m.project, m.n, m.completed])
      }
    }
    return true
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
