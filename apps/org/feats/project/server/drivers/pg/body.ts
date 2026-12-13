import type { Db } from '@cella/org-db'
import { b64, type Bodied, type Canon } from '@cella/org-body/models'

// A project's body as its page reads it: its snapshot, its canonical
// form, and whether erasure took it.
export async function bodied(db: Db, id: string): Promise<Bodied> {
  const { rows } = await db.query<{ body: Uint8Array | null; canon: string | null; erased: boolean }>(
    `SELECT body, cella.document_canonical(body) AS canon, cella.body_erased('project.project', 'id', id::text) AS erased FROM project.project WHERE id = $1`,
    [id],
  )
  const body = rows[0]?.body
  const canon = rows[0]?.canon
  return {
    snapshot: body ? b64.encode(new Uint8Array(body)) : null,
    canon: canon ? (JSON.parse(canon) as Canon) : null,
    erased: rows[0]?.erased ?? false,
  }
}

// What core body's session reads of a project: its circle, and its saved
// body, as the reader sees them.
export async function bodyCircle(db: Db, id: string): Promise<string | null> {
  const { rows } = await db.query<{ circle: string }>('SELECT circle FROM project.project WHERE id = $1', [id])
  return rows[0]?.circle ?? null
}

export async function savedBody(db: Db, id: string): Promise<Uint8Array | null> {
  const { rows } = await db.query<{ body: Uint8Array | null }>('SELECT body FROM project.project WHERE id = $1', [id])
  return rows[0]?.body ? new Uint8Array(rows[0].body) : null
}
