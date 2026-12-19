import type { Db } from '@cella/org-db'
import type { Text, Texts } from '../../../shared/models/reading.ts'

// The texts each member of the addresses it reads is to read, in their
// order, the latest adopted first, as `actor` sees them; then each
// reading of theirs of a version `actor` cannot read, read through core's
// `circle.linked`, each of a member they read, as a Restricted row: its
// document, title, version and adoption null, its day the reading's own.
export async function texts(db: Db, members: readonly string[], actor: string | null): Promise<Texts[]> {
  const { rows } = await db.query<Text & { member: string }>(
    `SELECT member, id, document, title, version, adopted, read FROM (
       SELECT member, version AS id, document, title, version, to_char(adopted, 'YYYY-MM-DD') AS adopted, to_char(read, 'YYYY-MM-DD') AS read, adopted AS day
       FROM document_membership.texts WHERE member = ANY($1::text[])
       UNION ALL
       SELECT r.member, NULL, NULL, NULL, NULL, NULL, to_char(r.read, 'YYYY-MM-DD'), NULL
       FROM circle.linked(NULL::document_membership.reading) r JOIN membership.roster m ON m.address = r.member
       WHERE r.member = ANY($1::text[]) AND NOT EXISTS (SELECT FROM document.versions v WHERE v.id = r.version)
     ) t ORDER BY version IS NULL, day DESC, document, read DESC`,
    [members],
  )
  return members.map((m) => ({ texts: rows.filter((r) => r.member === m).map(({ member: _, ...t }) => t), own: actor === m }))
}
