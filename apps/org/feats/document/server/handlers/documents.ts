import { refusal, type Db } from '@cella/org-db'
import { decide, words } from '@cella/org-models'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { By, Loaded, Open } from '../ports/index.ts'

// What document's handlers share as each loads, decides, evolves and
// appends (architecture/code.md, "Handlers"): the document the load must
// find, as its reader loads it, the decide by document's rules, and the command read as the
// domain event its entry will be. The guards still judge the write as
// the notary settles it, the authority.

// Bytes in hex, as the log keeps a document's text and evolve holds it.
export const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')

// The document the load found, refused where there is none.
export const found = (loaded: Loaded, document: string) => {
  const d = loaded.state.documents.get(document)
  if (!d) {
    throw refusal(`no document ${document}`)
  }
  return d
}

// A document as its reader loads it, before the write's transaction, with
// the version named where one is: one not there, or one they cannot read,
// refused in the same words, so a refusal never tells that a document
// exists.
export const loading = (open: Open, document: string, version?: string) => async (db: Db): Promise<Loaded> => {
  const loaded = await open(db).load({ document, version })
  found(loaded, document)
  return loaded
}

// A version and its document as its reader loads them, before the write's
// transaction: one not there, or one they cannot read, refused in the
// same words.
export const loadingVersion = (open: Open, version: string) => async (db: Db): Promise<Loaded> => {
  const loaded = await open(db).load({ version })
  if (!loaded.state.versions.has(version)) {
    throw refusal(`no version ${version}`)
  }
  return loaded
}

// The document where it is generated, as `document.handmade` and
// `document.generates` read it.
export const generated = (s: Evolved, document: string) => (s.generated.has(document) ? document : null)

// Judges the command by document's rules over what they read of it, so a
// write they refuse is refused before anything is written, in the
// rule's words, its reason and its fix, each `{field}` the value
// `state` holds, as its guard says them.
export const judged = <S extends object>(op: string, state: S): void => {
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
}

// The state after the command, read as the event its entry will be, by
// the actor on the verdict date.
export const evolved = (s: Evolved, op: string, actor: string, by: By, payload: Record<string, unknown>): Evolved =>
  evolve(s, event({ n: 0, op, actor, date: by.today, payload, v: versions })!)
