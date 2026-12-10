import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Attached } from '../../shared/models/blob.ts'
import type { Attach } from '../../shared/models/socket.ts'
import type { Open } from '../ports/index.ts'
import { attaching, committed } from './store.ts'

const op = 'blob:attachment:attach' satisfies keyof typeof actions

// Attaches a blob to a record by its Ref in one write, blob's own command
// through the attachments socket: stored by the actor, of the class the
// record's kind takes and about the person it concerns, tied to the record
// in its circle, as its feat finds them (`cella.host`). The member signs
// the file's bytes in base64, so their signature covers the content; the
// log commits to its name and BLAKE3, never its bytes. Circle-person's
// guard judges the power the record's feat names, and `blob.attaches` the
// rest. A record of a kind that takes no attachments, or none there is, is
// refused before anything is stored.
export async function attach(input: Attach, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Attached>> {
  let stored: Attached | null = null
  return write(deps, {
    op,
    request: { record: input.record, name: input.file.name, type: input.file.type, bytes: Buffer.from(input.file.bytes).toString('base64') },
    state: async (tx) => {
      const host = await open(tx).host(input.record)
      if (!host) {
        throw refusal('the record takes no attachments, or there is no such record: attach to a record whose feat plugs the attachments socket')
      }
      stored = await attaching(tx, input.record, host.circle, { ...input.file, class: host.class, subject: host.subject }, deps.actor, open)
      return stored
    },
    payload: () => (stored ? committed(stored, input.file.name) : { record: input.record }),
  })
}
