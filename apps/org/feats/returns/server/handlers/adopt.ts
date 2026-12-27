import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { empty, event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules, type Adopting } from '../../shared/models/rules.ts'
import type { Adopt, Adopted } from '../../shared/models/terms.ts'
import type { Open, Rule } from '../ports/index.ts'

const op = 'returns:terms:adopt' satisfies keyof typeof actions

// Copies the work share rule a passed motion adopted into the terms its
// values make, citing the motion: motion-returns carries it once the
// adoption settles. It loads, decides, evolves and appends
// (architecture/code.md, "Handlers"): the day the rule was adopted is loaded
// as its reader, before the write's transaction, one they cannot read
// loading as none, and the terms copied from it read in the transaction,
// a rule copied already refused there in `returns.terms_from`'s words; the adoption, read as the domain event
// its entry will be, evolves the terms adopted the day the rule was, and
// returns' rules judge them adopted on the verdict date; the append
// copies them by `returns.terms_from`, which reads the values evolve
// leaves out, and is refused where another write copied the rule since
// the load or where it makes other terms than evolve's. The guards still
// decide: `returns.copies` that the terms are what the rule marks,
// `returns.adopts` that they divide the whole work share and govern no
// year already approved, motion-returns's that the motion adopted the
// rule, and membership-motion's that it passed. Adopted terms never
// change. It reaches the database only through the Returns port. Each
// is one item's write, which `adopt` calls.
const adopting = (input: Adopt, open: Open): Write<Adopted, Rule | null> => ({
  op,
  request: input,
  load: (db) => open(db).loadRule(input.policy),
  state: async (tx, _, rule) => {
    const port = open(tx)
    const { terms: copied, by } = await port.copied(input.policy)
    if (copied) {
      throw refusal(`${input.policy} are copied into terms already`)
    }
    const made = rule ? input.policy.replaceAll('/', '-') : ''
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { policy: input.policy, terms: made, adopted: rule?.adopted ?? '' }, v: versions }, '')
    const t = evolve(empty(), e!).terms.get(made)
    const state: Adopting = {
      policy: input.policy,
      id: t?.id ?? null,
      adopted: t ? day(t.adopted) : null,
      terms: made || null,
      today: day(by.today),
      weighed: null,
      governs: null,
    }
    const refused = decide(rules, op, state)
    if (refused) {
      const { reason, fix } = words(refused, state)
      throw refusal(reason, fix)
    }
    const terms = await port.appendTerms(input.policy)
    if (terms !== made) {
      throw refusal(`${input.policy} makes ${terms || 'no terms'}, where ${made || 'none'} were read`)
    }
    return { ...input, terms, adopted: t?.adopted ?? '' }
  },
  payload: (v) => ({ ...v }),
})

// Copies rules into terms, a call of adoptions, whole or not: terms
// adopted together bind together.
export async function adopt(items: readonly Adopt[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Adopted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => adopting(i, open)))
}
