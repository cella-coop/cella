import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import * as blobs from '@cella/org-blob/api'
import { actions } from '../../shared/models/commands.ts'
import { evolve, type Evolved } from '../../shared/models/evolve.ts'
import type { Store, Stored } from '../../shared/models/file.ts'
import { rules, type Storing } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'file:file:upload' satisfies keyof typeof actions

// Each store is a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers"); the guards still judge the write as the
// notary settles it, the authority.

// What a member signs of a file: its blob's, what it is and its bytes in
// base64, so that their signature covers the content itself.
export const request = (input: Store) => blobs.request(input)

// A personal file's name and bytes stand as commitments the notary makes
// as it settles; evolve reads only that they are there.
const pending = { $commit: '' }

// What file's rules judge of a file as evolve leaves it: an upload names
// a file of the coop's own, about no one.
const judged = (f: Evolved, actor: string, today: string): Storing => ({
  named: f.id,
  id: f.id,
  uploader: f.uploader,
  uploaded: day(f.uploaded),
  class: f.class,
  subject: f.subject,
  bytes: typeof f.bytes === 'string' ? f.bytes : null,
  namedClass: 'none',
  namedSubject: null,
  actor,
  today: day(today),
})

// Stores a file inside a write's transaction. Load: its number reserved,
// its circle the root's, and its blob stored by blob's own `storing`,
// uploaded by the actor on the verdict date, the database naming its
// bytes by their BLAKE3. Decide: the store read as the event its entry
// will be, the file evolved from none and, for an upload, judged by
// file's rules, so a write they refuse is refused before the file is
// written, in the rule's words, its reason and its fix with the values it
// read. Append: the file inserted. Each graft that attaches a file
// stores it so, in its own write, judged by its own guard.
async function stores(tx: Db, input: Store, actor: string, open: Open, judging: string | null): Promise<Stored> {
  const port = open(tx)
  const { file, circle, today } = await port.claim()
  const blob = await blobs.storing(tx, input, actor)
  const stored: Stored = { file, ...blob }
  const p = input.class === 'none'
    ? { ...stored, name: input.name, bytes: request(input).bytes }
    : { ...stored, name: pending, hash: pending }
  const next = evolve(new Map(), { type: 'stored', n: 0, actor, date: today, p }).get(file)!
  const state = judged(next, actor, today)
  const refused = judging ? decide(rules, judging, state) : null
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
  if (!(await port.append(next, circle))) {
    throw refusal(`${file} was not stored`)
  }
  return stored
}

export const storing = (tx: Db, input: Store, actor: string, open: Open): Promise<Stored> => stores(tx, input, actor, open, null)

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
  state: (tx) => stores(tx, { ...input, class: 'none', subject: null }, actor, open, op),
  payload: (v) => ({ ...committed(v, input.name), bytes: request(input).bytes }),
})

// Uploads files of the coop's own, a call of uploads, each its own.
export async function upload(items: readonly Store[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Stored>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => uploading(i, deps.actor, open)))
}
