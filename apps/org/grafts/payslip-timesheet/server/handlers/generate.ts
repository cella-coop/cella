import type { Refused, Settled } from '@cella/org-actions'
import { personal, write, type Deps } from '@cella/org-db'
import { generating, timing } from '@cella/org-payslip/api'
import type { Ran, Run } from '@cella/org-payslip/models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { OpenHours } from '../ports/index.ts'

// A personal value the notary commits to as it settles; evolve reads only
// that it is there.
const pending = { $commit: '' }

// Prepares a month's run from approved time: the payslip feat's payslips,
// by its own load, decide, evolve and append, then each one's minutes, in
// one write (architecture.md, "Handlers"). Once the run is prepared it
// loads the minutes each payslip's member worked that month and the
// verdict date, the run just prepared holding none yet; reads the run as
// its domain event, `timed`, by the actor on the verdict date, and evolves
// the minutes by it; and appends them by the payslip feat's published
// write, `timing`, which sets them, holding no table of its own.
// Payslip-timesheet declares no rules: `payslip_timesheet.timed`, SQL's
// alone, refuses the write as the notary settles it while any member's
// month is not approved. It reads the minutes only through the Hours
// port, which `open` opens on the write's transaction; the api hands it
// the pg driver.
export async function generate(input: Run, deps: Deps, open: OpenHours): Promise<Settled<Ran & { minutes: number }> | Refused> {
  const w = generating(input)
  // Each payslip's minutes, which its payload commits to for its fold.
  let timed: { member: string; minutes: number }[] = []
  return write(deps, {
    op: w.op,
    request: w.request,
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      const { worked, by } = await open(tx).load(input.month)
      const e = event({ n: 0, op: w.op, actor: by.actor, date: by.today, payload: { month: input.month, timed: worked.map((t) => ({ member: t.member, minutes: pending })) }, v: versions })!
      const next = evolve(new Map(), e)
      timed = worked.filter((t) => next.has(`${input.month}~${t.member}`))
      return { ...value, minutes: await timing(tx, input.month, timed) }
    },
    payload: (v) => ({
      ...w.payload(v),
      minutes: v.minutes,
      timed: timed.map((t) => ({ member: t.member, minutes: personal('payslip.payslip.minutes', t.member, t.minutes) })),
    }),
  })
}
