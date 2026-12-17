import type { Db, Read } from '@cella/org-db'
import type { Detail, Item, Meeting, Offered } from '../../../shared/models/meeting.ts'

const columns = `m.id, m.circle, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.place, m.link, m.status,
  to_char(m.settled, 'YYYY-MM-DD') AS settled, to_char(m.minuted, 'YYYY-MM-DD') AS minuted,
  (SELECT count(*)::int FROM meeting.item i WHERE i.meeting = m.id) AS items,
  (SELECT coalesce(sum(i.minutes), 0)::int FROM meeting.item i WHERE i.meeting = m.id) AS length`

// The meetings as the collection lists them, the latest first: the place
// "online" where there is only a link, and no length while the agenda has
// none.
export const listing: Read = {
  sql: `SELECT id, circle, title, at, coalesce(nullif(place, ''), CASE WHEN link <> '' THEN 'online' END) AS place, link, status,
          settled, minuted, items, nullif(length, 0) AS length
        FROM (SELECT ${columns} FROM meeting.meeting m) m`,
  order: 'at DESC, id',
}

// Every meeting, the latest first.
export async function meetings(db: Db): Promise<Meeting[]> {
  const { rows } = await db.query<Meeting>(`SELECT ${columns} FROM meeting.meeting m ORDER BY m.at DESC, m.id`)
  return rows
}

// The items of the meetings asked, each one's agenda in order, numbered
// from one, one list for each meeting, in their order, read in one query.
export async function agenda(db: Db, meetings: readonly string[]): Promise<Item[][]> {
  const { rows } = await db.query<Item & { meeting: string }>(
    `SELECT meeting, id::text AS id, (row_number() OVER (PARTITION BY meeting ORDER BY pos, id))::int AS n, title, presenter, minutes
     FROM meeting.item WHERE meeting = ANY($1::text[]) ORDER BY meeting, pos, id`,
    [meetings],
  )
  return meetings.map((m) => rows.filter((r) => r.meeting === m).map(({ meeting: _, ...i }) => i))
}

// The meetings of the ids asked, in their order, each with its agenda,
// one the reader cannot read or that is not there left out: the meetings
// and their agendas one query each, whatever the number of ids.
export async function meeting(db: Db, ids: readonly string[]): Promise<Detail[]> {
  const { rows } = await db.query<Meeting & { scheduled: string | null }>(
    `SELECT ${columns}, to_char(m.scheduled, 'YYYY-MM-DD') AS scheduled FROM meeting.meeting m WHERE m.id = ANY($1::text[])`,
    [ids],
  )
  const by = new Map(rows.map((r) => [r.id, r]))
  const found = ids.flatMap((id) => by.get(id) ?? [])
  const agendas = await agenda(db, found.map((m) => m.id))
  return found.map((m, k) => ({ ...m, agenda: agendas[k] }))
}

export async function offered(db: Db): Promise<Offered> {
  const { rows } = await db.query<{ circle: string }>('SELECT DISTINCT circle FROM meeting.meeting ORDER BY circle')
  return { circles: rows.map((r) => r.circle) }
}
