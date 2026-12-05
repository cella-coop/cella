import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import * as register from '@cella/org-policy'
import type { actions } from '../../shared/models/actions.ts'
import type { Adopt, Adopted, End, Ended } from '../../shared/models/motion.ts'
import type { Open } from '../ports/index.ts'

// The adoption of the policy a passed motion carries, as a write a graft
// may extend in its transaction, as the motion feat does with the mandate a
// mandate policy grants: the register keeps it in the motion's circle with
// its wordings and its values, from the day the action names, or the
// verdict date, whichever is later, and its entry commits to the hash of
// its wordings, protected by the procedure it names, if any, taking the
// default it names, if any; a procedure policy makes its procedure.
// `motion.adopts` holds it to what the motion carries; that the motion
// passed is the guard of the graft that counts its roll. It reaches the
// database only through the Motions port, which `open` opens on the
// write's transaction, and the register's own writes.
export function adopting(input: Adopt, open: Open): Write<Adopted> {
  return {
    op: 'motion:policy:adopt',
    request: input,
    state: async (tx) => {
      const motions = open(tx)
      const found = await motions.carried(input.motion, input.n)
      if (!found) {
        return { policy: '', motion: input.motion, n: input.n, applies: '', hash: '' }
      }
      const { args, today } = found
      const applies = args.from && args.from > today ? args.from : today
      // A policy another motion replaced while this one was open is not
      // the register's to replace again: the write adopts nothing, and
      // `motion.adopts` refuses it with the same SQL's reason.
      const flaw = await motions.replacing(found.circle, args.kind, args.replaces || null, applies, `${input.motion}/${input.n}`)
      if (flaw) {
        return { policy: '', motion: input.motion, n: input.n, applies, hash: '' }
      }
      const policy = await register.adopting(tx, {
        circle: found.circle,
        kind: args.kind as register.Kind,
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
      // A procedure policy's values are the procedure a motion is counted
      // by: copied into the feat's own row in this verdict.
      await motions.procedure(policy)
      const hash = await motions.hash(policy)
      return { policy, motion: input.motion, n: input.n, applies, hash }
    },
    payload: (v) => ({ ...v }),
  }
}

export async function adopt(input: Adopt, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['motion:policy:adopt'], Adopted>> {
  return write(deps, adopting(input, open))
}

// The end of the policy a passed motion's action `n` names, as a write a
// graft may extend, as the motion feat does with the mandate an ended
// mandate policy revokes: the register ends it on the verdict date, by
// that action. `motion.ends` holds it to what the motion carries.
export function ending(input: End, open: Open): Write<Ended> {
  return {
    op: 'motion:policy:end',
    request: input,
    state: async (tx) => {
      const policy = await open(tx).ended(input.motion, input.n)
      if (!policy) {
        return { policy: '', motion: input.motion, n: input.n, ends: '' }
      }
      const ends = await register.ending(tx, policy, input.motion, input.n)
      return { policy, motion: input.motion, n: input.n, ends }
    },
    payload: (v) => ({ ...v }),
  }
}

export async function end(input: End, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['motion:policy:end'], Ended>> {
  return write(deps, ending(input, open))
}
