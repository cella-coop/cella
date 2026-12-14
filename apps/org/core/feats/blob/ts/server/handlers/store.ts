import { personal, type Db } from '@cella/org-db'
import { largest, parts, type Attached, type Store, type Stored } from '../../shared/models/blob.ts'
import type { Open } from '../ports/index.ts'

// What a member signs of a blob: what it is, and its bytes in base64, so
// that their signature covers the content itself.
export const request = (input: Store) => ({
  class: input.class,
  subject: input.subject,
  name: input.name,
  type: input.type,
  bytes: Buffer.from(input.bytes).toString('base64'),
})

// Stores a blob inside a write's transaction, uploaded by the actor on
// the verdict date; the database names its bytes by their BLAKE3. A
// command that keeps bytes stores them so, in its own write.
export async function storing(tx: Db, input: Store, actor: string, open: Open): Promise<Stored> {
  if (input.bytes.length > largest) {
    throw new Error(`${input.name} holds ${(input.bytes.length / 1024 / 1024).toFixed(1)} MiB; a file holds at most 10 MiB`)
  }
  const { id, hash } = await open(tx).store(input, actor)
  return { blob: id, class: input.class, subject: input.subject, type: input.type, size: input.bytes.length, hash }
}

// Stores a blob and attaches it to a record by its Ref, `<kind>/<id>`, in
// the record's circle, inside the write of the command attaching it.
export async function attaching(tx: Db, record: string, circle: string, input: Store, actor: string, open: Open): Promise<Attached> {
  const stored = await storing(tx, input, actor, open)
  const attachment = await open(tx).attach(stored.blob, record, circle)
  return { ...stored, attachment, record, circle }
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
