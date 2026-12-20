// The graft's writes, reads and slice, which the shell mounts: a member's
// draws and their capital in the books, on their page, and drawing from
// there; their subscription paid in, from the bank or their pay, and,
// once they left, their capital repaid, recording each from there. What
// follows an admission, the subscription, and an exit, the withdrawal,
// are this graft's reactions, each a write of its own after it.
import { minor, plural, type Db, type Form, type FormFields, type Slice } from '@cella/org-db'
import { draw, payCapital, repayCapital, subscribed, withdrawn, withdrawnOwn } from './writes.ts'
import { account } from '../drivers/pg/draw.ts'
import { called, next } from '../drivers/pg/capital.ts'
import { contract } from './contract.ts'

export { draw, payCapital, paying, repayCapital, subscribeCapital, subscribed, subscribing, withdrawCapital, withdrawing, withdrawingOwn, withdrawn, withdrawnOwn, withdrawOwn } from './writes.ts'
export { account } from '../drivers/pg/draw.ts'
export { called } from '../drivers/pg/capital.ts'
export { against } from '../drivers/pg/replay.ts'
export type { Called, Payment, Repayment } from '../../shared/models/capital.ts'

const theirs = (member: string | undefined) => {
  if (!member) {
    throw new Error('it is on a member’s account')
  }
  return member
}

// A draw or a payment of capital posts its amount, in the base currency; a
// repayment reads no field, the member's next one repaid.
const amounted = { amount: { kind: 'money', required: true, currency: 'base' } } as const satisfies FormFields
const repaid = {} as const satisfies FormFields

// A member's page: their draws and account, and their capital paid in
// and out.
async function item(db: Db, member: string, actor: string | null) {
  return { ...(await account(db, [member], actor))[0], called: (await called(db, [member]))[0] }
}

export const slice: Slice = {
  name: 'account-membership-transaction',
  queries: contract,
  extends: {
    people: {
      item,
      actions: {
        draw: plural('account:account:draw', (form: Form, id) => ({ member: theirs(id), cents: minor(form.get('amount')) }), draw, amounted),
        pay: plural('account:capital:pay', (form: Form, id) => ({ member: theirs(id), cents: minor(form.get('amount')) }), payCapital, amounted),
        repay: plural('account:capital:repay', async (_form: Form, id, deps) => ({ member: theirs(id), n: await next(deps.db, theirs(id)) }), repayCapital, repaid),
      },
    },
  },
  on: {
    'membership:member:admit': subscribed,
    'membership:member:exclude': withdrawn,
    'membership:member:withdraw': withdrawnOwn,
  },
}
