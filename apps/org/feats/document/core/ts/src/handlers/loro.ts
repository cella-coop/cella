import type { Db } from '@cella/org-db'
import { canonical, createDoc, type Block, type Canon, type LoroDoc } from '@cella/org-body/models'
import type { Frontier } from '../models/document.ts'

// The draft: every update the document holds, merged. Loro merges updates
// in any order to the same document, so receipt order is only for reading.
export async function merged(db: Db, document: string): Promise<LoroDoc> {
  const { rows } = await db.query<{ bytes: Uint8Array }>(
    'SELECT bytes FROM document.update WHERE document = $1 ORDER BY receipt, n',
    [document],
  )
  const doc = createDoc()
  if (rows.length) {
    doc.importBatch(rows.map((r) => new Uint8Array(r.bytes)))
  }
  return doc
}

// A snapshot of the document as it stood at a frontier: what a version
// keeps, and what the database canonicalises and hashes.
export function snapshot(doc: LoroDoc, frontier?: Frontier): Uint8Array {
  const at = frontier ? doc.forkAt(frontier) : doc
  return at.export({ mode: 'snapshot' })
}

// The draft's canonical form, merged from every update.
export async function draft(db: Db, document: string): Promise<Canon> {
  return canonical(await merged(db, document))
}

// The draft's embeds as the document's Refs in the role `embeds`, each
// once, as its entry restates them in core's reference index
// (architecture.md, "Embeds"): an embed with no record chosen yet is
// none, nor one of a kind no slice keeps, its feat retired or pruned,
// which stays in the draft and draws as unavailable.
export async function embedding(db: Db, document: string, canon: Canon): Promise<{ from: string; role: 'embeds'; to: string[] }[]> {
  const kept = new Set((await db.query<{ kind: string }>('SELECT kind FROM cella.ref_kind')).rows.map((r) => r.kind))
  const to = new Set<string>()
  const walk = (bs: Block[]) =>
    bs.forEach((b) => {
      if (b.type === 'embed' && b.ref && kept.has(String(b.embed))) {
        to.add(`${b.embed}/${b.ref}`)
      }
      walk(b.children ?? [])
    })
  walk(canon.blocks)
  return [{ from: `documents/${document}`, role: 'embeds', to: [...to] }]
}

// What a write changed of the draft's embeds, as the document's Refs in
// the role `embeds`: those its update added and those it removed, from
// the draft just before it to the draft with it, both read inside its
// transaction, a draft with no canonical form yet holding none. A
// confluent edit restates its change, never the whole set, so two
// concurrent edits each adding an embed keep both in the index, and one
// that touches no embed changes none.
export async function embedChange(db: Db, document: string, before: Canon | null, after: Canon): Promise<{ from: string; role: 'embeds'; add: string[]; drop: string[] }[]> {
  const was = before ? (await embedding(db, document, before))[0] : { to: [] as string[] }
  const [is] = await embedding(db, document, after)
  const add = is.to.filter((r) => !was.to.includes(r))
  const drop = was.to.filter((r) => !is.to.includes(r))
  return add.length || drop.length ? [{ from: `documents/${document}`, role: 'embeds', add, drop }] : []
}
