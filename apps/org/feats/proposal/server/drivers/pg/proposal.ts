import { numbered, type Db, type Read } from '@cella/org-db'
import type { Named, Page, Proposal, Revision } from '../../../shared/models/proposal.ts'

const columns = `p.id, p.title, p.state, p.circle, to_char(p.created, 'YYYY-MM-DD') AS created,
  to_char(p.opened, 'YYYY-MM-DD') AS opened, to_char(p.ended, 'YYYY-MM-DD') AS ended,
  (SELECT max(r.n) FROM proposal.revision r WHERE r.proposal = p.id) AS revision,
  (SELECT count(*) FROM proposal.author a WHERE a.proposal = p.id)::int AS authors`

const order = `array_position(ARRAY['open', 'draft', 'adopted', 'withdrawn'], state), ${numbered('id', 'DESC')}`

// The proposals as the collection lists them: open ones first, then
// drafts, then those ended, the newest first in each.
export const listing: Read = { sql: `SELECT ${columns} FROM proposal.proposal p`, order }

export async function proposals(db: Db): Promise<Proposal[]> {
  const { rows } = await db.query<Proposal>(`SELECT * FROM (SELECT ${columns} FROM proposal.proposal p) x ORDER BY ${order}`)
  return rows
}

// A proposal as its page reads it, with its authors by name, its
// revisions newest first, and what the reader may do with it.
export async function page(db: Db, id: string): Promise<Page | null> {
  const { rows } = await db.query<Omit<Page, 'names' | 'revisions' | 'addable'>>(
    `SELECT ${columns}, p.joint, j.name AS "jointName", c.name AS "circleName", p.motion, p.adopted,
            proposal.authored(p.id, cella.reader(), cella.verdict_date()) AS authoring,
            coalesce(cella.document_hash(p.body) IS DISTINCT FROM (SELECT l.hash FROM proposal.latest l WHERE l.proposal = p.id), false) AS moved
     FROM proposal.proposal p
     JOIN circle.circle c ON c.id = p.circle
     LEFT JOIN circle.circle j ON j.id = p.joint
     WHERE p.id = $1`,
    [id],
  )
  const p = rows[0]
  if (!p) {
    return null
  }
  return { ...p, names: await authors(db, id), revisions: await revisions(db, id), addable: p.authoring ? await addable(db, id) : [] }
}

// A proposal's authors by name, in the order they joined it.
export async function authors(db: Db, id: string): Promise<Named[]> {
  const { rows } = await db.query<Named>(
    `SELECT a.person, coalesce(q.name, a.person) AS name FROM proposal.author a LEFT JOIN person.person q ON q.address = a.person
     WHERE a.proposal = $1 ORDER BY a.joined, q.name`,
    [id],
  )
  return rows
}

// A proposal's revisions, newest first, each with its text as the
// database canonicalised it.
export async function revisions(db: Db, id: string): Promise<Revision[]> {
  const { rows } = await db.query<Revision>(
    `SELECT r.n, r.id, to_char(r.revised, 'YYYY-MM-DD') AS revised, r.note, encode(r.hash, 'hex') AS hash, r.canonical::json AS canonical
     FROM proposal.revision r WHERE r.proposal = $1 ORDER BY r.n DESC`,
    [id],
  )
  return rows
}

// Whom an author may add as another: each person, but one erased or an
// author already, who may discuss the proposal in its circle today, as
// an author's save asks of each who edits it.
export async function addable(db: Db, id: string): Promise<{ value: string; label: string }[]> {
  const { rows } = await db.query<{ value: string; label: string }>(
    `SELECT q.address AS value, q.name AS label FROM person.person q, proposal.proposal p
     WHERE p.id = $1 AND q.name <> 'redacted'
       AND NOT EXISTS (SELECT FROM proposal.author a WHERE a.proposal = p.id AND a.person = q.address)
       AND circle_person.may(q.address, 'discuss', NULL, p.circle, cella.verdict_date())
     ORDER BY q.name, q.address`,
    [id],
  )
  return rows
}

// The circles a new proposal may belong to, and be authored jointly by:
// those the reader reads, by name.
export async function circles(db: Db): Promise<{ value: string; label: string }[]> {
  const { rows } = await db.query<{ value: string; label: string }>('SELECT id AS value, name AS label FROM circle.circle ORDER BY assembly DESC, name')
  return rows
}
