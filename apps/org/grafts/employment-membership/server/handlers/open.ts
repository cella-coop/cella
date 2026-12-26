import { atomic, call, done, refusal, single, type Called, type Db, type Deps, type Done, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Open, Opened } from '../../shared/models/path.ts'
import { rules } from '../../shared/models/rules.ts'
import type { OpenCandidacies } from '../ports/index.ts'

const op = 'employment-membership:candidacy:open' satisfies keyof typeof actions

const when = (v: string | null) => (v === null ? null : day(v))

// A candidacy naming no worker yet, refused in the handler's words.
const none = () => refusal('the candidacy names no worker yet: a candidacy runs from a hire', 'name a worker the org has hired')

// The worker as their reader loads them, before the write's transaction:
// none, or one they cannot read, refused in the same words, so a refusal
// never tells that a worker exists. Whether their hire has begun is read
// inside, on the verdict date.
const loading = (worker: string, reach: OpenCandidacies) => async (db: Db): Promise<void> => {
  if (!(await reach(db).reads(worker))) {
    throw none()
  }
}

// One worker's own candidacy, opened on the verdict date, the day they
// applied: the worker, their membership and their candidacy loaded, one
// for someone not yet working, or no worker at all, or one the actor
// cannot read, refused before anything is written in the handler's
// words, and a second as the
// candidacy's key would refuse it; the command read as its domain event,
// `opened`, by the actor on the verdict date, their probation from their
// hire to the day before and the shares they will subscribe, and evolved
// on the candidacy loaded; judged by employment-membership's rules over
// the candidacy evolve leaves, in the rule's words, so one for a member,
// or for one who has not applied that day, is refused; and appended.
// `employment_membership.opens` judges it again as the notary settles
// it, the authority, and core's guard on the power holds it to the
// actor's own, as the op registers whose record it concerns. It names the worker's circle,
// which the guards read. It reaches the database only through the
// Candidacies port, which `reach` opens on the reader's connection for
// its load and on the write's transaction for the rest; the api hands it
// the pg driver.
export const opening = (input: Open, reach: OpenCandidacies): Write<Opened & { circle: string }> => ({
  op,
  request: input,
  load: loading(input.worker, reach),
  state: async (tx) => {
    const candidacies = reach(tx)
    const { worker: w, member: m, candidacy: was, by } = await candidacies.load(input.worker)
    if (!w || w.start >= by.today) {
      throw none()
    }
    if (was) {
      throw refusal(`the candidate's candidacy opened on ${was.opened}: a worker has one`)
    }
    const payload = { worker: input.worker, from: w.start, to: by.eve, shares: input.shares }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })!
    const next = evolve(new Map(), e).get(input.worker)!
    const state = {
      worker: input.worker,
      employee: w.address,
      start: day(w.start),
      status: m?.status ?? null,
      applied: when(m?.applied ?? null),
      candidacy: next.worker,
      opened: day(next.opened),
      from: day(next.from),
      to: day(next.to),
      shares: next.shares,
      askedFrom: day(payload.from),
      askedTo: day(payload.to),
      asked: payload.shares,
      actor: by.actor,
      today: day(by.today),
      eve: day(by.eve),
    }
    const refused = decide(rules, op, state)
    if (refused) {
      const { reason, fix } = words(refused, state)
      throw refusal(reason, fix)
    }
    await candidacies.append(next)
    return { ...next, circle: w.circle }
  },
  payload: (v) => ({ ...v }),
})

// Opens candidacies, each item alone, as its label declares.
export async function open(items: readonly Open[], deps: Deps, reach: OpenCandidacies, o: { atomic?: boolean } = {}): Promise<Called<Opened & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => opening(i, reach)))
}

// What follows an application: the applicant's candidacy, opened by
// `open` as their own write, a call of one, signed by them by the same
// right, pledging the shares their application did.
export async function opened(request: unknown, deps: Deps, reach: OpenCandidacies): Promise<Done[]> {
  const { member, shares } = request as { member: string; shares: number }
  const input = { worker: member, shares }
  return [done(op, await single(open, reach)(input, deps))]
}
