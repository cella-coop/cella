import type { Outcome } from '@cella/org-actions'
import { personal, write, type Deps, type Write } from '@cella/org-db'
import { enrolling, entering } from '@cella/org-person/api'
import type { actions } from '../../shared/models/actions.ts'
import { contracts, type Hire, type Hired } from '../../shared/models/worker.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions

// The hire: the worker and their contract, recorded on the verdict date,
// with their first device, enrolled by no device, so they sign their own
// time from their first day. Someone the coop knows already, as a member,
// is the same person and keeps their name; someone new becomes a person.
// The register of the staff copies the name, which is personal data: the
// log commits to it and the vault keeps it. The payload commits to the
// key, and to the device's label, and to the person's name where the hire
// enters them new. `employment.hires` checks the write made the
// row, and `employment.carries` that it enrolled the device. It reaches
// the database only through the Staff port, which `open` opens on the
// write's transaction; the api hands it the pg driver.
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
    op: 'employment:worker:hire' satisfies Action,
    // The key as the payload restates it, so the member signs that.
    request: { ...input, key },
    state: async (tx) => {
      const staff = open(tx)
      if (await staff.taken(input.worker)) {
        throw new Error(`${input.worker} is a worker's address already`)
      }
      fresh = (await entering(tx, { address: input.worker, name: input.name })).new
      const hired = await staff.hire(input)
      await enrolling(tx, { key, address: input.worker, label: input.label.trim() })
      return {
        worker: input.worker,
        job: input.job,
        contract: input.contract,
        start: input.start,
        until: input.until ?? null,
        minutes: input.minutes,
        hired,
        key,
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

export async function hire(input: Hire, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['employment:worker:hire'], Hired>> {
  return write(deps, hiring(input, open))
}
