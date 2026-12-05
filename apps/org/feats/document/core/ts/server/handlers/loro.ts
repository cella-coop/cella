import { canonical, createDoc, type Block, type Canon, type LoroDoc } from '@cella/org-body/models'
import type { Frontier } from '../../shared/models/document.ts'
import type { Documents } from '../ports/index.ts'

// Each reaches the database only through the Documents port, opened on
// the write's transaction or, for reading, on the database.

// The draft: every update the document holds, merged. Loro merges updates
// in any order to the same document, so receipt order is only for reading.
export async function merged(documents: Documents, document: string): Promise<LoroDoc> {
  const updates = await documents.updates(document)
  const doc = createDoc()
  if (updates.length) {
    doc.importBatch(updates)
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
export async function draft(documents: Documents, document: string): Promise<Canon> {
  return canonical(await merged(documents, document))
}

// The draft's embeds as the document's Refs in the role `embeds`, each
// once, as its entry restates them in core's reference index
// (architecture.md, "Embeds"), and as its row keeps them, its `embeds`,
// which this sets, so a founding carrying the document in states them
// from its rows: an embed with no record chosen yet is none, nor one of
// a kind no slice keeps, its feat retired or pruned, which stays in the
// draft and draws as unavailable.
export async function embedding(documents: Documents, document: string, canon: Canon): Promise<{ from: string; role: 'embeds'; to: string[] }[]> {
  const kept = await documents.kinds()
  const to = new Set<string>()
  const walk = (bs: Block[]) =>
    bs.forEach((b) => {
      if (b.type === 'embed' && b.ref && kept.has(String(b.embed))) {
        to.add(`${b.embed}/${b.ref}`)
      }
      walk(b.children ?? [])
    })
  walk(canon.blocks)
  if (!(await documents.embeds(document, [...to]))) {
    throw new Error(`no document ${document} to restate the embeds of`)
  }
  return [{ from: `documents/${document}`, role: 'embeds', to: [...to] }]
}

// The draft's updates as a write merges them: every update the document
// holds, and which, by number, so the write can take in those committed
// since, once it holds the document.
export async function reading(documents: Documents, document: string): Promise<{ doc: LoroDoc; seen: string[] }> {
  const rows = await documents.numbered(document)
  const doc = createDoc()
  if (rows.length) {
    doc.importBatch(rows.map((r) => r.bytes))
  }
  return { doc, seen: rows.map((r) => r.n) }
}

// Holds the document for the rest of the write's transaction, so writes
// restating its embeds take turns, each after the last has committed, and
// merges into `doc` the updates committed since `seen` was read, its own
// among them once appended: the draft as the log will hold it, whose
// embeds the write restates whole.
export async function holding(documents: Documents, document: string, doc: LoroDoc, seen: string[]): Promise<LoroDoc> {
  await documents.hold(document)
  const since = await documents.since(document, seen)
  if (since.length) {
    doc.importBatch(since)
  }
  return doc
}
