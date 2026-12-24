import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { marked } from '../../shared/models/evolve.ts'
import type { Found, Founded, FoundedPolicy, FoundTerms } from '../../shared/models/index.ts'
import type { Offered, Open } from '../ports/index.ts'

const op = 'policy:policy:found' satisfies keyof typeof actions

// Policy's part of a coop's founding: its first policies, each as the
// founding motion's action carries it, by the action's number there, of
// its kind, worded, friendly and protected as the action holds them, the
// founders' terms as they kept or edited them, applying from the verdict
// date, as an adoption adopts what its action carries; one taking a
// default of the coop's legal form takes it as it reads on that day, in
// the form's order, and the procedure the root decides by is among them.
// Load: the log's length, a log holding an entry refused, since a
// founding is its first; then the form's defaults in its order. Decide:
// each action's number after the one before it; each default taken one
// of the form, taken once, after the one before it in the form's order,
// and read as the register reads it (`policy.takes_flaw`), naming the
// default; and a procedure policy among them marking the root's
// procedure. Append: each adopted by `policy.adopt`, which refuses what
// it refuses, its id and hash read back as the entry will carry them
// under `policies`. The founding's write runs its state and logs its
// payload inside its own, as an application runs the motion feat's
// proposal; settled as a write of its own, `policy.founds` refuses it,
// whatever the log holds.
export const founding = (input: Found, open: Open): Write<Founded> => ({
  op,
  request: input,
  state: async (tx) => {
    const register = open(tx)
    const logged = await register.logged()
    if (logged > 0) {
      throw refusal(`the first policies come in with the founding, the log's first entry; the log holds ${logged} already`, 'Found the coop on an empty log.')
    }
    if (input.defaults.length === 0) {
      throw refusal('a coop is founded with its first policies, and this founding adopts none', `Take the defaults of ${input.form}.`)
    }
    const offered = await register.offered(input.form)
    if (offered.length === 0) {
      throw refusal(`the founding names ${input.form}, which no legal form cella offers defaults of`, 'Found it as a form cella offers.')
    }
    let before: FoundTerms | undefined
    let last: Offered | undefined
    for (const [i, p] of input.defaults.entries()) {
      if (!Number.isInteger(p.n) || p.n < 1 || (before && p.n <= before.n)) {
        throw refusal(`policy ${i + 1} is adopted by action ${p.n} of ${input.motion}, not after ${before?.n ?? 0}, the one before it`, 'Number each policy by its action, in order.')
      }
      before = p
      if (p.takes === undefined) {
        continue
      }
      const d = offered.find((o) => o.id === p.takes)
      if (!d) {
        throw refusal(`${p.takes} is no default of ${input.form}, the form founded, so no first policy takes it`, `Take a default of ${input.form}, or take none.`)
      }
      const first = input.defaults.findIndex((o) => o.takes === p.takes)
      if (first !== i) {
        throw refusal(`policies ${first + 1} and ${i + 1} both take ${p.takes}`, 'Take each default once.')
      }
      if (last && d.n < last.n) {
        throw refusal(`${p.takes} comes before ${last.id} in the order of ${input.form}: the founding adopts the defaults it takes in the form's order`, `Take the defaults of ${input.form} in its order.`)
      }
      const flaw = await register.flaw(p.takes, p)
      if (flaw) {
        throw refusal(`action ${p.n} of ${input.motion} takes ${p.takes}, and does not read as it: ${flaw}`, `Word and protect it as ${p.takes} reads, or take no default.`)
      }
      last = d
    }
    const makes = input.defaults.some((p) => p.kind === 'procedure' && marked(`${input.motion}/${p.n}`, p.legal, () => null).some((v) => v.name === 'procedure' && JSON.parse(v.value) === input.procedure))
    if (!makes) {
      throw refusal(`the root, ${input.circle}, decides by ${input.procedure}, which none of the founding's policies makes`, `Adopt the procedure ${input.procedure}, as a default of ${input.form} makes it.`)
    }
    const today = await register.today()
    const policies: FoundedPolicy[] = []
    for (const p of input.defaults) {
      const terms = { circle: input.circle, kind: p.kind, legal: p.legal, friendly: p.friendly, motion: input.motion, n: p.n, applies: today, protected: p.protected, takes: p.takes ?? null }
      const { id, hash } = await register.adopt(terms)
      policies.push({ policy: id, ...terms, hash })
    }
    return { policies }
  },
  payload: (v) => ({ policies: v.policies }),
})

// Founds the first policies, a call of one, all or nothing as its label
// declares: the founding is one.
export function found(items: readonly Found[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Founded>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => founding(i, open)))
}
