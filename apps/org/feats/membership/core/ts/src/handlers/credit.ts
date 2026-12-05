import type { Db } from '@cella/org-db'
import type { Open } from '../interfaces/index.ts'

// Adds, inside another write's transaction, shares to what an active
// member holds, and returns what they hold after; a member who is not
// active on the verdict date is refused. It is no action of its own: the
// write that runs it and its guards decide how many, as a credit of the
// shares a part of the work share buys does. It reaches the database only
// through the Members port, which the api hands it.
export async function crediting(tx: Db, member: string, shares: number, open: Open): Promise<number> {
  const held = await open(tx).credit(member, shares)
  if (held === null) {
    throw new Error(`${member} is no active member to credit shares to`)
  }
  return held
}
