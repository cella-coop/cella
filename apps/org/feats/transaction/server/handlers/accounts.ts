import type { Db } from '@cella/org-db'
import type { Accounts } from '../../shared/models/accounts.ts'
import type { OpenEntries } from '../ports/index.ts'

// The accounts for the days from `start` to `finish`, read from the
// journal as their caller reads it, through the Entries port opened on
// their connection (index.md, "Accounts").
export async function accounts(db: Db, start: string, finish: string, open: OpenEntries): Promise<Accounts> {
  return open(db).accounts(start, finish)
}
