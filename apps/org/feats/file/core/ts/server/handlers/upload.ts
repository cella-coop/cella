import type { Outcome } from '@cella/org-actions'
import { write, type Db, type Deps, type Write } from '@cella/org-db'
import * as blobs from '@cella/org-blob/api'
import type { actions } from '../../shared/models/actions.ts'
import type { Store, Stored } from '../../shared/models/file.ts'
import type { Open } from '../ports/index.ts'

const op = 'file:file:upload' satisfies keyof typeof actions

// What a member signs of a file: its blob's, what it is and its bytes in
// base64, so that their signature covers the content itself.
export const request = (input: Store) => blobs.request(input)

// Stores a file inside a write's transaction: its blob, by blob's own
// `storing`, uploaded by the actor on the verdict date, the database
// naming its bytes by their BLAKE3, and the file pointing at it. Each
// graft that attaches a file stores it so, in its own write.
export async function storing(tx: Db, input: Store, actor: string, open: Open): Promise<Stored> {
  const stored = await blobs.storing(tx, input, actor)
  const file = await open(tx).store(stored.blob, input, actor)
  return { file, ...stored }
}

// What the log commits to of a stored file: the file and its blob; of
// the coop's own, its name and its BLAKE3; of a personal file, commitments
// to both, which the vault opens until its blob is erased.
export const committed = (stored: Stored, name: string): Record<string, unknown> => blobs.committed(stored, name)

// Uploads a file of the coop's own, which concerns no one. A personal
// file comes in through the graft that attaches it. Its bytes are no
// one's, so the log keeps them, in base64 as the member signed them, and
// its entry folds to the file.
export const uploading = (input: Store, actor: string, open: Open): Write<Stored> => ({
  op,
  request: request(input),
  state: (tx) => storing(tx, { ...input, class: 'none', subject: null }, actor, open),
  payload: (v) => ({ ...committed(v, input.name), bytes: request(input).bytes }),
})

export async function upload(input: Store, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Stored>> {
  return write(deps, uploading(input, deps.actor, open))
}
