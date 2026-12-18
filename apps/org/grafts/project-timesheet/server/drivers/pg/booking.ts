import { whole, today, type Db } from '@cella/org-db'
import type { Analytics } from '@cella/org-analytics'
import { offering } from '@cella/org-circle/models'
import { sitting } from '@cella/org-circle/api'
import type { Time } from '../../../shared/models/booking.ts'

// Each entry's project, by entry, which the timesheets group by, and
// its id, by which the project's page jumps to its time; one its reader
// cannot read named Restricted, with no id.
export const projectOf = `SELECT b.entry::text AS id, coalesce(p.title, 'Restricted') AS project, p.id AS project_id
  FROM circle.linked(NULL::project_timesheet.booking) b LEFT JOIN project.portfolio p ON p.id = b.project`

// What each project's time spent of its budget, by project, of the
// entries its reader reads, nothing where they read none: a project's
// whole burn is read through the port, on its page.
export const burns = `SELECT p.id, coalesce(b.hours, 0) AS hours, coalesce(b.used, 0) AS used
  FROM project.portfolio p LEFT JOIN (
    SELECT project, sum(hours)::numeric(10, 2) AS hours,
           coalesce(cella.round(sum(minutes::numeric * hourly) FILTER (WHERE billable) / 60.0, cella.rounding()), 0) AS used
    FROM project_timesheet.costed GROUP BY project
  ) b ON b.project = p.id`

// Each project's time: its burn, read through the port as the reader of
// `db` reads it, exact where they read every entry in it, else where open
// books shares it, withheld otherwise, and why not where the port cannot
// answer, as a server with no analytics shell; by member of the entries
// its reader reads and its latest entries, one they cannot read
// Restricted; and the circles the acting member may log time on it for
// today: those they sit in, the project's first where they sit in it; for
// each of the projects it reads, in their order. What every project
// shares, the coop's rate, today and the circles the actor sits in, is
// read once for the call.
export async function time(port: Analytics, db: Db, projects: readonly string[], actor: string | null = null): Promise<Time[]> {
  const { rows, failed } = await port
    .run({
      from: { b: 'project_timesheet.burn' },
      fields: ['b.project', 'b.hours', 'b.billable_hours', 'b.spent'],
      where: [{ field: 'b.project', op: 'in', value: [...projects] }],
      order: ['b.project'],
    })
    .then(
      (r) => ({ rows: r.rows, failed: null }),
      (e: Error) => ({ rows: [], failed: e.message }),
    )
  const { rows: members } = await db.query<Time['members'][number] & { project: string }>(
    `SELECT project, member AS id, member, sum(hours)::float8 AS hours, coalesce(sum(hours) FILTER (WHERE billable), 0)::float8 AS billable
     FROM project_timesheet.costed WHERE project = ANY($1::text[]) GROUP BY project, member ORDER BY sum(hours) DESC, member`,
    [projects],
  )
  // Its latest entries read their bookings through core's
  // `circle.linked`, each of a project its reader reads, so an entry they
  // cannot read is a Restricted row after those they read, every field
  // null; it has no day, so it is never among the latest of those they
  // read, and shows where they leave room in the twenty.
  const { rows: entries } = await db.query<Time['entries'][number] & { project: string }>(
    `SELECT project, id, member, day, hours, billable FROM (
       SELECT b.project, e.id::text AS id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, (e.minutes / 60.0)::float8 AS hours, e.billable,
              row_number() OVER (PARTITION BY b.project ORDER BY e.id IS NULL, e.day DESC, e.id DESC) AS n
       FROM circle.linked(NULL::project_timesheet.booking) b
       JOIN project.portfolio p ON p.id = b.project
       LEFT JOIN timesheet.logged e ON e.id = b.entry
       WHERE b.project = ANY($1::text[])
     ) x WHERE n <= 20 ORDER BY project, n`,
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
  const burnt = new Map(rows.map((r) => [r['b.project'], r]))
  const known = new Map(found.map((p) => [p.id, p]))
  const strip = <T extends { project: string }>({ project: _, ...r }: T) => r
  return projects.map((project) => {
    const r = burnt.get(project)
    const p = known.get(project)
    return {
      hours: r ? String(r['b.hours']) : null,
      billable: r ? String(r['b.billable_hours']) : null,
      spent: r ? whole(r['b.spent']) : null,
      // Every project has a row of its own, so one with none is withheld.
      withheld: failed === null && !r,
      failed,
      hourly: whole(rate[0]?.hourly, true),
      members: members.filter((m) => m.project === project).map(strip),
      entries: entries.filter((e) => e.project === project).map(strip),
      today: day,
      archived: p?.archived ?? true,
      circles: sat ? offering(sat, p?.circle ?? null) : [],
    }
  })
}
