import type { Db, Read } from '@cella/org-db'
import { b64, canonical, hash, type Canon } from '@cella/org-body/models'
import type { Listed, Note, Page, Shown, Update, Version } from '../../../shared/models/document.ts'
import { merged } from '../../handlers/loro.ts'
import { postgres } from './documents.ts'

const listed = (adopted: string) => `SELECT d.id, d.title, d.circle, (SELECT count(*)::int FROM document.version v WHERE v.document = d.id) AS versions,
  ${adopted} AS adopted, (SELECT to_char(max(at), 'YYYY-MM-DD') FROM document.update u WHERE u.document = d.id) AS edited
  FROM document.document d LEFT JOIN document.adopted a ON a.document = d.id`

// The documents as the collection lists them, by title, each with the
// version adopted, or "not adopted", as its badge shows it.
export const listing: Read = {
  sql: listed(`coalesce(a.version, 'not adopted')`),
  order: 'title',
}

export async function documents(db: Db): Promise<Listed[]> {
  const { rows } = await db.query<Listed>(`${listed('a.version')} ORDER BY d.title`)
  return rows
}

// The documents of the ids it reads, each as its page draws it, in the
// order of the ids; one the reader cannot read or that is not there is
// left out.
export async function document(db: Db, ids: readonly string[]): Promise<Page[]> {
  if (!ids.length) {
    return []
  }
  const found = await db.query<{ id: string; title: string; adopted: string | null; generated: string | null }>(
    `SELECT d.id, d.title, a.version AS adopted, g.circle AS generated
     FROM document.document d LEFT JOIN document.adopted a ON a.document = d.id
     LEFT JOIN document.generated g ON g.document = d.id WHERE d.id = ANY($1)`,
    [ids],
  )
  const ds = found.rows
  if (!ds.length) {
    return []
  }
  const which = ds.map((d) => d.id)
  const versions = await db.query<Version & { document: string }>(
    `SELECT v.document, v.id, v.n, to_char(v.saved, 'YYYY-MM-DD') AS saved, encode(v.hash, 'hex') AS hash, v.id = a.version AS adopted
     FROM document.version v LEFT JOIN document.adopted a ON a.document = v.document WHERE v.document = ANY($1) ORDER BY v.n DESC`,
    [which],
  )
  const comments = await db.query<Note & { document: string }>(
    `SELECT v.document, c.id::text AS id, c.version, c.author, to_char(c.at, 'YYYY-MM-DD') AS at, c.quote, c.text, c.resolved, c.anchor
     FROM document.comment c JOIN document.version v ON v.id = c.version WHERE v.document = ANY($1) ORDER BY c.id DESC`,
    [which],
  )
  const updates = await db.query<Update & { document: string }>(
    `SELECT document, receipt::text AS id, receipt::int AS receipt, author, to_char(at, 'YYYY-MM-DD') AS at
     FROM document.update WHERE document = ANY($1) ORDER BY receipt DESC, n DESC`,
    [which],
  )
  const of = <R extends { document: string }>(rows: R[], id: string) => rows.filter((r) => r.document === id).map(({ document: _, ...r }) => r)
  const pages = new Map<string, Page>()
  for (const d of ds) {
    const doc = await merged(postgres(db), d.id)
    pages.set(d.id, {
      id: d.id,
      title: d.title,
      adopted: d.adopted,
      generated: d.generated,
      snapshot: b64.encode(doc.export({ mode: 'snapshot' })),
      draft: canonical(doc),
      hash: hash(doc),
      versions: of(versions.rows, d.id),
      comments: of(comments.rows, d.id),
      updates: of(updates.rows, d.id),
    })
  }
  return ids.flatMap((id) => pages.get(id) ?? [])
}

// The versions of the ids it reads, as the database canonicalised and
// hashed them, in the order of the ids; one not there is left out.
export async function shown(db: Db, versions: readonly string[]): Promise<Shown[]> {
  const { rows } = await db.query<{ id: string; document: string; hash: string; canonical: string }>(
    `SELECT id, document, encode(hash, 'hex') AS hash, canonical FROM document.version WHERE id = ANY($1)`,
    [versions],
  )
  const byId = new Map(rows.map((v) => [v.id, { id: v.id, document: v.document, hash: v.hash, canonical: JSON.parse(v.canonical) as Canon }]))
  return versions.flatMap((id) => byId.get(id) ?? [])
}
