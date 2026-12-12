import { refusal, type Db } from '@cella/org-db'
import type { Hold, Open as Unopened } from '../../shared/models/account.ts'
import { evolve, held, opened, type Charted } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { loaded } from './books.ts'

// A capital account's label, a commitment the notary makes as the write
// that opens it settles; evolve reads only that it is there.
const pending = { $commit: '' }

// Appends the accounts evolve added to the chart, each only where the
// chart still lacks its code, refused where another write took one since
// the load.
async function appended(books: ReturnType<Open>, added: Charted[]): Promise<void> {
  if ((await books.appendOpened(added)) !== added.length) {
    throw refusal('the chart moved on since it was read')
  }
}

// Opens, inside a write's transaction, the accounts the chart lacks, each
// of the kind its code's class makes it (`account.kind_of`) and under the
// longest code the chart holds that begins its own, as 512 holds 5121; a
// code of no class of the books is left out. The chart is loaded once,
// each account evolved opened as a graft's fold opens it
// (`account.fold_opening`), and those evolve added appended. Returns the
// codes opened. The write that posts an imported entry opens the
// accounts it names so.
export async function opening(tx: Db, accounts: Unopened[], open: Open): Promise<string[]> {
  const books = open(tx)
  const { accounts: chart } = await books.loadChart()
  const s = loaded({ accounts: chart })
  const next = accounts.reduce((state, a, i) => evolve(state, opened(i, a.code, a.label)), s)
  const added = [...next.accounts.values()].filter((a) => !s.accounts.has(a.code))
  await appended(books, added)
  return added.map((a) => a.code)
}

// The next code under `parent`, at least two digits after it (`101312`
// under `1013`, `1013100` after `101399`), after the highest of the
// accounts the chart holds under it so.
const after = (chart: Iterable<Charted>, parent: string): string => {
  const under = new RegExp(`^${parent}[0-9]{2,}$`)
  const last = Math.max(0, ...[...chart].filter((a) => a.parent === parent && under.test(a.code)).map((a) => Number(a.code.slice(parent.length))))
  return parent + String(last + 1).padStart(2, '0')
}

// Opens, inside a write's transaction, a capital account for its holder:
// the next code under `parent`, of the parent's kind, with the label the
// write gives it, the chart loaded, the account evolved held as a
// graft's fold opens it (`account.fold_holding`) and appended. Returns its
// code. A subscription opens a member's account so.
export async function holding(tx: Db, input: Hold, open: Open): Promise<string> {
  const books = open(tx)
  const { accounts: chart } = await books.loadChart()
  const s = loaded({ accounts: chart })
  if (!s.accounts.has(input.parent)) {
    throw new Error(`the chart holds no ${input.parent} to open a capital account under`)
  }
  const code = after(s.accounts.values(), input.parent)
  const a = evolve(s, held(0, code, input.parent, input.holder, pending)).accounts.get(code)!
  await appended(books, [{ ...a, label: input.label }])
  return code
}
