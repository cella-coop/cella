// The feat's public writes, POST /api/payslip/<op> once the server exists,
// the write specs a graft composes, its reads, and its slice, which the
// shell mounts.
import type { Form, FormFields, Slice } from '@cella/org-db'
import { listing, next, payslip, payslips } from '../drivers/pg/payslip.ts'
import type { Run } from '../../shared/models/payslip.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { approveRun, approving, generateRun, generating, payRun, paying, saveBody, timing } from './writes.ts'
export { next, payslip, payslips } from '../drivers/pg/payslip.ts'
export { against } from '../drivers/pg/replay.ts'

// The run a form names, `YYYY-MM`, or the run of the payslip a page shows.
// A run's field, its `month`, left out on a payslip's page, whose run is
// its own; the grafts' actions that generate, approve and pay a run
// declare it by `ran`.
export const ran = { month: { kind: 'text' } } as const satisfies FormFields

export function run(form: Form, id: string | undefined): Run {
  const month = form.get('month') || (id ?? '').split('~')[0]
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error(`“${month}” is not a month, YYYY-MM`)
  }
  return { month }
}

// The payslips. Preparing a run needs each member's approved time, and
// approving and paying one post to the books, so those writes are the
// payslip-timesheet and payslip-transaction grafts'.
export const slice: Slice = {
  name: 'payslip',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['payslip:run:approve', 'payslip:run:generate', 'payslip:run:pay'],
  queries: { ...contract, ...queries },
  collections: {
    payslips: {
      list: listing,
      about: next,
      item: withBody(async (db, id) => (await payslip(db, [id]))[0] ?? null),
      index: async (db) => (await payslips(db)).map((p) => ({ id: p.id, title: `Payslip ${p.month}`, sub: `${p.member}, ${p.state}` })),
      body: bodyMount,
      actions: {
        ...bodyActions,
      },
    },
  },
}
