import { done, single, type Deps, type Done } from '@cella/org-db'
import { freeze, freezeOwn } from '@cella/org-account/api'
import type { Open } from '../ports/index.ts'

// What follows an exclusion: the member's capital accounts frozen, by the
// account feat's freeze, a write of its own signed by whoever signed the
// exclusion and citing the motion that excluded them. A member who holds
// no account is frozen nothing, and no write is made.
export async function frozen(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { member, motion } = request as { member: string; motion: string }
  if (!(await open(deps.db).unfrozen(member))) {
    return []
  }
  const input = { holder: member, motion }
  return [done('account:account:freeze', await single(freeze)(input, deps))]
}

// What follows a withdrawal: the same freeze as the member's own, signed
// by the member who withdrew, citing no motion.
export async function frozenOwn(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { member } = request as { member: string }
  if (!(await open(deps.db).unfrozen(member))) {
    return []
  }
  const input = { holder: member }
  return [done('account:own:freeze', await single(freezeOwn)(input, deps))]
}
