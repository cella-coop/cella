import type { Db, Read } from '@cella/org-db'
import type { Detail, Entry, Head } from '../models/log.ts'

const entry = `l.n::text AS id, l.n::int AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, l.guards,
  l.receipt::int AS receipt, r.at, encode(r.device, 'hex') AS device`

// Every entry with the ids of the records it is about that its reader
// reads, `cella.records(ns)` over the whole log, so each kind of record
// the log names is read once as the reader, never once an entry.
const every = `SELECT ${entry}, coalesce(x.records, '{}') AS records
  FROM cella.log l JOIN cella.receipt r ON r.n = l.receipt
  LEFT JOIN cella.records(ARRAY(SELECT n FROM cella.log)) x ON x.n = l.n`

// The scope every write signature names, as the database is set.
export async function scope(db: Db): Promise<string | null> {
  const { rows } = await db.query<{ scope: string | null }>(`SELECT nullif(current_setting('cella.scope', true), '') AS scope`)
  return rows[0].scope
}

// How many entries the log holds: none before the founding, which the
// shell reads to offer the founding page on an empty log alone.
export async function entered(db: Db): Promise<number> {
  const { rows } = await db.query<{ n: number }>(`SELECT coalesce((SELECT n FROM cella.head), 0)::int AS n`)
  return rows[0].n
}

// The scope as a person reads it: its address, and the coop's name and
// legal name and its logo, an SVG, from its particulars in force
// (`circle.particulars()`); the address stands in for a name none marks.
export async function named(db: Db): Promise<{ address: string | null; name: string | null; legal: string | null; logo: string | null }> {
  const { rows } = await db.query<{ address: string | null; name: string | null; legal: string | null; logo: string | null }>(
    `SELECT nullif(current_setting('cella.scope', true), '') AS address, p.name, p.legal_name AS legal, p.logo
     FROM (SELECT) one LEFT JOIN circle.particulars() p ON true`,
  )
  return rows[0]
}

// The entries as the collection lists them, newest first.
export const listing: Read = {
  sql: every,
  order: 'n DESC',
}

// Every entry, newest first.
export async function entries(db: Db): Promise<Entry[]> {
  const { rows } = await db.query<Entry>(`${every} ORDER BY l.n DESC`)
  return rows
}

export async function detail(db: Db, n: string): Promise<Detail | null> {
  if (!/^\d+$/.test(n)) {
    return null
  }
  const { rows } = await db.query<Omit<Detail, 'texts'>>(
    `SELECT ${entry}, cella.records(l.n) AS records, encode(l.payload, 'hex') AS payload, encode(l.prev, 'hex') AS prev, encode(l.hash, 'hex') AS hash,
            encode(l.sig, 'hex') AS sig, r.nonce, encode(r.request, 'hex') AS request, encode(r.signature, 'hex') AS signature
     FROM cella.log l JOIN cella.receipt r ON r.n = l.receipt WHERE l.n = $1`,
    [n],
  )
  const found = rows[0]
  if (!found) {
    return null
  }
  const texts = await db.query<{ hash: string; body: string }>(
    `SELECT encode(hash, 'hex') AS hash, body FROM cella.guard_text WHERE encode(hash, 'hex') = ANY($1)`,
    [found.guards.map((r) => r.text)],
  )
  const bodies = new Map(texts.rows.map((t) => [t.hash, t.body]))
  return { ...found, texts: found.guards.map((r) => ({ ...r, body: bodies.get(r.text) ?? null })) }
}

// Whether the whole log verifies, its head and the scope's key.
export async function head(db: Db): Promise<Head> {
  const { rows } = await db.query<Head>(
    `SELECT cella.verify_log() AS verified, (SELECT n FROM cella.head)::int AS n, encode(cella.notary_key(), 'hex') AS key,
            nullif(current_setting('cella.scope', true), '') AS scope`,
  )
  return rows[0]
}

// The ids of the records the settled entries `ns` are about, every one of
// them whoever reads, by `cella.named(ns)`: what the shell tells an open
// page of a record changed under it, and returns to no reader, so a write
// by one who cannot read a record still wakes the pages open on it. Only
// ids, so nothing else of an entry's form is read.
export async function about(db: Db, ns: number[]): Promise<string[]> {
  if (!ns.length) {
    return []
  }
  const { rows } = await db.query<{ id: string }>(
    `SELECT DISTINCT x.id FROM cella.named(ARRAY(SELECT n FROM cella.log WHERE n = ANY($1::bigint[]) AND settled)) x`,
    [ns],
  )
  return rows.map((r) => r.id)
}
