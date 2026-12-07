import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Db, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Ran, Run } from '../../shared/models/payslip.ts'
import type { Made, Open, Payslips } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Payslips port,
// which `open` opens on the write's transaction; the api hands it the pg
// driver.

// The run's day of this write; its owning circle, read from its row,
// which the guards read; how many payslips it holds, their gross and its
// one currency, `payslip.currency`'s, which refuses a run whose salaries
// name several: its gross sums like with like, never unlike currencies,
// until foreign exchange is built. A write over no run is refused in the
// words of its guard.
async function ran(payslips: Payslips, month: string, made: Made | undefined): Promise<Ran> {
  if (!made) {
    throw refusal(`no run for ${month}`)
  }
  return { month, day: made.day, circle: made.circle, ...(await payslips.tally(month)) }
}

// Each payslip's figures as the payload commits to them, its member the
// subject, so the log keeps a salted digest of every member's pay, and its
// currency as it is.
const columns = ['gross', 'employee', 'employer', 'net'] as const
type Figures = Record<string, unknown>[]

async function figures(payslips: Payslips, month: string): Promise<Figures> {
  return (await payslips.figures(month)).map((p) => ({
    member: p.member,
    currency: p.currency,
    ...Object.fromEntries(columns.map((c) => [c, personal(`payslip.payslip.${c}`, p.member, p[c])])),
  }))
}

// Prepares a month's run on the verdict date: one payslip for each
// salaried member, what `payslip.due` says they are due, each one's
// figures committed to in the payload beside the run's totals. The
// payslip-timesheet graft wraps it with the hours of their approved
// months, which it requires. The payload names the run's circle, as
// its INSERT wrote it, which the guards read.
export const generating = (input: Run, open: Open): Write<Ran> => {
  let committed: Figures = []
  return {
    op: 'payslip:run:generate' satisfies Action,
    request: input,
    state: async (tx) => {
      const payslips = open(tx)
      // Refused before any payslip is made where the dues name several
      // currencies.
      await payslips.currency(input.month)
      const made = await payslips.prepare(input.month)
      await payslips.fill(input.month)
      committed = await figures(payslips, input.month)
      return ran(payslips, input.month, made)
    },
    payload: (v) => ({ ...v, figures: committed }),
  }
}

export async function generate(input: Run, deps: Deps, open: Open): Out<'payslip:run:generate', Ran> {
  return write(deps, generating(input, open))
}

// Sets the minutes each payslip of a month's run was worked, inside the
// write that generates it, and returns their sum: what a graft that times
// the run, as payslip-timesheet does from approved months, gives it. A
// member the run holds no payslip of is passed over.
export async function timing(tx: Db, month: string, minutes: { member: string; minutes: number }[], open: Open): Promise<number> {
  return open(tx).time(month, minutes)
}

// Approves a run on the verdict date, as the actor. The
// payslip-transaction graft wraps it with the entry accruing its pay.
// The payload names the run's circle, read from it, which the guards
// read; an approval of no run is refused in the words of its guard.
export const approving = (input: Run, actor: string, open: Open): Write<Ran> => ({
  op: 'payslip:run:approve' satisfies Action,
  request: input,
  state: async (tx) => {
    const payslips = open(tx)
    return ran(payslips, input.month, await payslips.approve(input.month, actor))
  },
  payload: (v) => ({ ...v }),
})

export async function approve(input: Run, deps: Deps, open: Open): Out<'payslip:run:approve', Ran> {
  return write(deps, approving(input, deps.actor, open))
}

// Pays an approved run on the verdict date. The payslip-transaction graft
// wraps it with the payment from the bank. The payload names the run's
// circle, read from it, which the guards read; a payment of no run is
// refused in the words of its guard.
export const paying = (input: Run, open: Open): Write<Ran> => ({
  op: 'payslip:run:pay' satisfies Action,
  request: input,
  state: async (tx) => {
    const payslips = open(tx)
    return ran(payslips, input.month, await payslips.pay(input.month))
  },
  payload: (v) => ({ ...v }),
})

export async function pay(input: Run, deps: Deps, open: Open): Out<'payslip:run:pay', Ran> {
  return write(deps, paying(input, open))
}
