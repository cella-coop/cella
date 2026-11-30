import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps, type Write } from '@cella/org-db'
import { attaching, committed, request } from '@cella/org-blob/api'
import type { Attached as Stored } from '@cella/org-blob/models'
import type { actions } from '../../shared/models/actions.ts'
import { workerRef, type Attach, type Attached } from '../../shared/models/worker.ts'
import type { Open } from '../ports/index.ts'

const op = 'employment:worker:attach' satisfies keyof typeof actions

// Attaches an employment record to a worker in one write: a blob of class
// payroll about them, uploaded by the actor, tied to their record,
// `workers/<address>`, in their circle, by core blob's `attaching`. The
// log commits to its name and BLAKE3, never its bytes;
// `employment.attaches` checks the rest. A record for one who is no
// worker is refused in the guard's words before anything is stored.
export function attachingRecord(input: Attach, actor: string, open: Open): Write<Attached> {
  let stored: Stored | null = null
  const store = { ...input.record, class: 'payroll' as const, subject: input.worker }
  return {
    op,
    request: { worker: input.worker, record: request(store) },
    state: async (tx) => {
      const circle = await open(tx).circle(input.worker)
      if (!circle) {
        throw refusal('the payload names no worker')
      }
      stored = await attaching(tx, workerRef(input.worker), circle, store, actor)
      return { worker: input.worker, attachment: stored.attachment, blob: stored.blob, circle }
    },
    payload: (v) => ({ ...(stored ? committed(stored, input.record.name) : {}), worker: v.worker }),
  }
}

export async function attach(input: Attach, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Attached>> {
  return write(deps, attachingRecord(input, deps.actor, open))
}
