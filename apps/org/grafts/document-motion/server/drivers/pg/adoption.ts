import type { Db } from '@cella/org-db'
import { shown } from '@cella/org-document/api'
import type { Adopting, Asked, OnMotion, OnDocument, Pinned } from '../../../shared/models/adoption.ts'

// What motions ask to adopt, for each of the motions or documents it
// reads, in their order.
export async function asked(db: Db, by: 'motion' | 'document', ids: readonly string[]): Promise<Asked[][]> {
  const { rows } = await db.query<Asked>(
    `SELECT a.motion || '/' || a.document AS id, a.motion, d.title, a.document, a.version, encode(a.hash, 'hex') AS hash,
            (SELECT to_char(x.adopted, 'YYYY-MM-DD') FROM document.adoptions x
             JOIN document.versions v ON v.id = x.version
             WHERE x.document = a.document AND v.hash = a.hash
             ORDER BY x.receipt DESC LIMIT 1) AS adopted
     FROM document_motion.adoption a JOIN motion.docket d ON d.id = a.motion
     WHERE a.${by} = ANY($1::text[])
     ORDER BY a.motion DESC`,
    [ids],
  )
  return ids.map((id) => rows.filter((r) => r[by] === id))
}

// The versions a new motion may adopt, as its New form offers them:
// every saved version of every document, newest first, by its document's
// title.
export async function versions(db: Db): Promise<{ value: string; label: string }[]> {
  const { rows } = await db.query<{ value: string; label: string }>(
    `SELECT v.id AS value, d.title || ', version ' || v.n AS label
     FROM document.versions v JOIN document.written d ON d.id = v.document
     ORDER BY d.title, v.n DESC`,
  )
  return rows
}

// The versions an option of a new motion may pin, as its New form offers
// them, the versions it may adopt: each by its document's Ref, its id and
// its canonical hash in hex, the three the option names, in one value.
export async function pins(db: Db): Promise<{ value: string; label: string }[]> {
  const { rows } = await db.query<{ value: string; label: string }>(
    `SELECT 'documents/' || v.document || ' ' || v.id || ' ' || encode(v.hash, 'hex') AS value, d.title || ', version ' || v.n AS label
     FROM document.versions v JOIN document.written d ON d.id = v.document
     ORDER BY d.title, v.n DESC`,
  )
  return rows
}

// Each document's page, for each of the documents it reads, in their
// order: the motions adopting it.
export async function onDocument(db: Db, documents: readonly string[]): Promise<OnDocument[]> {
  return (await asked(db, 'document', documents)).map((a) => ({ asked: a }))
}

// Each motion's page, for each of the motions it reads, in their order:
// its adoptions, each version in full and the version it would replace,
// and the documents its discussion links. The versions and their
// documents are read once for every motion together.
export async function onMotion(db: Db, motions: readonly string[]): Promise<OnMotion[]> {
  const asking = await asked(db, 'motion', motions)
  const all = asking.flat()
  const full = new Map((await shown(db, [...new Set(all.map((a) => a.version))])).map((v) => [v.id, v]))
  const { rows } = await db.query<{ id: string; title: string; current: string | null }>(
    `SELECT d.id, d.title, (SELECT version FROM document.adopted x WHERE x.document = d.id) AS current
     FROM document.written d WHERE d.id = ANY($1::text[])`,
    [[...new Set(all.map((a) => a.document))]],
  )
  const documents = new Map(rows.map((r) => [r.id, r]))
  const links = await linked(db, motions)
  const pins = await pinning(db, motions)
  return asking.map((as, i) => ({
    pinned: pins[i],
    adopting: as.flatMap((a): Adopting[] => {
      const [v, d] = [full.get(a.version), documents.get(a.document)]
      return v && d ? [{ ...a, name: d.title, canonical: v.canonical, current: d.current }] : []
    }),
    linked: links[i],
  }))
}

// The documents each motion's options link, for each of the motions it
// reads, in their order: each option's number and the version it pins,
// with the document read as its reader, none where they read no document
// of its circle, which the page shows as Restricted.
export async function pinning(db: Db, motions: readonly string[]): Promise<OnMotion['pinned'][]> {
  const { rows } = await db.query<Pinned & { motion: string }>(
    `SELECT o.motion, o.n, o.version, d.id AS document, d.title
     FROM motion.options o
     LEFT JOIN document.written d ON 'documents/' || d.id = o.link
     WHERE o.motion = ANY($1::text[]) AND o.link LIKE 'documents/%'
     ORDER BY o.motion, o.n`,
    [motions],
  )
  return motions.map((id) => rows.filter((r) => r.motion === id).map(({ motion: _, ...r }) => r))
}

// The documents each motion's messages link, for each of the motions it
// reads, in their order, by the reference each gives: a document's id or
// a version's.
export async function linked(db: Db, motions: readonly string[]): Promise<OnMotion['linked'][]> {
  const { rows } = await db.query<{ motion: string; ref: string; document: string; title: string }>(
    `SELECT DISTINCT m.motion, l.ref, d.id AS document, d.title
     FROM motion.messages m
     CROSS JOIN LATERAL unnest(m.links) AS l(ref)
     JOIN document.written d ON d.id = document_motion.linked(l.ref)
     WHERE m.motion = ANY($1::text[])`,
    [motions],
  )
  return motions.map((id) => Object.fromEntries(rows.filter((r) => r.motion === id).map((r) => [r.ref, { document: r.document, title: r.title }])))
}
