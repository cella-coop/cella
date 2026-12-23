import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day } from '@cella/org-models'
import { attaching, committed } from '@cella/org-blob/api'
import { actions } from '../../shared/models/commands.ts'
import { empty } from '../../shared/models/evolve.ts'
import type { Offer, Propose, Proposed } from '../../shared/models/motion.ts'
import { motionRef, socket } from '../../shared/models/motion.ts'
import { balloted, proposes } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { decided, evolved, happened, pending } from './evolved.ts'

const op = 'motion:motion:propose' satisfies keyof typeof actions

// An option as its entry logs it, but its text and its file: the Ref it
// links, the version it pins and that version's hash, flat.
const linked = (o: Offer) => ({ link: o.link?.ref ?? null, version: o.link?.version ?? null, hash: o.link?.hash ?? null })

// The actions each option carries, by number, as the entry logs them:
// none named twice, nor one the proposal does not hold.
function owned(input: Propose): number[][] {
  const seen = new Set<number>()
  return (input.options ?? []).map((o, i) =>
    (o.actions ?? []).map((n) => {
      if (seen.has(n) || !(Number.isInteger(n) && n >= 1 && n <= input.actions.length)) {
        throw refusal(`option ${i + 1} carries action ${n}, which ${seen.has(n) ? 'another option carries' : 'the proposal does not hold'}`, 'Give each action to one option at most.')
      }
      seen.add(n)
      return n
    }),
  )
}

// Proposes a motion on the verdict date with the options it offers and the
// actions it decides, numbered the year's next (`m-2026-013`) under a lock
// on the numbering, so two proposals at once take two numbers, as its
// author: the role the proposal names, which `motion.authored` holds its
// proposer to holding that day, or else its circle. Its proposer is the
// person the write is for. Its procedure is the one the write gives it,
// which the graft knowing its requirements fixes, or consent; its method
// is its procedure's, and its ballot the one the proposal names or else
// the procedure's. The number and the procedure loaded, evolve makes the
// motion, its options and its actions from none, refusing an action of
// an option the motion lacks, or of none in a motion of two or more;
// `proposes`' and `balloted`'s rules judge it, and the append inserts
// it; each file an option carries is stored and attached to the motion
// by blob's `attaching`, of class profile about its proposer, before the
// option naming it; its roll is fixed in the same write, those its
// procedure calls (`motion.fix`, which `motion.fixed` checks). The graft
// registering each action's kind checks the action, and the actor must
// sit in the circle (`motion.sits`). A graft that does more in the same
// write, as membership-motion fixes the procedure, runs this state
// inside its own. The title, the text and each option's are the
// proposer's words: the log commits to them and the vault keeps them. It
// reaches the database only through the Motions port, which `open` opens
// on the write's transaction.
export function proposing(input: Propose, open: Open): Write<Proposed> {
  const procedure = input.procedure ?? 'consent'
  const offered = input.options ?? []
  let proposer = ''
  let attached: (Record<string, unknown> | null)[] = []
  let carried: number[][] = []
  return {
    op,
    request: input,
    state: async (tx) => {
      const motions = open(tx)
      await motions.lock()
      const { motion, procedure: found, by } = await motions.number(procedure)
      if (!found) {
        throw new Error(`a motion is taken by a procedure of the coop’s, not “${procedure}”`)
      }
      proposer = by.actor
      const ballot = input.ballot ?? found.ballot
      const loaded = { ...empty(), procedures: new Map([[procedure, found.method]]) }
      carried = owned(input)
      const options = offered.map((o, i) => ({ text: pending, ...linked(o), attached: o.file ? {} : null, actions: carried[i] }))
      const e = happened(
        op,
        { motion, circle: input.circle, author: input.author ?? null, procedure, ballot, deadline: input.deadline, title: pending, body: pending, offered: options, actions: input.actions },
        by,
      )
      const next = evolved(loaded, e)
      const m = next.motions.get(motion)!
      if (!/^\d{4}-\d{2}-\d{2}$/.test(m.deadline)) {
        throw refusal(`${motion}'s deadline is written YYYY-MM-DD, not ${input.deadline}`)
      }
      if (offered.some((o) => !o.text.trim() || /\n/.test(o.text))) {
        throw refusal(`an option of ${motion} is no one line`, 'Write each option as one line of text.')
      }
      const made = [...next.actions.values()]
      const today = day(by.today)
      decided(proposes, op, { which: m.id, id: m.id, proposed: day(m.proposed), closed: null, deadline: day(m.deadline), actions: made, named: input.actions.length, today })
      decided(balloted, op, { id: m.id, ballot: m.ballot, named: ballot })
      if (!(await motions.propose(m, { title: input.title, body: input.body }, input.template))) {
        throw refusal(`${motion} was taken since it was read`)
      }
      attached = []
      for (const [i, o] of offered.entries()) {
        const row = next.options.get(`${motion}/${i + 1}`)!
        if (o.file) {
          const file = { class: socket.class, subject: proposer, name: o.file.name, type: o.file.type, bytes: new Uint8Array(Buffer.from(o.file.bytes, 'base64')) }
          const a = await attaching(tx, motionRef(motion), m.circle, file, proposer)
          attached.push(committed(a, o.file.name))
          await motions.offer({ ...row, attachment: a.attachment }, o.text)
        } else {
          attached.push(null)
          await motions.offer(row, o.text)
        }
      }
      for (const a of made) {
        await motions.act(motion, a.n, a.kind, a.args, a.option)
      }
      await motions.fix(motion)
      return { motion, proposed: m.proposed, ballot: m.ballot as Proposed['ballot'], author: m.author }
    },
    payload: (v) => {
      const links = [...new Set(offered.flatMap((o) => (o.link ? [o.link.ref] : [])))]
      return {
        motion: v.motion,
        circle: input.circle,
        author: v.author,
        procedure,
        ballot: v.ballot,
        deadline: input.deadline,
        title: personal('motion.motion.title', proposer, input.title),
        body: personal('motion.motion.body', proposer, input.body),
        ...(offered.length
          ? { offered: offered.map((o, i) => ({ text: personal('motion.option.text', proposer, o.text), ...linked(o), attached: attached[i] ?? null, actions: carried[i] })) }
          : {}),
        actions: input.actions,
        ...(input.template ? { template: input.template } : {}),
        ...(links.length ? { refs: [{ from: motionRef(v.motion), role: 'options', to: links }] } : {}),
      }
    },
  }
}

// Proposes motions, a call of them whole or not, each taking the next
// number.
export async function propose(items: readonly Propose[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Proposed>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => proposing(i, open)))
}
