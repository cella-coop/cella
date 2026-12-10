import type { Db } from '@cella/org-db'

// Whether a power the acting member holds over expenses opens a receipt
// the file feat's own guard keeps closed to them, by `expense_file.opens`.
export async function opens(db: Db, file: string, actor: string | null): Promise<boolean> {
  if (!actor) {
    return false
  }
  const { rows } = await db.query<{ open: boolean }>('SELECT expense_file.opens($1, $2) AS open', [file, actor])
  return rows[0]?.open ?? false
}
