import type { Db } from '@cella/org-db'
import { b64, type Bodied, type Canon } from '@cella/org-body/models'

// A record's body as its page reads it: its snapshot, its canonical
// form, and whether erasure took it.
export async function bodiedAccount(db: Db, id: string): Promise<Bodied> {
  const { rows } = await db.query<{ body: Uint8Array | null; canon: string | null; erased: boolean }>(
    `SELECT body, cella.document_canonical(body) AS canon, cella.body_erased('account.account', 'code', code::text) AS erased FROM account.account WHERE code = $1`,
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

// What core body's session reads of a record: its circle, and its saved
// body, as the reader sees them.
export async function bodyCircleAccount(db: Db, id: string): Promise<string | null> {
  const { rows } = await db.query<{ circle: string }>('SELECT circle FROM account.account WHERE code = $1', [id])
  return rows[0]?.circle ?? null
}

export async function savedBodyAccount(db: Db, id: string): Promise<Uint8Array | null> {
  const { rows } = await db.query<{ body: Uint8Array | null }>('SELECT body FROM account.account WHERE code = $1', [id])
  return rows[0]?.body ? new Uint8Array(rows[0].body) : null
}
