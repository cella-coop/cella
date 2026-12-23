// Closes a motion as the web shell does, with every slice's reactions,
// so its close carries out what it decides in its own transaction, each
// action an effect citing it; and answers what it carried. A motion's
// actions settle only so: one sent on its own, citing the motion, is
// refused by `motion.carried` (the motion feat's guards).

import assert from 'node:assert/strict'
import { close } from '@cella/org-graft-membership-motion/api'
import { done, type Deps, type Done } from '@cella/org-db'
import { reacting } from '../src/lib/server/slices.ts'

export async function closed(motion: string, deps: Deps): Promise<Done[]> {
  const out = await close({ motion }, reacting(deps))
  assert.equal(out.state, 'settled', out.state === 'refused' ? out.reason : '')
  return done('motion:motion:close', out).then
}
