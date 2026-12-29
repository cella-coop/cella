import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { enrolling, entering } from '@cella/org-person/api'
import { joining } from '@cella/org-circle/api'
import { actions } from '../../shared/models/commands.ts'
import { breaks, event, step, versions, type Evolved } from '../../shared/models/evolve.ts'
import { rules, uncircled, unworked, type Carrying, type Hiring } from '../../shared/models/rules.ts'
import { contracts, type Hire, type Hired } from '../../shared/models/worker.ts'
import type { By, Open } from '../ports/index.ts'

type Command = keyof typeof actions

const op = 'employment:worker:hire' satisfies Command

// The worker's name stands as a commitment the notary makes as it
// settles; evolve reads only that it is there.
const pending = { $commit: '' }

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
const happened = (input: Hire, by: By) =>
  event({
    n: 0,
    op,
    actor: by.actor,
    date: by.today,
    payload: {
      worker: input.worker,
      name: pending,
      job: input.job,
      contract: input.contract,
      start: input.start,
      until: input.until ?? null,
      minutes: input.minutes,
      working: input.working,
    },
    v: versions,
  })!

// Judges the worker evolve leaves, before anything is written: one
// breaking what `employment.worker` holds is refused in words that say
// how to fix it, and the hire by employment's rules, in the rule's, over
// the worker as the write leaves them, the contract it names, the key of
// their first device and the verdict date.
const decided = (input: Hire, key: string, s: Evolved, by: By): Evolved => {
  const broken = breaks(s)
  if (broken) {
    throw refusal(broken)
  }
  const judged: Hiring & Carrying = {
    address: s.address,
    hired: day(s.hired),
    contract: s.contract,
    start: day(s.start),
    until: s.until === null ? null : day(s.until),
    minutes: s.minutes,
    namedContract: input.contract,
    namedStart: day(input.start),
    namedUntil: input.until == null ? null : day(input.until),
    namedMinutes: input.minutes,
    working: input.working,
    today: day(by.today),
    key,
    device: key.slice(0, 16),
  }
  const refused = decide(rules, op, judged)
  if (refused) {
    const { reason, fix } = words(refused, judged)
    throw refusal(reason, fix)
  }
  return s
}

// The hire: the worker and their contract, recorded on the verdict date,
// with their first device, enrolled by no device, so they sign their own
// time from their first day. Someone the coop knows already, as a member,
// is the same person and keeps their name; someone new becomes a person.
// The register of the staff copies the name, which is personal data: the
// log commits to it and the vault keeps it. The payload commits to the
// key, and to the device's label, and to the person's name where the hire
// enters them new.
//
// It is a load, a decide, an evolve and an append (architecture/code.md,
// "Handlers"): it loads the worker the address names, refused where they
// are one already, and the root circle, refused where the hire names it
// as the circle the worker works in; evolves the hire from none, judges
// it, and only then brings the person in, makes them a plain member of
// their working circle by core's published circle membership write,
// appends the worker with that circle membership, inserted only where no
// worker holds the address still, and enrols the device. The payload
// carries the circle membership under `members`, by core circle's keys,
// which core's fold reads. `employment.hires` and
// `employment.carries` still judge the write as the notary settles it,
// the authority. It reaches the database only through the Staff port,
// which `open` opens on the write's transaction; the api hands it the pg
// driver.
export function hiring(input: Hire, open: Open): Write<Hired> {
  if (!contracts.includes(input.contract)) {
    throw new Error(`“${input.contract}” is no contract: ${contracts.join(', ')}`)
  }
  const key = input.key.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(key)) {
    throw new Error('a device key is 32 bytes in hex, as the worker’s device shows it')
  }
  // Whether the hire enters a person new to the scope, whose name the
  // entry then commits to as core person's too.
  let fresh = false
  return {
    op,
    // The key as the payload restates it, so the member signs that.
    request: { ...input, key },
    state: async (tx) => {
      const staff = open(tx)
      const { worker, by } = await staff.load(input.worker)
      if (worker) {
        throw refusal('the address is a worker\'s already: hire someone who is not yet a worker')
      }
      if (!input.working || input.working === by.root) {
        const { reason, fix } = words(unworked, {})
        throw refusal(reason, fix)
      }
      if (!(await staff.holds(input.working))) {
        const { reason, fix } = words(uncircled, { working: input.working })
        throw refusal(reason, fix)
      }
      const judged = decided(input, key, step(null, happened(input, by)), by)
      fresh = (await entering(tx, { address: input.worker, name: input.name })).new
      // The worker made a plain member of the circle they work in, from
      // the verdict date, by core's published circle membership write.
      const joined = await joining(tx, { circle: input.working, member: input.worker })
      const next = { ...judged, membership: joined.seat }
      if (!(await staff.append(next, input.name))) {
        throw refusal('the worker was hired by another write since it was read: their hire stands')
      }
      // A first device is a browser's, which makes it in Ed25519.
      await enrolling(tx, { key, alg: 'ed25519', address: input.worker, label: input.label.trim() })
      return {
        worker: next.address,
        job: next.job,
        contract: next.contract,
        start: next.start,
        until: next.until,
        minutes: next.minutes,
        hired: next.hired,
        key,
        working: input.working,
        members: { joined: [{ seat: joined.seat, circle: input.working, member: input.worker }] },
      }
    },
    payload: (v) => ({
      ...v,
      name: personal('employment.worker.name', input.worker, input.name),
      label: personal('person.device.label', input.worker, input.label.trim()),
      ...(fresh ? { entered: personal('person.person.name', input.worker, input.name) } : {}),
    }),
  }
}

// Hires workers, a call of hires, each item alone as its label declares.
export async function hire(items: readonly Hire[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Hired>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => hiring(i, open)))
}
