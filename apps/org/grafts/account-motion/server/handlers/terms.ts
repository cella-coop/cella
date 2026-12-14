import { done, single, type Deps, type Done } from '@cella/org-db'
import { adoptTerms } from '@cella/org-account/api'
import type { Open } from '../ports/index.ts'

// What follows a policy's adoption: a rule marking a value of the account
// feat's is the capital's terms, copied into them by the account feat's
// write, a call of one of its own signed by whoever signed the adoption and
// citing the motion that adopted it. Any other policy is copied nothing,
// and no write is made.
export async function adopted(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { motion, n } = request as { motion: string; n: number }
  const policy = `${motion}/${n}`
  if (!(await open(deps.db).reads(policy))) {
    return []
  }
  const input = { policy, motion }
  return [done('account:terms:adopt', await single(adoptTerms)(input, deps))]
}
