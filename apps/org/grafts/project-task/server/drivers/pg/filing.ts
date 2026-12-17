import type { Db, Query } from '@cella/org-db'
import type { Filed, Listed, Tasks } from '../../../shared/models/filing.ts'

// A place as a form's value: a project, or a project and a milestone.
export const place = (project: string, milestone?: number | null) => (milestone ? `${project}#${milestone}` : project)

// Each task's project, by task, which a board may group by, and its id,
// by which the project's page jumps to its tasks.
export const projectOf = 'SELECT f.task AS id, p.title AS project, f.project AS project_id FROM project_task.filing f JOIN project.portfolio p ON p.id = f.project'

// Where each task of the ids it reads is filed, in their order, nowhere
// where it is in no project, each with the places it may be filed, each
// live project and its milestones, read once for the call.
export async function filed(db: Db, tasks: readonly string[]): Promise<Filed[]> {
  const { rows } = await db.query<{ task: string; project: string; title: string; milestone: number | null; phase: string | null }>(
    `SELECT f.task, f.project, p.title, f.milestone, m.title AS phase
     FROM project_task.filing f JOIN project.portfolio p ON p.id = f.project
     LEFT JOIN project.phases m ON m.project = f.project AND m.n = f.milestone
     WHERE f.task = ANY($1::text[])`,
    [tasks],
  )
  const { rows: places } = await db.query<{ project: string; title: string; n: number | null; phase: string | null }>(
    `SELECT p.id AS project, p.title, m.n, m.title AS phase
     FROM project.portfolio p LEFT JOIN project.phases m ON m.project = p.id
     WHERE p.archived IS NULL ORDER BY p.title, m.n NULLS FIRST`,
  )
  const options = places.flatMap((r, i) => [
    ...(i === 0 || places[i - 1].project !== r.project ? [{ value: place(r.project), label: r.title }] : []),
    ...(r.n ? [{ value: place(r.project, r.n), label: `${r.title} · ${r.phase}` }] : []),
  ])
  const by = new Map(rows.map(({ task, ...p }) => [task, p]))
  return tasks.map((t) => ({ place: by.get(t) ?? null, options }))
}

// A project's tasks, open ones first, as the view `project_task.tasks`
// reads them for its reader: a query the shell serves.
export const tasks: Query<Listed> = {
  view: 'project_task.tasks',
  by: ['project'],
  columns: ['id', 'title', 'status', 'priority', 'due', 'phase'],
  order: ['n'],
}

// The tasks of each project of the ids it reads, in their order, through
// the query's view, its milestones not yet completed, and whether it is
// archived, one not there read as archived.
export async function tasksOf(db: Db, projects: readonly string[]): Promise<Tasks[]> {
  const { rows: listed } = await db.query<Listed & { project: string }>(
    `SELECT project, ${tasks.columns.join(', ')} FROM ${tasks.view} WHERE project = ANY($1::text[]) ORDER BY ${tasks.order.join(', ')}`,
    [projects],
  )
  const { rows: milestones } = await db.query<{ project: string; n: number; title: string }>(
    'SELECT project, n, title FROM project.phases WHERE project = ANY($1::text[]) AND completed IS NULL ORDER BY n',
    [projects],
  )
  const { rows: live } = await db.query<{ id: string; archived: boolean }>('SELECT id, archived IS NOT NULL AS archived FROM project.portfolio WHERE id = ANY($1::text[])', [projects])
  const archived = new Map(live.map((r) => [r.id, r.archived]))
  return projects.map((p) => ({
    tasks: listed.filter((t) => t.project === p).map(({ project: _, ...t }) => t),
    milestones: milestones.filter((m) => m.project === p).map((m) => ({ value: String(m.n), label: `${m.n}. ${m.title}` })),
    archived: archived.get(p) ?? true,
  }))
}

// How many of each project's tasks are done, by project, `0 / 0` where it
// has none.
export const counts = `SELECT p.id, coalesce(c.done, 0) || ' / ' || coalesce(c.tasks, 0) AS tasks
  FROM project.portfolio p LEFT JOIN project_task.count c ON c.project = p.id`
