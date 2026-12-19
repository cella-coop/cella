// The graft's write, its reaction, its reads and its slice, which the
// shell mounts: on a motion's page, the proposals it weighs and one more
// a choice weighs among them; on the New motion form, the proposals a motion may
// adopt; on the proposals, each one's stage and the motion weighing it,
// and on a proposal's page the motions that weighed it; and, once a
// passing motion closes, the proposal it adopts adopted.
import { command, type Form, type FormFields, type Slice } from '@cella/org-db'
import { adopted, carried, cast, consider, stanced } from './writes.ts'
import { methods } from '../drivers/pg/choice.ts'
import { offered, onMotion, onProposal, stages } from '../drivers/pg/considered.ts'
import type { Ballot } from '../../shared/models/ballot.ts'
import type { Consider } from '../../shared/models/consideration.ts'

export { adopted, carried, cast, choose, consider, stanced } from './writes.ts'
export { offered, onMotion, onProposal, weighed } from '../drivers/pg/considered.ts'

// A proposal for a motion to weigh, by its revision, `p-3@2`, as the
// motion page's picker sends it.
const considered = { revision: { kind: 'text', required: true } } as const satisfies FormFields

export function considering(form: Form, motion: string): Consider {
  const revision = form.get('revision')
  const m = revision.match(/^(p-\d+)@(\d+)$/)
  if (!m) {
    throw new Error('choose a proposal for the motion to weigh')
  }
  return { motion, proposal: m[1], revision: Number(m[2]) }
}

// A ballot as the Ballot panel sends it, as the acting member: the one
// option chosen, those approved, or each option by name beside its mark,
// an option left blank left out.
const balloted = { option: { kind: 'texts' }, mark: { kind: 'texts' }, choose: { kind: 'text' }, approve: { kind: 'texts' } } as const satisfies FormFields

export function balloting(form: Form, motion: string, member: string): Ballot {
  const options = form.all('option')
  const given = form.all('mark')
  const marks: Record<string, number> = {}
  if (form.get('choose')) {
    marks[form.get('choose')] = 1
  }
  for (const o of form.all('approve')) {
    marks[o] = 1
  }
  options.forEach((o, i) => {
    const m = (given[i] ?? '').trim()
    if (m !== '') {
      marks[o] = Number(m)
    }
  })
  return { motion, member, marks }
}

export const slice: Slice = {
  name: 'motion-proposal',
  // Its public ops, which motion's guards judge through its helpers, and
  // whose requests only expand (tools/public.mjs).
  public: ['motion-proposal:ballot:cast', 'motion-proposal:choices:adopt'],
  extends: {
    motions: {
      about: async (db) => ({ proposals: await offered(db), methods: await methods(db) }),
      item: (db, motion) => onMotion(db, motion),
      actions: {
        consider: command('motion-proposal:proposal:consider', (form, id) => considering(form, id ?? ''), consider, considered),
        cast: command('motion-proposal:ballot:cast', (form, id, deps) => balloting(form, id ?? '', deps.actor), cast, balloted),
      },
    },
    proposals: {
      list: stages,
      item: (db, proposal) => onProposal(db, proposal),
    },
  },
  on: {
    'motion:motion:close': carried,
    'motion-proposal:ballot:cast': stanced,
    'motion:policy:adopt': adopted,
  },
}
