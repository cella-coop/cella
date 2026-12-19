// The feat's public writes, POST /api/employment/<op> once the server exists,
// the write a graft may extend in its transaction, its reads, and its
// slice, which the shell mounts.
import { command, minutes, plural, type Form, type FormFields, type Slice } from '@cella/org-db'
import { attach, attached, attachments } from '@cella/org-blob/api'
import { hireWorker } from './writes.ts'
import { employments, today, worker } from '../drivers/pg/worker.ts'
import { contracts, workerRef, type Contract, type Hire } from '../../shared/models/worker.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { readable } from '../drivers/pg/readable.ts'

export { hireWorker, hiring } from './writes.ts'
export { employments, today, worker } from '../drivers/pg/worker.ts'
export { against } from '../drivers/pg/replay.ts'

// Hours a week, typed as a decimal, a comma or a point, read by string
// into whole minutes by core's `minutes`, past two decimals refused, and
// sent in whole minutes.
export function weekly(typed: string): number {
  let n: number
  try {
    n = minutes(typed.trim())
  } catch {
    throw new Error(`“${typed}” is not a number of hours a week`)
  }
  if (n <= 0 || n > 48 * 60) {
    throw new Error(`“${typed}” is not a number of hours a week`)
  }
  return n
}

// What each form on a person's page reads: a hire the worker's address,
// name and job, their contract, its first and last day and hours a week,
// and their first device's key and label; an attached record its file.
const employed = {
  address: { kind: 'text', required: true },
  name: { kind: 'text', required: true },
  job: { kind: 'text', required: true },
  contract: { kind: 'text', required: true, values: contracts },
  start: { kind: 'date', required: true },
  until: { kind: 'date' },
  hours: { kind: 'number', required: true },
  key: { kind: 'text', required: true },
  label: { kind: 'text' },
} as const satisfies FormFields
const filed = { record: { kind: 'file', required: true } } as const satisfies FormFields

// What the hire form sends, read into the write's input.
export const hired = (form: Form): Hire => ({
  worker: form.get('address').trim(),
  name: form.get('name').trim(),
  job: form.get('job').trim(),
  contract: form.get('contract') as Contract,
  start: form.get('start'),
  until: form.get('until') || undefined,
  minutes: weekly(form.get('hours')),
  key: form.get('key'),
  label: form.get('label').trim(),
})

// The feat's server side, on core's people: on each person the
// employment they hold, member or not, and hiring one, with their first
// device, as the people collection's New form.
export const slice: Slice = {
  name: 'employment',
  queries: { ...contract, ...queries, readable },
  // A worker, by the Ref their attachments are tied to, read as the viewer.
  records: { workers: async (db, address) => (await worker(db, [address]))[0] ?? null },
  extends: {
    people: {
      list: employments,
      about: today,
      // The worker as their viewer reads them, and only then their
      // employment records, read behind that read.
      item: async (db, address) => {
        const w = (await worker(db, [address]))[0] ?? null
        return { worker: w, attachments: w ? await attachments(db, workerRef(address)) : [] }
      },
      actions: {
        hire: plural('employment:worker:hire', (form) => hired(form), hireWorker, employed),
        // A record attached to the worker, by core blob's own command
        // through the worker's attachments socket.
        attach: plural('blob:attachment:attach', (form, id) => attached(form, 'record', workerRef(id ?? '')), attach, filed),
      },
    },
  },
}
