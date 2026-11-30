import { numbered, type Db } from '@cella/org-db'
import type { OnFile } from '../models/record.ts'

// The records on a member's file, the first filed first.
export async function records(db: Db, member: string): Promise<OnFile[]> {
  const { rows } = await db.query<OnFile>(
    `SELECT f.id, b.h ->> 'name' AS name, b.h ->> 'type' AS type, (b.h ->> 'size')::integer AS size, b.h ->> 'uploaded' AS uploaded, f.uploader
     FROM file_membership.record r JOIN file.file f ON f.id = r.file, LATERAL (SELECT blob.held(f.blob) AS h) b
     WHERE r.member = $1 ORDER BY ${numbered('f.id')}`,
    [member],
  )
  return rows
}
