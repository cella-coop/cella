import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import type { Adopting } from '../../shared/models/rules.ts'
import type { Adopt, Adopted } from '../../shared/models/terms.ts'
import type { Open } from '../ports/index.ts'
import { evolved, judged, loaded } from './books.ts'

const op = 'account:terms:adopt' satisfies keyof typeof actions

// Copies the capital rule a passed motion adopted into the terms its
// values make, citing the motion: account-motion carries it once the
// adoption settles. The terms copied from the rule and what of it they
// copy are loaded, the terms evolved adopted the day the rule was and
// judged by `account.adopts`' rules, adopted on the verdict date and
// repaying an exit within five years, then copied by
// `account.terms_from`, which reads the values evolve leaves out; a rule
// copied already is refused at the load, in `account.terms_from`'s
// words. The guards still decide: `account.adopts` that the terms are
// what the rule marks, the account-motion graft's that the motion adopted
// the rule, and membership-motion's that it passed. Adopted terms never
// change.
const adopting = (input: Adopt, open: Open): Write<Adopted> => ({
  op,
  request: input,
  state: async (tx) => {
    const books = open(tx)
    const { terms: copied, rule, by } = await books.loadRule(input.policy)
    if (copied) {
      throw refusal(`${input.policy} are copied into terms already`)
    }
    const made = rule ? input.policy.replaceAll('/', '-') : ''
    const next = evolved(loaded({}), op, { policy: input.policy, terms: made, adopted: rule?.adopted ?? '' }, by)
    const t = next.terms.get(made)
    judged<Adopting>(op, {
      policy: input.policy,
      id: t?.id ?? null,
      terms: made || null,
      adopted: t ? day(t.adopted) : null,
      span: rule?.span ?? null,
      today: day(by.today),
    })
    const terms = await books.appendTerms(input.policy)
    if (terms !== made) {
      throw refusal(`${input.policy} makes ${terms || 'no terms'}, where ${made || 'none'} were read`)
    }
    return { ...input, terms, adopted: t?.adopted ?? '' }
  },
  payload: (v) => ({ ...v }),
})

// Adopts rules into terms, a call of adoptions, whole or not.
export async function adoptTerms(items: readonly Adopt[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Adopted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => adopting(i, open)))
}
