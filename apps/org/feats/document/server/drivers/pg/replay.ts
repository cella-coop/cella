import { createHash } from 'node:crypto'
import type { Db } from '@cella/org-db'
import { cited, type Evolved } from '../../../shared/models/evolve.ts'

const field = 'document.comment.text'

// Bytes as the comparison reads them: the md5 of the bytes, in hex, as
// the fold's reads give them, so a difference names no snapshot whole.
const md5 = (hex: string) => createHash('md5').update(Buffer.from(hex, 'hex')).digest('hex')

// A JSON value as text, its keys in order at every depth, as two sides
// holding it alike print it alike.
const canon = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canon).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}`
      : JSON.stringify(v ?? null)

// Each way `held`, rows by their key, differs from `want`, rows evolve
// made, named by `what`: a row on one side alone or one unlike its other.
function unlike(what: string, want: Map<string, Record<string, unknown>>, held: Map<string, Record<string, unknown>>): string[] {
  const differ: string[] = []
  for (const [k, w] of want) {
    const keys = Object.keys(w).sort()
    const row = held.get(k)
    const a = JSON.stringify(w, keys)
    const b = row ? JSON.stringify(row, keys) : 'nothing'
    if (a !== b) {
      differ.push(`${what} ${k}: evolved ${a}, folded ${b}`)
    }
  }
  for (const k of held.keys()) {
    if (!want.has(k)) {
      differ.push(`${what} ${k}: folded, and evolved from no entry`)
    }
  }
  return differ
}

const by = <R extends object>(rows: R[], key: (r: R) => string, json: string[] = []) =>
  new Map(rows.map((r) => [key(r), { ...r, ...Object.fromEntries(json.map((c) => [c, canon((r as Record<string, unknown>)[c])])) } as Record<string, unknown>]))

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// documents `db`, a folded scope, holds differ from `state`, evolved from
// its log: a document, update, version, comment, adoption, generation or
// generated document on one side alone or one whose row is unlike its
// other, a version's canonical form, hash and plain text left out, its
// snapshot and an update's bytes compared by their md5, a comment's text
// as `redacted`, as the fold writes it; and a commitment to a comment's
// text the fold applied that evolve does not hold, or one evolve holds
// that the fold did not apply, an erasure taking it from both.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const read = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
  const documents = await read(`SELECT d.id, d.title, d.circle, d.embeds FROM document.document d ORDER BY d.id`)
  const updates = await read(
    `SELECT u.n::float8 AS n, u.receipt::float8 AS receipt, u.document, u.author, to_char(u.at, 'YYYY-MM-DD') AS at, md5(u.bytes) AS bytes, u.circle
     FROM document.update u ORDER BY u.n`,
  )
  const versions = await read(
    `SELECT v.id, v.document, v.n, to_char(v.saved, 'YYYY-MM-DD') AS saved, md5(v.snapshot) AS snapshot, v.frontier, v.vv, v.circle
     FROM document.version v ORDER BY v.id`,
  )
  const comments = await read(
    `SELECT c.id::float8 AS id, c.version, c.author, to_char(c.at, 'YYYY-MM-DD') AS at, c.quote, c.anchor, c.text, c.resolved, c.circle
     FROM document.comment c ORDER BY c.id`,
  )
  const adoptions = await read(
    `SELECT a.n::float8 AS n, a.receipt::float8 AS receipt, a.document, a.version, a.base, to_char(a.adopted, 'YYYY-MM-DD') AS adopted, a.circle
     FROM document.adoption a ORDER BY a.n`,
  )
  const generations = await read(
    `SELECT g.document, g.version, g.motion, to_char(g.day, 'YYYY-MM-DD') AS day, g.circle FROM document.generation g ORDER BY g.version, g.motion`,
  )
  const generated = await read(`SELECT g.document, g.circle, g.template FROM document.generated g ORDER BY g.document`)
  const differ = [
    ...unlike('document', by([...state.documents.values()], (d) => d.id), by(documents, (r) => String(r.id))),
    ...unlike(
      'update',
      by([...state.updates.values()].map((u) => ({ ...u, bytes: md5(u.bytes) })), (u) => String(u.n)),
      by(updates, (r) => String(r.n)),
    ),
    ...unlike(
      'version',
      by([...state.versions.values()].map((v) => ({ ...v, snapshot: md5(v.snapshot) })), (v) => v.id, ['frontier', 'vv']),
      by(versions, (r) => String(r.id), ['frontier', 'vv']),
    ),
    ...unlike(
      'comment',
      by([...state.comments.values()].map((c) => ({ ...c, text: 'redacted' })), (c) => String(c.id), ['anchor']),
      by(comments, (r) => String(r.id), ['anchor']),
    ),
    ...unlike('adoption', by([...state.adoptions.values()], (a) => String(a.n)), by(adoptions, (r) => String(r.n))),
    ...unlike('generation', by([...state.generations.values()], cited), by(generations, (r) => cited(r as { version: string; motion: string }))),
    ...unlike('generated', by([...state.generated.values()], (g) => g.document, ['template']), by(generated, (r) => String(r.document), ['template'])),
  ]
  const made = new Set(
    [...state.comments.values()].flatMap((c) => (c.text.commitment ? [`${c.author} ${c.text.n} ${c.text.commitment}`] : [])),
  )
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = $1`,
    [field],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${field} ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${field} ${c}: evolved, and not folded`)
    }
  }
  return differ
}
