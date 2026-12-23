import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { kinds, type Draft, type Drafted } from '../../shared/models/distribution.ts'
import type { Loaded, Open } from '../ports/index.ts'
import { appended, decided, holding, stays } from './distribution.ts'

const op = 'returns:distribution:draft' satisfies keyof typeof actions

// Drafts a year's split, or drafts it again while it is not approved:
// loaded by its year as its reader, before the write's transaction, one
// they cannot read loading as none, one approved or distributed refused
// on what it loaded;
// evolved by the draft, under the id and in the currency it was first
// drafted with, a draft naming another refused, its shares split from
// the surplus to the cent as `cella.allocate` splits it; judged by
// returns' rules; and appended only where its dates, surplus and shares
// are still as loaded, its shares replaced by evolve's. The append sets
// the basis of the terms governing the year, which evolve leaves out.
// The guards decide again: `returns.drafts` that the year has adopted
// terms and the shares make the whole surplus; the law's floors are
// judged when the assembly approves it. It reaches the database only
// through the Returns port.
// The payload names the distribution's circle, as its row holds it,
// which the guards read. Each is one item's write, which `draft` calls.
const drafting = (input: Draft, open: Open): Write<Drafted, Loaded | null> => ({
  op,
  request: input,
  load: (db) => open(db).load({ year: input.year }),
  state: async (tx, _, held) => {
    const port = open(tx)
    const { base, by } = await port.by()
    if (held) {
      stays(held.distribution)
    }
    const below = kinds.find((k) => input[k] < 0)
    if (below) {
      throw refusal(`${input.year}'s ${below} share is below nothing`)
    }
    const id = held?.distribution.id ?? String(input.year)
    if (held && input.currency != null && input.currency !== held.distribution.currency) {
      throw refusal(`${input.year} was drafted in ${held.distribution.currency}, and this draft is in ${input.currency}`, `draft it in ${held.distribution.currency}`)
    }
    const currency = held?.distribution.currency ?? input.currency ?? base
    const next = decided(op, holding(held), { ...input, distribution: id, currency }, id, base, by)
    const circle = await appended(port, next, id, held, true)
    return { ...input, distribution: id, currency, circle }
  },
  payload: (v) => ({ ...v }),
})

// Drafts years' splits, a call of drafts, each standing alone.
export async function draft(items: readonly Draft[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Drafted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => drafting(i, open)))
}
