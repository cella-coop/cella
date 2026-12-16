import type { Db } from '@cella/org-db'
import type { Text, Texts } from '../../../shared/models/reading.ts'

// The texts each member of the addresses it reads is to read, in their
// order, the latest adopted first, as `actor` sees them.
export async function texts(db: Db, members: readonly string[], actor: string | null): Promise<Texts[]> {
  const { rows } = await db.query<Text & { member: string }>(
    `SELECT member, version AS id, document, title, version, to_char(adopted, 'YYYY-MM-DD') AS adopted, to_char(read, 'YYYY-MM-DD') AS read
     FROM document_membership.texts WHERE member = ANY($1::text[]) ORDER BY adopted DESC, document`,
    [members],
  )
  return members.map((m) => ({ texts: rows.filter((r) => r.member === m).map(({ member: _, ...t }) => t), own: actor === m }))
}
