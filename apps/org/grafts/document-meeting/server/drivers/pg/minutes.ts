import type { Db } from '@cella/org-db'
import { draft } from '@cella/org-document/api'
import type { OnDocument, OnMeeting, Summary } from '../../../shared/models/minutes.ts'

// Every meeting of the scope, the latest first, as a document's page
// names the one it minutes.
export async function summaries(db: Db): Promise<Summary[]> {
  const { rows } = await db.query<Summary>(
    `SELECT id, title, circle, to_char(at, 'YYYY-MM-DD"T"HH24:MI') AS at, status FROM meeting.calendar ORDER BY at DESC`,
  )
  return rows
}

// The minutes of the meetings asked, one for each meeting, in their
// order: each one's document, its draft as the database's guards read
// it, how many versions it has, its latest and the one adopted, and
// whether the meeting was cancelled; the minutes and the meetings one
// query each.
export async function onMeeting(db: Db, meetings: readonly string[]): Promise<OnMeeting[]> {
  const { rows } = await db.query<{ meeting: string; document: string; title: string; versions: number; latest: string | null; adopted: string | null }>(
    `SELECT n.meeting, n.document, d.title,
            (SELECT count(*)::int FROM document.versions v WHERE v.document = d.id) AS versions,
            (SELECT v.id FROM document.versions v WHERE v.document = d.id ORDER BY v.n DESC LIMIT 1) AS latest,
            (SELECT a.version FROM document.adopted a WHERE a.document = d.id) AS adopted
     FROM document_meeting.minutes n JOIN document.written d ON d.id = n.document
     WHERE n.meeting = ANY($1::text[])`,
    [meetings],
  )
  const status = await db.query<{ id: string; status: string }>('SELECT id, status FROM meeting.calendar WHERE id = ANY($1::text[])', [meetings])
  const out: OnMeeting[] = []
  for (const m of meetings) {
    const kept = rows.find((r) => r.meeting === m)
    out.push({
      minutes: kept ? { document: kept.document, title: kept.title, versions: kept.versions, latest: kept.latest, adopted: kept.adopted, draft: await draft(db, kept.document) } : null,
      cancelled: status.rows.find((r) => r.id === m)?.status === 'cancelled',
    })
  }
  return out
}

// The meeting each document asked minutes, if any, one for each
// document, in their order: the meetings' summaries read once for the
// call.
export async function onDocument(db: Db, documents: readonly string[]): Promise<OnDocument[]> {
  const meetings = await summaries(db)
  const { rows } = await db.query<{ document: string; meeting: string }>('SELECT document, meeting FROM document_meeting.minutes WHERE document = ANY($1::text[])', [documents])
  return documents.map((d) => {
    const of = rows.find((r) => r.document === d)?.meeting
    return { of: meetings.find((m) => m.id === of) ?? null }
  })
}
