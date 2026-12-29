import { atomic, call, personal, type Called, type Deps, type Write } from '@cella/org-db'
import { generating, timing } from '@cella/org-payslip/api'
import { actions, type Ran, type Run } from '@cella/org-payslip/models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { OpenHours } from '../ports/index.ts'

// A personal value the notary commits to as it settles; evolve reads only
// that it is there.
const pending = { $commit: '' }

type Timed = Ran & { minutes: number }

// Prepares a month's run from approved time: the payslip feat's payslips,
// by its own load, decide, evolve and append, then each one's minutes, in
// one write (architecture/code.md, "Handlers"). Once the run is prepared it
// loads the minutes each payslip's member worked that month and the
// verdict date, the run just prepared holding none yet; reads the run as
// its domain event, `timed`, by the actor on the verdict date, and evolves
// the minutes by it; and appends them by the payslip feat's published
// write, `timing`, which sets them, holding no table of its own.
// Payslip-timesheet declares no rules: `payslip_timesheet.timed`, SQL's
// alone, refuses the write as the notary settles it while any member's
// month is not approved, and one whose `months` leaves out a circle it
// reads, the end core's guard on the power judges `approve-time`
// over. It reads the minutes and their circles only through the Hours
// port, which `open` opens on the write's transaction; the api hands it
// the pg driver.
function timed(input: Run, open: OpenHours): Write<Timed> {
  const w = generating(input)
  // Each payslip's minutes, which its payload commits to for its fold,
  // and every circle whose months it reads, the end it binds.
  let worked: { member: string; minutes: number }[] = []
  let kept: string[] = []
  return {
    op: w.op,
    request: w.request,
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      const { worked: all, months, by } = await open(tx).load(input.month)
      kept = months
      const e = event({ n: 0, op: w.op, actor: by.actor, date: by.today, payload: { month: input.month, timed: all.map((t) => ({ member: t.member, minutes: pending })) }, v: versions })!
      const next = evolve(new Map(), e)
      worked = all.filter((t) => next.has(`${input.month}~${t.member}`))
      return { ...value, minutes: await timing(tx, input.month, worked) }
    },
    payload: (v) => ({
      ...w.payload(v),
      minutes: v.minutes,
      months: kept,
      timed: worked.map((t) => ({ member: t.member, minutes: personal('payslip.payslip.minutes', t.member, t.minutes) })),
    }),
  }
}

// Prepares each month's run from approved time, a call of the payslip
// feat's generation, all or nothing as its label declares.
export async function generate(items: readonly Run[], deps: Deps, open: OpenHours, o: { atomic?: boolean } = {}): Promise<Called<Timed>> {
  return call(deps, 'payslip:run:generate', atomic(actions['payslip:run:generate'], o.atomic), items.map((i) => timed(i, open)))
}
