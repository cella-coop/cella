import { whole, today, type Db } from '@cella/org-db'
import { offering } from '@cella/org-circle/models'
import { sitting } from '@cella/org-circle/api'
import type { Time } from '../../../shared/models/booking.ts'

// Each entry's project, by entry, which the timesheets group by, and
// its id, by which the project's page jumps to its time.
export const projectOf = 'SELECT b.entry::text AS id, p.title AS project, b.project AS project_id FROM project_timesheet.booking b JOIN project.portfolio p ON p.id = b.project'

// What each project's time spent of its budget, by project, nothing where
// it has no time.
export const burns = `SELECT p.id, coalesce(b.hours, 0) AS hours, coalesce(b.spent, 0) AS used
  FROM project.portfolio p LEFT JOIN project_timesheet.burn b ON b.project = p.id`

// Each project's time, by member and its latest entries, and the circles
// the acting member may log time on it for today: those they sit in, the
// project's first where they sit in it; for each of the projects it
// reads, in their order. What every project shares, the coop's rate,
// today and the circles the actor sits in, is read once for the call.
export async function time(db: Db, projects: readonly string[], actor: string | null = null): Promise<Time[]> {
  const { rows } = await db.query<{ project: string; hours: string; billable: string; spent: string }>(
    'SELECT project, hours, billable, spent FROM project_timesheet.burn WHERE project = ANY($1::text[])',
    [projects],
  )
  const { rows: members } = await db.query<Time['members'][number] & { project: string }>(
    `SELECT project, member AS id, member, sum(hours)::float8 AS hours, coalesce(sum(hours) FILTER (WHERE billable), 0)::float8 AS billable
     FROM project_timesheet.costed WHERE project = ANY($1::text[]) GROUP BY project, member ORDER BY sum(hours) DESC, member`,
    [projects],
  )
  const { rows: entries } = await db.query<Time['entries'][number] & { project: string }>(
    `SELECT project, id, member, day, hours, billable FROM (
       SELECT project, entry::text AS id, member, to_char(day, 'YYYY-MM-DD') AS day, hours::float8 AS hours, billable,
              row_number() OVER (PARTITION BY project ORDER BY day DESC, entry DESC) AS n
       FROM project_timesheet.costed WHERE project = ANY($1::text[])
     ) e WHERE n <= 20 ORDER BY day DESC, id::bigint DESC`,
    [projects],
  )
  const { rows: found } = await db.query<{ id: string; archived: boolean; circle: string | null }>(
    'SELECT id, archived IS NOT NULL AS archived, circle FROM project.portfolio WHERE id = ANY($1::text[])',
    [projects],
  )
  const { rows: rate } = await db.query<{ hourly: string | null }>(
    'SELECT cella.minor(hourly) AS hourly FROM project_timesheet.rate ORDER BY since DESC LIMIT 1',
  )
  const day = await today(db)
  const sat = actor ? await sitting(db, actor, day, day) : null
  const burnt = new Map(rows.map((r) => [r.project, r]))
  const known = new Map(found.map((p) => [p.id, p]))
  const strip = <T extends { project: string }>({ project: _, ...r }: T) => r
  return projects.map((project) => {
    const r = burnt.get(project)
    const p = known.get(project)
    return {
      hours: r?.hours ?? '0',
      billable: r?.billable ?? '0',
      spent: whole(r?.spent ?? 0),
      hourly: whole(rate[0]?.hourly, true),
      members: members.filter((m) => m.project === project).map(strip),
      entries: entries.filter((e) => e.project === project).map(strip),
      today: day,
      archived: p?.archived ?? true,
      circles: sat ? offering(sat, p?.circle ?? null) : [],
    }
  })
}
