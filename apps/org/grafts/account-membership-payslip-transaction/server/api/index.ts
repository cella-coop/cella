// The graft's write, reads and slice, which the shell mounts: an
// associate's instalments from their pay, on their page, and spreading
// what they owe from there; and what a payslip's pay withheld, on the
// payslip's page. Withholding an instalment is this graft's lines and
// what it keeps of them, registered with the write that pays a run.
import { plural, type Form, type FormFields, type Slice } from '@cella/org-db'
import { spreadCapital } from './writes.ts'
import { plan, withheld } from '../drivers/pg/plan.ts'

export { spreadCapital } from './writes.ts'
export { plan, withheld } from '../drivers/pg/plan.ts'
export { against } from '../drivers/pg/replay.ts'
export type { Instalment, Plan, Withheld } from '../../shared/models/plan.ts'

// Spreading a subscription posts how many instalments it is paid in.
const spread = { instalments: { kind: 'number', required: true } } as const satisfies FormFields

const spreading = (form: Form, member: string | undefined) => {
  const n = Number(form.get('instalments'))
  if (!member) {
    throw new Error('a subscription is a member’s')
  }
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`“${form.get('instalments')}” is not a number of instalments`)
  }
  return { member, instalments: n }
}

export const slice: Slice = {
  name: 'account-membership-payslip-transaction',
  extends: {
    people: {
      item: async (db, id, actor) => (await plan(db, [id], actor))[0],
      actions: {
        spread: plural('account:capital:spread', (form, id) => spreading(form, id), spreadCapital, spread),
      },
    },
    payslips: { item: async (db, id) => (await withheld(db, [id]))[0] },
  },
}
