import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { parting } from '@cella/org-circle/api'
import { actions } from '../../shared/models/commands.ts'
import { breaks, event, step, versions } from '../../shared/models/evolve.ts'
import { rules, type Ending } from '../../shared/models/rules.ts'
import type { End, Ended } from '../../shared/models/worker.ts'
import type { By, Open } from '../ports/index.ts'

type Command = keyof typeof actions

const op = 'employment:worker:end' satisfies Command

// The day after a day, both `YYYY-MM-DD`: the first a leaving's worker is
// no longer a member of their working circle by their hire.
const after = (d: string): string => {
  const t = new Date(`${d}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + 1)
  return t.toISOString().slice(0, 10)
}

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
const happened = (input: End, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload: { worker: input.worker, until: input.until }, v: versions })!

// The leaving: the worker's contract ends on the last day it names, and
// the circle membership of their working circle their hire gave ends on
// the day after it, so neither the roll nor the structure counts them
// there from then, with no motion. A role a motion gave them there stands.
//
// It is a load, a decide, an evolve and an append (architecture/code.md,
// "Handlers"): it loads the worker the address names, refused where there
// is none or its reader cannot read them, where their contract ended
// before the verdict date, and where the day named is after its last
// day, since a leaving shortens a contract and never extends it; evolves
// the worker by `left`; judges what it leaves as `employment.worker`
// holds it, a last day before the contract starts refused, and by
// employment's rules, a last day before the hire refused; and only then
// writes the last day, only where it is still as loaded, and ends the
// circle membership by core's published write that ends one on a day.
// The payload carries it under `members`, by core circle's keys, which
// core's fold reads; one that ended sooner already it leaves out.
// `employment.ends` still judges the write as the notary settles it, the
// authority. It reaches the database only through the Staff port, which
// `open` opens on the write's transaction; the api hands it the pg
// driver.
export function ending(input: End, open: Open): Write<Ended> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.until)) {
    throw new Error(`“${input.until}” is no day: a last day is written YYYY-MM-DD`)
  }
  return {
    op,
    request: input,
    state: async (tx) => {
      const staff = open(tx)
      const { worker, by } = await staff.load(input.worker)
      if (!worker) {
        throw refusal('no such worker', 'Name a worker the coop employs.')
      }
      // The contract's last day as loaded, none for one that runs until they
      // leave.
      const last = worker.until
      if (last !== null && last < by.today) {
        throw refusal(`the contract ended on ${last}`, 'A leaving ends a contract that still runs.')
      }
      if (last !== null && input.until > last) {
        throw refusal(`the last day, ${input.until}, is after the contract's, ${last}`, 'Name a last day on or before it.')
      }
      const next = step(worker, happened(input, by))
      const broken = breaks(next)
      if (broken) {
        throw refusal(broken)
      }
      const judged: Ending = { address: next.address, hired: day(next.hired), until: day(input.until), namedUntil: day(input.until), today: day(by.today) }
      const refused = decide(rules, op, judged)
      if (refused) {
        const { reason, fix } = words(refused, judged)
        throw refusal(reason, fix)
      }
      if (!(await staff.end(next, worker))) {
        throw refusal('the contract was ended by another write since it was read', 'Write it again over what it is now.')
      }
      const parted = worker.membership === null ? null : await parting(tx, { seat: worker.membership, until: after(input.until) })
      return { worker: next.address, until: input.until, members: { parted: parted?.seat ? [{ seat: parted.seat, until: parted.until }] : [] } }
    },
    payload: (v) => ({ ...v }),
  }
}

// Ends workers' contracts, a call of leavings, each item alone as its
// label declares.
export async function end(items: readonly End[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ended>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => ending(i, open)))
}
