import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Attached } from '../../shared/models/blob.ts'
import type { Attach } from '../../shared/models/socket.ts'
import type { Open } from '../ports/index.ts'
import { attaching, committed } from './store.ts'

const op = 'blob:attachment:attach' satisfies keyof typeof actions

// One attachment's write, typed by its op, so the public contract reads
// what a caller hands it, the record and its file, beside the request it
// signs (`cella check public`).
type Attaching = Write<Attached> & { op: typeof op }

// Attaches a blob to a record by its Ref in one write, blob's own command
// through the attachments socket: stored by the actor, of the class the
// record's kind takes and about the person it concerns, tied to the record
// in its circle, as its feat finds them (`cella.host`). The member signs
// the file's bytes in base64, so their signature covers the content; the
// log commits to its name and BLAKE3, never its bytes. Circle-person's
// guard judges the power the record's feat names, and `blob.attaches` the
// rest. Load: the record's circle, class and subject, as its attacher
// reads the record, before the write's transaction, then again on the
// write's transaction, which no version guards; a record of a kind that
// takes no attachments, or none there is, or one its attacher cannot
// read, is refused before anything is stored, in blob's first rule's
// words both times, so a refusal never tells that a record exists.
// Decide, evolve and append: `attaching`.
const unfit = (record: string): Error => {
  const { reason, fix } = words(rules[0], { kind: record.split('/')[0] })
  return refusal(reason, fix)
}

const attachment = (input: Attach, deps: Deps, open: Open): Attaching => {
  let stored: Attached | null = null
  return {
    op,
    request: { record: input.record, name: input.file.name, type: input.file.type, bytes: Buffer.from(input.file.bytes).toString('base64') },
    load: async (db) => {
      if (!(await open(db).host(input.record))) {
        throw unfit(input.record)
      }
    },
    state: async (tx) => {
      const host = await open(tx).host(input.record)
      if (!host) {
        throw unfit(input.record)
      }
      stored = await attaching(tx, input.record, host.circle, { ...input.file, class: host.class, subject: host.subject }, deps.actor, open)
      return stored
    },
    payload: () => (stored ? committed(stored, input.file.name) : { record: input.record }),
  }
}

// Attaches blobs to records, a call of attachments, each its own.
export function attachAttachment(items: readonly Attach[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Attached>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => attachment(i, deps, open)))
}
