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
// (architecture.md, "Embeds"), and as its row keeps them, its `embeds`,
// which this sets, so a founding carrying the document in states them
// from its rows: an embed with no record chosen yet is none, nor one of
// a kind no slice keeps, its feat retired or pruned, which stays in the
// draft and draws as unavailable.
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
  const set = await db.query('UPDATE document.document SET embeds = $2 WHERE id = $1', [document, [...to]])
  if (set.rowCount !== 1) {
    throw new Error(`no document ${document} to restate the embeds of`)
  }
  return [{ from: `documents/${document}`, role: 'embeds', to: [...to] }]
}

// Holds the document until the write's transaction ends: every write
// restating its embeds takes this turn, so each reads the draft as the
// last one committed it, and the log keeps their entries in that order.
export async function hold(tx: Db, document: string): Promise<void> {
  await tx.query(`SELECT pg_advisory_xact_lock(hashtext('document.update'), hashtext($1))`, [document])
}

// The draft's updates as a write merges them: every update the document
// holds, and which, by number, so the write can take in those committed
// since, once it holds the document.
export async function reading(db: Db, document: string): Promise<{ doc: LoroDoc; seen: string[] }> {
  const { rows } = await db.query<{ n: string; bytes: Uint8Array }>(
    'SELECT n::text AS n, bytes FROM document.update WHERE document = $1 ORDER BY receipt, n',
    [document],
  )
  const doc = createDoc()
  if (rows.length) {
    doc.importBatch(rows.map((r) => new Uint8Array(r.bytes)))
  }
  return { doc, seen: rows.map((r) => r.n) }
}

// Holds the document for the rest of the write's transaction, so writes
// restating its embeds take turns, each after the last has committed, and
// merges into `doc` the updates committed since `seen` was read, its own
// among them once appended: the draft as the log will hold it, whose
// embeds the write restates whole.
export async function holding(tx: Db, document: string, doc: LoroDoc, seen: string[]): Promise<LoroDoc> {
  await hold(tx, document)
  const { rows } = await tx.query<{ bytes: Uint8Array }>(
    'SELECT bytes FROM document.update WHERE document = $1 AND NOT (n = ANY($2::bigint[])) ORDER BY receipt, n',
    [document, seen],
  )
  if (rows.length) {
    doc.importBatch(rows.map((r) => new Uint8Array(r.bytes)))
  }
  return doc
}
