import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { empty, founding as founded, versions, type Evolved } from '../../shared/models/evolve.ts'
import { stances, type Ballot, type Found, type Founded, type Method } from '../../shared/models/motion.ts'
import type { Open } from '../ports/index.ts'
import { evolved, moved, pending } from './evolved.ts'

const op = 'motion:motion:found' satisfies keyof typeof actions

// Motion's part of a coop's founding: the root's founding motion,
// numbered the year's next under the lock on the numbering, proposed as
// the root by the founder named on the verdict date, its deadline that
// day, by the procedure the root decides by with that procedure's ballot,
// and its actions; each founder's stance on it, by a receipt before the
// write's own, in the founders' order; and its close at the write's own
// receipt, its cutoff, so every stance counts. Load: the log's length, a
// log holding an entry refused, since a founding is its first; then the
// number and the procedure, one the coop has none of refused. Evolve: the
// motion, its stances and its close, as the entry will carry them, a
// stance its procedure's method does not count refused. Append: the
// motion and its actions, its roll fixed (`motion.fix`), a stance by
// someone off it refused before any is written; each stance, the close
// and its roll counted (`motion.count`); then the procedure and the
// electorate of each policy the register holds as adopted by it, as an
// adoption copies them (`motion.procedure_from`, `motion.elect`). The
// founding's write runs its state and logs its payload inside its own,
// as an application runs this feat's proposal; settled as a write of its
// own, `motion.founds` refuses it, whatever the log holds. The title and the
// text are the proposer's words, and a stance on a secret ballot the
// founder's: the log commits to them.
export const founding = (input: Found, open: Open): Write<Founded> => {
  let ballot: Ballot = 'open'
  return {
    op,
    request: input,
    state: async (tx) => {
      if (input.stances.length === 0) {
        throw refusal('a founding motion is decided by its founders, and this one carries no stance', 'Give each founder\'s stance on it.')
      }
      for (const [i, s] of input.stances.entries()) {
        const first = input.stances.findIndex((o) => o.member === s.member)
        if (first !== i) {
          throw refusal(`stances ${first + 1} and ${i + 1} are one founder's, given twice`, 'Give each founder\'s stance once.')
        }
      }
      const motions = open(tx)
      const logged = await motions.logged()
      if (logged > 0) {
        throw refusal(`the founding motion comes in with the founding, the log's first entry; the log holds ${logged} already`, 'Found the coop on an empty log.')
      }
      await motions.lock()
      const { motion, procedure, by } = await motions.number(input.procedure)
      if (!procedure) {
        throw refusal(`the founding motion is decided by ${input.procedure}, which is no procedure of the coop's`, 'Found it by the procedure its root decides by.')
      }
      const counted = stances[procedure.method as Method]
      for (const [i, s] of input.stances.entries()) {
        if (!counted.includes(s.stance)) {
          throw refusal(`stance ${i + 1} is ${s.stance}, which ${input.procedure} does not count`, `Give one of ${counted.join(', ')}.`)
        }
      }
      ballot = procedure.ballot
      const secret = ballot === 'secret'
      const { receipt: cutoff } = await motions.reading()
      const given = input.stances.map((s, i) => ({ ...s, receipt: cutoff - (input.stances.length - i) }))
      const payload = {
        motion, circle: input.circle, author: input.circle, procedure: input.procedure, ballot, deadline: by.today,
        title: pending, body: pending, actions: input.actions, proposer: input.proposer,
        votes: given.map((s) => ({ ...s, stance: secret ? pending : s.stance })), cutoff, policies: [],
      }
      const loaded: Evolved = { ...empty(), procedures: new Map([[input.procedure, procedure.method]]) }
      const entry = { n: 0, op, actor: by.actor, date: by.today, payload, v: versions }
      const next = founded(entry).reduce(evolved, loaded)
      const m = next.motions.get(motion)!
      if (!(await motions.propose({ ...m, closed: null, cutoff: null }, { title: input.title, body: input.body }))) {
        throw refusal(`${motion} was taken since it was read`)
      }
      for (const a of [...next.actions.values()]) {
        await motions.act(motion, a.n, a.kind, a.args, a.option)
      }
      await motions.fix(motion)
      const roll = new Set(await motions.roll(motion))
      for (const [i, s] of given.entries()) {
        if (!roll.has(s.member)) {
          throw refusal(`stance ${i + 1} is given by no one on the roll of ${motion}, those ${input.procedure} calls in ${input.circle} on ${by.today}`, `Seat each founder in ${input.circle} before they decide.`)
        }
      }
      for (const s of given) {
        if (!(await motions.vote(next.votes.get(s.receipt)!, s.stance))) {
          throw moved(motion)
        }
      }
      if (!(await motions.close(m))) {
        throw moved(motion)
      }
      await motions.count(motion)
      const policies = await motions.adopted(motion)
      for (const { policy } of policies) {
        await motions.procedure(policy)
        await motions.elect(policy)
      }
      return { motion, ballot, closed: by.today, stances: given, cutoff, policies }
    },
    payload: (v) => ({
      motion: v.motion,
      circle: input.circle,
      author: input.circle,
      procedure: input.procedure,
      ballot: v.ballot,
      deadline: v.closed,
      title: personal('motion.motion.title', input.proposer, input.title),
      body: personal('motion.motion.body', input.proposer, input.body),
      actions: input.actions,
      proposer: input.proposer,
      votes: v.stances.map((s) => ({ ...s, stance: ballot === 'secret' ? personal('motion.vote.stance', s.member, s.stance) : s.stance })),
      cutoff: v.cutoff,
      policies: v.policies,
    }),
  }
}

// Founds the founding motion, a call of one, all or nothing as its label
// declares: the founding is one.
export function found(items: readonly Found[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Founded>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => founding(i, open)))
}
