import type { Db } from '@cella/org-db'
import type { Open } from '../ports/index.ts'
import { stale } from './member.ts'

// Adds, inside another write's transaction, shares to what an active
// member holds, and returns what they hold after: loads the membership on
// that transaction, adds them and appends it only where its shares are
// still as loaded, so two credits at once never lose one; a member who is
// not active on the verdict date is refused. It is no action of its own:
// the write that runs it and its guards decide how many, as a credit of
// the shares a part of the work share buys does, its graft's fold credits
// them and membership's evolve applies them as `credited`, handed by that
// graft. It reaches the database only through the Members port, which the
// api hands it.
export async function crediting(tx: Db, member: string, shares: number, open: Open): Promise<number> {
  const port = open(tx)
  const s = await port.load(member)
  if (!s || !(await port.active(member))) {
    throw new Error(`${member} is no active member to credit shares to`)
  }
  const next = { ...s, shares: s.shares + shares }
  if (!(await port.append(next, s))) {
    throw stale()
  }
  return next.shares
}
