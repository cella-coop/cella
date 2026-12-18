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
// query each. Its minutes read through core's `circle.linked`, each of a
// meeting its reader reads, so minutes kept in a document they cannot
// read are Restricted, every field null, their draft never read.
export async function onMeeting(db: Db, meetings: readonly string[]): Promise<OnMeeting[]> {
  const { rows } = await db.query<{ meeting: string; document: string | null; title: string | null; versions: number; latest: string | null; adopted: string | null }>(
    `SELECT n.meeting, d.id AS document, d.title,
            (SELECT count(*)::int FROM document.versions v WHERE v.document = d.id) AS versions,
            (SELECT v.id FROM document.versions v WHERE v.document = d.id ORDER BY v.n DESC LIMIT 1) AS latest,
            (SELECT a.version FROM document.adopted a WHERE a.document = d.id) AS adopted
     FROM circle.linked(NULL::document_meeting.minutes) n JOIN meeting.calendar m ON m.id = n.meeting
     LEFT JOIN document.written d ON d.id = n.document
     WHERE n.meeting = ANY($1::text[])`,
    [meetings],
  )
  const status = await db.query<{ id: string; status: string }>('SELECT id, status FROM meeting.calendar WHERE id = ANY($1::text[])', [meetings])
  const out: OnMeeting[] = []
  for (const m of meetings) {
    const kept = rows.find((r) => r.meeting === m)
    out.push({
      minutes: !kept
        ? null
        : kept.document === null || kept.title === null
          ? { document: null, title: null, draft: null, versions: null, latest: null, adopted: null }
          : { document: kept.document, title: kept.title, versions: kept.versions, latest: kept.latest, adopted: kept.adopted, draft: await draft(db, kept.document) },
      cancelled: status.rows.find((r) => r.id === m)?.status === 'cancelled',
    })
  }
  return out
}

// The meeting each document asked minutes, if any, one for each
// document, in their order, read in one query. Its minutes read through
// core's `circle.linked`, each of a document its reader reads, so a
// meeting they cannot read is Restricted, every field null.
export async function onDocument(db: Db, documents: readonly string[]): Promise<OnDocument[]> {
  const { rows } = await db.query<{ document: string; id: string | null; title: string | null; circle: string | null; at: string | null; status: string | null }>(
    `SELECT n.document, m.id, m.title, m.circle, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.status
     FROM circle.linked(NULL::document_meeting.minutes) n JOIN document.written d ON d.id = n.document
     LEFT JOIN meeting.calendar m ON m.id = n.meeting
     WHERE n.document = ANY($1::text[])`,
    [documents],
  )
  return documents.map((d) => {
    const found = rows.find((r) => r.document === d)
    if (!found) {
      return { of: null }
    }
    const { id, title, circle, at, status } = found
    return { of: id === null || title === null || circle === null || at === null || status === null ? { id: null, title: null, circle: null, at: null, status: null } : { id, title, circle, at, status } }
  })
}
