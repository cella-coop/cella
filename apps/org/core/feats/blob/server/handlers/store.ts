import { personal, refusal, type Db } from '@cella/org-db'
import { decide, words } from '@cella/org-models'
import { largest, parts, type Attached, type Store, type Stored } from '../../shared/models/blob.ts'
import { breaks, event, step, versions, type BlobRow, type Evolved } from '../../shared/models/evolve.ts'
import { rules, type Attaching } from '../../shared/models/rules.ts'
import type { Blobs, Open } from '../ports/index.ts'

// A store and an attach are each a load, a decide, an evolve and an
// append (architecture/code.md, "Handlers"); the guards still judge the write
// as the notary settles it, the authority.

// What a member signs of a blob: what it is, and its bytes in base64, so
// that their signature covers the content itself.
export const request = (input: Store) => ({
  class: input.class,
  subject: input.subject,
  name: input.name,
  type: input.type,
  bytes: Buffer.from(input.bytes).toString('base64'),
})

// Blob's state before a write: neither loads a blob or an attachment,
// since each makes its own from none.
const none = (): Evolved => ({ blobs: new Map(), attachments: new Map() })

// A personal blob's name and bytes stand as commitments the notary makes
// as it settles; evolve reads only that they are there.
const pending = { $commit: '' }

// Judges the blob evolve leaves, as the append writes it, with the name it
// was given: one breaking what `blob.blob` holds is refused before
// anything is stored.
const judged = (b: BlobRow, name: string): BlobRow => {
  const broken = breaks({ ...b, name })
  if (broken) {
    throw refusal(broken)
  }
  return b
}

// Load: a blob's number reserved, its BLAKE3 computed by the database and
// the verdict date read, refusing one larger than a blob holds before its
// bytes are hashed.
async function claimed(port: Blobs, input: Store): Promise<{ stored: Stored; today: string }> {
  if (input.bytes.length > largest) {
    throw new Error(`${input.name} holds ${(input.bytes.length / 1024 / 1024).toFixed(1)} MiB; a file holds at most 10 MiB`)
  }
  const { blob, hash, today } = await port.claim(input.bytes)
  return { stored: { blob, class: input.class, subject: input.subject, type: input.type, size: input.bytes.length, hash }, today }
}

// What a write logs of a blob, as the folds read it: of the coop's own,
// its name and its bytes in base64; of a personal blob, its name and
// BLAKE3 as the commitments the notary makes.
const logged = (stored: Stored, input: Store) =>
  stored.class === 'none' ? { ...stored, name: input.name, bytes: request(input).bytes } : { ...stored, name: pending, hash: pending }

// Stores a blob inside a write's transaction, uploaded by the actor on
// the verdict date; the database names its bytes by their BLAKE3. A
// command that keeps bytes stores them so, in its own write. Load: its
// number, its BLAKE3 and the verdict date. Decide: the store read as the
// event a host's entry carries, the blob evolved from none and judged.
// Append: the blob inserted, with its name and bytes.
export async function storing(tx: Db, input: Store, actor: string, open: Open): Promise<Stored> {
  const port = open(tx)
  const { stored, today } = await claimed(port, input)
  const e = event({ n: 0, op: '', actor, date: today, payload: {}, v: versions }, () => logged(stored, input))!
  const next = judged(step(none(), e).blobs.get(stored.blob)!, input.name)
  if (!(await port.store(next, input))) {
    throw refusal(`${stored.blob} was not stored`)
  }
  return stored
}

// Stores a blob and attaches it to a record by its Ref, `<kind>/<id>`, in
// the record's circle, inside the write of the command attaching it.
// Load: the blob's number, its BLAKE3 and the verdict date, the
// attachment's number and the record's kind's attachments socket. Decide:
// the attach read as the event its entry will be, the blob and its
// attachment evolved from none, the blob judged and the attach decided by
// blob's rules, so one they refuse is refused before anything is stored:
// the coop's own blob too, whose bytes an attach's entry does not keep,
// as its fold would refuse it. Append: the blob, then its attachment,
// inserted.
export async function attaching(tx: Db, record: string, circle: string, input: Store, actor: string, open: Open): Promise<Attached> {
  const port = open(tx)
  const { stored, today } = await claimed(port, input)
  const { attachment, socket } = await port.reserve(record)
  const attached: Attached = { ...stored, attachment, record, circle }
  const payload = stored.class === 'none' ? { ...attached, name: input.name } : { ...attached, name: pending, hash: pending }
  const e = event({ n: 0, op: 'blob:attachment:attach', actor, date: today, payload, v: versions })!
  const s = step(none(), e)
  const next = judged(s.blobs.get(stored.blob)!, input.name)
  const tie = s.attachments.get(attachment)!
  const state = { kind: record.split('/')[0], blob: stored.blob, flaw: null, socket, attached: tie.id } satisfies Attaching
  const refused = decide(rules, 'blob:attachment:attach', state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
  if (!(await port.store(next, input)) || !(await port.attach(tie))) {
    throw refusal(`${attachment} was not attached`)
  }
  return attached
}

// What the log commits to of a stored blob: of the coop's own, its name
// and its BLAKE3; of a personal blob, commitments to both, which the
// vault opens until the blob is erased.
export function committed(stored: Stored, name: string): Record<string, unknown> {
  if (stored.class === 'none' || !stored.subject) {
    return { ...stored, name }
  }
  const part = parts[stored.class]
  return {
    ...stored,
    name: personal(`blob.${part}.name`, stored.subject, name),
    hash: personal(`blob.${part}.bytes`, stored.subject, stored.hash),
  }
}
