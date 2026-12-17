// The graft's reads and its slice, which the shell mounts: whose each
// expense is and who decided it, and the expenses waiting on the acting
// member's approval or reimbursement, in their inbox. A mandate's budget is its SQL guard.
import type { Slice } from '@cella/org-db'
import { claim, claims } from '../drivers/pg/claim.ts'
import { expenses } from '../drivers/pg/inbox.ts'

export { claim, claims } from '../drivers/pg/claim.ts'
export { expenses } from '../drivers/pg/inbox.ts'

export const slice: Slice = {
  name: 'expense-membership',
  extends: {
    expenses: { list: claims, item: async (db, expense) => (await claim(db, [expense]))[0] },
    inbox: { rows: expenses },
  },
}
