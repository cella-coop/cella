import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Freeze, Frozen } from '../../shared/models/account.ts'
import type { Freezing } from '../../shared/models/rules.ts'
import type { Held, Open } from '../ports/index.ts'
import { evolved, judged, loaded } from './books.ts'

type Op = 'account:account:freeze' | 'account:own:freeze'

// Freezes, inside a write's transaction, every account the holder holds
// that is not frozen yet; a frozen account never thaws
// (`account.stays_frozen`). The holder's accounts are loaded, evolved
// frozen and judged by `account.freezes`' rules, none left unfrozen, then
// frozen only where each is still unfrozen, still the holder's and still
// in the circle it was loaded in, its version; an append over an account
// another write froze, handed to another holder or moved since is
// refused. Returns the codes frozen and the accounts loaded.
async function freezes(tx: Db, op: Op, holder: string, open: Open): Promise<{ codes: string[]; held: Held[] }> {
  const books = open(tx)
  const { accounts: held, by } = await books.loadChart(holder)
  const unfrozen = held.filter((a) => !a.frozen).sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  const codes = unfrozen.map((a) => a.code)
  const next = evolved(loaded({ accounts: held }), op, { holder, accounts: codes }, by)
  const circles = [...new Set(held.map((a) => a.circle))].sort()
  judged<Freezing>(op, { holder, unfrozen: [...next.accounts.values()].filter((a) => !a.frozen).length, circles: circles.join(', ') || null, circle: circles[0] ?? null })
  if ((await books.appendFrozen(holder, unfrozen)) !== codes.length) {
    throw refusal('the holder\'s accounts moved on since they were read')
  }
  return { codes, held }
}

// The freeze a graft composes inside its own write, as an exclusion's.
export async function freezing(tx: Db, holder: string, open: Open): Promise<string[]> {
  return (await freezes(tx, 'account:account:freeze', holder, open)).codes
}

// The freeze as a write of its own. `account.freezes` checks it froze
// every account the holder holds, and that they are of one circle, the
// circle the payload names; that the holder left is the
// account-membership graft's guard. The payload names the circle of the
// accounts it froze, read from them, which the guards read: where they
// span several, the first, and `account.freezes` refuses it, naming them.
// A holder who holds no account is refused before; one whose accounts
// are all frozen already, by `account.freezes`, as naming other accounts
// than those they hold.
const frozen = (op: Op, input: Freeze, open: Open): Pick<Write<Frozen>, 'state' | 'payload'> => ({
  state: async (tx: Db) => {
    const { codes, held } = await freezes(tx, op, input.holder, open)
    const [circle] = [...new Set(held.map((a) => a.circle))].sort()
    if (!circle) {
      throw refusal('the holder holds no account to freeze')
    }
    return { holder: input.holder, accounts: codes, circle }
  },
  payload: (v) => ({ ...v, ...(input.motion ? { motion: input.motion } : {}) }),
})

// The freeze citing the motion that excluded the holder, which a passed
// motion carries after the exclusion; that the motion passed is
// the motion feat's guard, `motion.carried`.
const excluded = (input: Freeze, open: Open): Write<Frozen> => ({
  op: 'account:account:freeze',
  request: input,
  ...frozen('account:account:freeze', input, open),
})

export function freeze(items: readonly Freeze[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Frozen>> {
  const op = 'account:account:freeze'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => excluded(i, open)))
}

// The same freeze as the holder's own, once they withdrew by their right,
// citing no motion; that they are the actor is `account.owns`.
const withdrawn = (input: { holder: string }, open: Open): Write<Frozen> => ({
  op: 'account:own:freeze',
  request: { holder: input.holder },
  ...frozen('account:own:freeze', { holder: input.holder }, open),
})

export function freezeOwn(items: readonly { holder: string }[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Frozen>> {
  const op = 'account:own:freeze'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => withdrawn(i, open)))
}
