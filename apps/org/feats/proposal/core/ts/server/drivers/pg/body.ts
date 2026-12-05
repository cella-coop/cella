import type { Db } from '@cella/org-db'
import { b64, type Bodied, type Canon } from '@cella/org-body/models'

// A proposal's body as its page reads it: its snapshot, its canonical
// form, and whether erasure took it.
export async function bodied(db: Db, id: string): Promise<Bodied> {
  const { rows } = await db.query<{ body: Uint8Array | null; canon: string | null; erased: boolean }>(
    `SELECT body, cella.document_canonical(body) AS canon, cella.body_erased('proposal.proposal', 'id', id::text) AS erased FROM proposal.proposal WHERE id = $1`,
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

// What core body's session reads of a proposal: its circle, and its saved
// body, as the reader sees them.
export async function bodyCircle(db: Db, id: string): Promise<string | null> {
  const { rows } = await db.query<{ circle: string }>('SELECT circle FROM proposal.proposal WHERE id = $1', [id])
  return rows[0]?.circle ?? null
}

export async function savedBody(db: Db, id: string): Promise<Uint8Array | null> {
  const { rows } = await db.query<{ body: Uint8Array | null }>('SELECT body FROM proposal.proposal WHERE id = $1', [id])
  return rows[0]?.body ? new Uint8Array(rows[0].body) : null
}

// Whether `actor` edits a proposal's body: one of its authors, or seated
// in the circle that authors it jointly, while it is still in the making;
// everyone else who may discuss it reads it as it changes.
export async function bodyEdits(db: Db, id: string, actor: string): Promise<boolean> {
  const { rows } = await db.query<{ edits: boolean }>(
    `SELECT p.state IN ('draft', 'open') AND proposal.authored(p.id, $2, cella.verdict_date()) AS edits FROM proposal.proposal p WHERE p.id = $1`,
    [id, actor],
  )
  return rows[0]?.edits ?? false
}
