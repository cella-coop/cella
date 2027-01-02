import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, reading as kept, versions } from '../../shared/models/evolve.ts'
import type { Marked, Read } from '../../shared/models/reading.ts'
import { known, rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'document-membership:version:read' satisfies keyof typeof actions

// A version not there, refused in `document_membership.reads`' words.
const none = (version: string) => {
  const { reason, fix } = words(known, { named: version })
  return refusal(reason, fix)
}

// The version as its reader loads it, before the write's transaction:
// one not there, or one they cannot read, refused in the same words, so a
// refusal never tells that a version exists.
const loading = (version: string, open: Open) => async (db: Db): Promise<void> => {
  if (!(await open(db).reads(version))) {
    throw none(version)
  }
}

// One version marked read by the member, on the verdict date: the
// version, its circle and the member's reading of it loaded, a version
// not there refused in the guard's words as it loads, before anything is
// written, as is one the actor cannot read; the
// command read as its domain event, `read`, by the actor on the verdict
// date, and evolved on the reading loaded, one marked already keeping
// its first day; judged by document-membership's rules over the reading
// evolve leaves, in the rule's words; and appended.
// `document_membership.reads` judges it again as the notary settles it,
// the authority, and core's guard on the power holds it to the actor's
// own, as the op registers whose record it concerns. The payload names the version's
// circle, which the guards read.
export const reading = (input: Read, open: Open): Write<Marked & { circle: string }> => ({
  op,
  request: input,
  load: loading(input.version, open),
  state: async (tx) => {
    const port = open(tx)
    const { circle, read: was, by } = await port.load(input.version, input.member)
    if (!circle) {
      throw none(input.version)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { ...input }, v: versions })!
    const next = evolve(new Map(was ? [[kept(was), was]] : []), e).get(kept(input))!
    const state = { member: input.member, named: input.version, version: input.version, read: day(next.read), actor: by.actor, today: day(by.today) }
    const refused = decide(rules, op, state)
    if (refused) {
      const { reason, fix } = words(refused, state)
      throw refusal(reason, fix)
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
