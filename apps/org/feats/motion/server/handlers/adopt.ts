import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import type { Kind } from '@cella/org-policy'
import * as register from '@cella/org-policy/api'
import { actions } from '../../shared/models/commands.ts'
import { acted, empty, type Evolved } from '../../shared/models/evolve.ts'
import type { Adopt, Adopted, End, Ended } from '../../shared/models/motion.ts'
import type { Open } from '../ports/index.ts'
import { evolved, happened, reading } from './evolved.ts'

// The adoption of the policy a passed motion carries, as a write a graft
// may extend in its transaction, as the motion feat does with the mandate a
// mandate policy grants: the action read from the motion loaded, the
// register keeps it in the motion's circle with its wordings and its
// values, by its published write, from the day the action names, or the
// verdict date, whichever is later, and its entry commits to the hash of
// its wordings, protected by the procedure it names, if any, taking the
// default it names, if any; evolve then adopts it on the motion loaded,
// and a procedure policy's values are copied into the procedure it makes.
// `motion.adopts` holds it to what the motion carries; that the motion
// passed is the guard of the graft that counts its roll. It reaches the
// database only through the Motions port, which `open` opens on the
// reader's connection for its load and on the write's transaction for
// the rest, and the register's own writes. A motion its reader cannot
// read loads as none, as one not there: the write adopts nothing, and
// `motion.adopts` refuses it in the words it refuses that.
export function adopting(input: Adopt, open: Open): Write<Adopted, Evolved | null> {
  return {
    op: 'motion:policy:adopt',
    request: input,
    load: (db) => open(db).load(input.motion),
    state: async (tx, _, s) => {
      const motions = open(tx)
      const { state, by } = await reading(motions, s ?? empty())
      const action = state.actions.get(acted(input))
      if (!action || action.kind !== 'policy') {
        return { policy: '', motion: input.motion, n: input.n, applies: '', hash: '' }
      }
      const args = action.args as Record<string, string>
      const today = by.today
      const applies = args.from && args.from > today ? args.from : today
      // A policy another motion replaced while this one was open is not
      // the register's to replace again: the write adopts nothing, and
      // `motion.adopts` refuses it with the same SQL's reason.
      const flaw = await motions.replacing(action.circle, args.kind, args.replaces || null, applies, `${input.motion}/${input.n}`)
      if (flaw) {
        return { policy: '', motion: input.motion, n: input.n, applies, hash: '' }
      }
      const policy = await register.adopting(tx, {
        circle: action.circle,
        kind: args.kind as Kind,
        legal: args.wording,
        friendly: args.friendly ?? null,
        motion: input.motion,
        n: input.n,
        applies,
        until: args.until ?? null,
        replaces: args.replaces ?? null,
        protected: args.protected ?? null,
        takes: args.takes || null,
      })
      // Evolve adopts it on the motion loaded, which makes the procedure a
      // procedure policy marks; its values, the procedure a motion is
      // counted by, are copied into the feat's own row in this verdict.
      evolved(state, happened('motion:policy:adopt', { policy, motion: input.motion, n: input.n }, by))
      await motions.procedure(policy)
      await motions.elect(policy)
      const hash = await motions.hash(policy)
      return { policy, motion: input.motion, n: input.n, applies, hash }
    },
    payload: (v) => ({ ...v }),
  }
}

// Adopts the policies passed motions carry, a call of them whole or not.
export async function adopt(items: readonly Adopt[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Adopted>> {
  const op = 'motion:policy:adopt'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => adopting(i, open)))
}

// The end of the policy a passed motion's action `n` names, as a write a
// graft may extend, as the motion feat does with the mandate an ended
// mandate policy revokes: the action read from the motion loaded, the
// register ends it on the verdict date, by that action, through its
// published write. The motion is loaded as its reader reads it, before
// the write's transaction, one they cannot read as none, so the write
// ends nothing and `motion.ends` refuses it as it refuses one not there;
// it holds the write to what the motion carries.
export function ending(input: End, open: Open): Write<Ended, Evolved | null> {
  return {
    op: 'motion:policy:end',
    request: input,
    load: (db) => open(db).load(input.motion),
    state: async (tx, _, s) => {
      const action = s?.actions.get(acted(input))
      const policy = action?.kind === 'end' ? action.args.policy : null
      if (typeof policy !== 'string' || !policy) {
        return { policy: '', motion: input.motion, n: input.n, ends: '' }
      }
      const ends = await register.ending(tx, policy, input.motion, input.n)
      return { policy, motion: input.motion, n: input.n, ends }
    },
    payload: (v) => ({ ...v }),
  }
}

// Ends the policies passed motions name, a call of them whole or not.
export async function end(items: readonly End[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ended>> {
  const op = 'motion:policy:end'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => ending(i, open)))
}
