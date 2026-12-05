import type { Db } from '@cella/org-db'
import type { Hold, Open as Unopened } from '../../shared/models/account.ts'
import type { Open } from '../ports/index.ts'

// Opens, inside a write's transaction, the accounts the chart lacks, each
// of the kind its code's class makes it (`account.kind_of`) and under the
// longest code the chart holds that begins its own, as 512 holds 5121; a
// code of no class of the books is left out. Returns the codes opened.
// The write that posts an imported entry opens the accounts it names so.
export async function opening(tx: Db, accounts: Unopened[], open: Open): Promise<string[]> {
  const books = open(tx)
  const opened: string[] = []
  for (const a of accounts) {
    opened.push(...(await books.chart(a.code, a.label)))
  }
  return opened
}

// Opens, inside a write's transaction, a capital account for its holder:
// the next code under `parent`, at least two digits after it (`101312`
// under `1013`, `1013100` after `101399`), of the parent's kind, with
// the label the write gives it.
// Returns its code. A subscription opens a member's account so.
export async function holding(tx: Db, input: Hold, open: Open): Promise<string> {
  const code = await open(tx).hold(input.parent, input.label, input.holder)
  if (code === null) {
    throw new Error(`the chart holds no ${input.parent} to open a capital account under`)
  }
  return code
}
