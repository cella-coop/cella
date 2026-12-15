import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide } from '@cella/org-models'
import { actions } from '../../shared/models/actions.ts'
import { event, evolve, reading as kept, versions } from '../../shared/models/evolve.ts'
import type { Marked, Read } from '../../shared/models/reading.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'document-membership:version:read' satisfies keyof typeof actions

// One version marked read by the member, on the verdict date: the
// version, its circle and the member's reading of it loaded, a version
// not there refused in the guard's words before anything is written; the
// command read as its domain event, `read`, by the actor on the verdict
// date, and evolved on the reading loaded, one marked already keeping
// its first day; judged by document-membership's rules over the reading
// evolve leaves, in the rule's words, so anyone's but the actor's own is
// refused; and appended. `document_membership.reads` judges it again as
// the notary settles it, the authority. The payload names the version's
// circle, which the guards read.
export const reading = (input: Read, open: Open): Write<Marked & { circle: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const { circle, read: was, by } = await port.load(input.version, input.member)
    if (!circle) {
      throw refusal(`no version ${input.version}`, 'name a version the coop adopted')
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { ...input }, v: versions })!
    const next = evolve(new Map(was ? [[kept(was), was]] : []), e).get(kept(input))!
    const refused = decide(rules, op, { member: input.member, version: input.version, read: day(next.read), actor: by.actor, today: day(by.today) })
    if (refused) {
      throw refusal(refused.refuse.reason, refused.refuse.fix)
    }
    await port.append(next)
    return { ...input, read: next.read, circle }
  },
  payload: (v) => ({ ...v }),
})

// Marks versions read, each item alone, as its label declares.
export async function read(items: readonly Read[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Marked & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => reading(i, open)))
}
