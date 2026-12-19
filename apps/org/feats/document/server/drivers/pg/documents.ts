import type { Db } from '@cella/org-db'
import type { AdoptionRow, DocRow, Evolved, GeneratedRow, VersionRow } from '../../../shared/models/evolve.ts'
import { empty } from '../../../shared/models/evolve.ts'
import type { By, Documents, Loaded, Open } from '../../ports/index.ts'

// Who writes, as the notary reads it: the verdict date and the write's
// receipt.
const by = `to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today, cella.receipt()::float8 AS receipt`

// Each row's columns as evolve holds them: a version's snapshot in hex
// and without its canonical form, hash or plain text.
const document = 'd.id, d.title, d.circle, d.embeds'
const version = `v.id, v.document, v.n, to_char(v.saved, 'YYYY-MM-DD') AS saved, encode(v.snapshot, 'hex') AS snapshot, v.frontier, v.vv, v.circle`
const adoption = `a.n::float8 AS n, a.receipt::float8 AS receipt, a.document, a.version, a.base, to_char(a.adopted, 'YYYY-MM-DD') AS adopted, a.circle`

// Each identity a number is reserved from.
const identity = { update: ['document.update', 'n'], comment: ['document.comment', 'id'], adoption: ['document.adoption', 'n'] } as const

// The state evolve starts from, holding the rows read.
const holding = (d: DocRow | null, v: VersionRow | null, a: AdoptionRow | null, g: GeneratedRow | null): Evolved => {
  const s = empty()
  if (d) {
    s.documents.set(d.id, d)
  }
  if (v) {
    s.versions.set(v.id, v)
  }
  if (a) {
    s.adoptions.set(a.n, a)
  }
  if (g) {
    s.generated.set(g.document, g)
  }
  return s
}

// The rows of `next` that `from` lacks.
const added = <K, R>(next: Map<K, R>, from: Map<K, R>): R[] => [...next].filter(([k]) => !from.has(k)).map(([, r]) => r)

// The Documents port over `document.*`, on the reader's connection for a
// load and for what a write reads before it, and on a write's transaction
// for the rest.
export const postgres: Open = (tx: Db): Documents => ({
  async claim(id, circle) {
    const { rows } = await tx.query<{ d: DocRow | null; circle: string } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT ${document} FROM document.document d WHERE d.id = $1) r) AS d,
         coalesce($2, circle.assembly()) AS circle, ${by}`,
      [id, circle],
    )
    const { d, circle: named, today, receipt } = rows[0]
    return { state: holding(d, null, null, null), circle: named, by: { today, receipt } }
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // document or a version its reader cannot read is none.
  async load(at) {
    const { rows } = await tx.query<{ d: DocRow | null; v: VersionRow | null; a: AdoptionRow | null; g: GeneratedRow | null; hash: string | null }>(
      `WITH v AS (SELECT ${version}, encode(v.hash, 'hex') AS hash FROM document.version v WHERE v.id = $2),
         d AS (SELECT ${document} FROM document.document d WHERE d.id = coalesce($1, (SELECT v.document FROM v))),
         a AS (SELECT ${adoption} FROM document.adoption a WHERE a.document = (SELECT d.id FROM d) ORDER BY a.receipt DESC, a.n DESC LIMIT 1),
         g AS (SELECT g.document, g.circle, g.template FROM document.generated g WHERE g.document = (SELECT d.id FROM d))
       SELECT (SELECT row_to_json(d) FROM d) AS d,
         (SELECT row_to_json(r) FROM (SELECT v.id, v.document, v.n, v.saved, v.snapshot, v.frontier, v.vv, v.circle FROM v) r) AS v,
         (SELECT v.hash FROM v) AS hash, (SELECT row_to_json(a) FROM a) AS a, (SELECT row_to_json(g) FROM g) AS g`,
      [at.document ?? null, at.version ?? null],
    )
    const { d, v, a, g, hash } = rows[0]
    return { state: holding(d, v, a, g), adopted: a?.version ?? null, hash }
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  async number(of) {
    const [table, column] = identity[of]
    const { rows } = await tx.query<{ n: number }>('SELECT nextval(pg_get_serial_sequence($1, $2))::float8 AS n', [table, column])
    return rows[0].n
  },

  async next(document) {
    const { rows } = await tx.query<{ n: number }>('SELECT coalesce(max(v.n), 0) + 1 AS n FROM document.version v WHERE v.document = $1', [document])
    return rows[0].n
  },

  async updates(document) {
    const { rows } = await tx.query<{ bytes: Uint8Array }>(
      'SELECT bytes FROM document.update WHERE document = $1 ORDER BY receipt, n',
      [document],
    )
    return rows.map((r) => new Uint8Array(r.bytes))
  },

  async numbered(document) {
    const { rows } = await tx.query<{ n: string; bytes: Uint8Array }>(
      'SELECT n::text AS n, bytes FROM document.update WHERE document = $1 ORDER BY receipt, n',
      [document],
    )
    return rows.map((r) => ({ n: r.n, bytes: new Uint8Array(r.bytes) }))
  },

  async since(document, seen) {
    const { rows } = await tx.query<{ bytes: Uint8Array }>(
      'SELECT bytes FROM document.update WHERE document = $1 AND NOT (n = ANY($2::bigint[])) ORDER BY receipt, n',
      [document, seen],
    )
    return rows.map((r) => new Uint8Array(r.bytes))
  },

  async hold(document) {
    await tx.query(`SELECT pg_advisory_xact_lock(hashtext('document.update'), hashtext($1))`, [document])
  },

  async kinds() {
    return new Set((await tx.query<{ kind: string }>('SELECT kind FROM cella.ref_kind')).rows.map((r) => r.kind))
  },

  async snapshot(version) {
    const { rows } = await tx.query<{ snapshot: Uint8Array }>('SELECT snapshot FROM document.version WHERE id = $1', [version])
    return rows[0] ? new Uint8Array(rows[0].snapshot) : null
  },

  async reads(document, day) {
    const reads = await tx.query<{ day: string | null }>(
      `SELECT to_char(document.reads((SELECT a.version FROM document.adopted a WHERE a.document = $1), $2::date), 'YYYY-MM-DD') AS day`,
      [document, day],
    )
    return reads.rows[0].day
  },

  // Each row in the order its keys need it: a document before its
  // updates and versions, a version before its comments, generation and
  // adoption; the adoption last, where the binding version is still the
  // one loaded.
  async append(next, from: Loaded, text) {
    const was = from.state
    let digest: string | null = null
    let hash: string | null = null
    for (const d of added(next.documents, was.documents)) {
      await tx.query('INSERT INTO document.document (id, title, circle, embeds) VALUES ($1, $2, $3, $4)', [d.id, d.title, d.circle, d.embeds])
    }
    for (const u of added(next.updates, was.updates)) {
      const { rows } = await tx.query<{ digest: string }>(
        `INSERT INTO document.update (n, receipt, document, author, at, bytes) OVERRIDING SYSTEM VALUE
         VALUES ($1, $2, $3, $4, $5, decode($6, 'hex')) RETURNING encode(cella.digest(bytes), 'hex') AS digest`,
        [u.n, u.receipt, u.document, u.author, u.at, u.bytes],
      )
      digest = rows[0].digest
    }
    for (const v of added(next.versions, was.versions)) {
      const { rows } = await tx.query<{ hash: string }>(
        `INSERT INTO document.version (document, n, saved, snapshot, frontier, vv)
         VALUES ($1, $2, $3, decode($4, 'hex'), $5, $6) RETURNING encode(hash, 'hex') AS hash`,
        [v.document, v.n, v.saved, v.snapshot, JSON.stringify(v.frontier), JSON.stringify(v.vv)],
      )
      hash = rows[0].hash
    }
    for (const c of added(next.comments, was.comments)) {
      await tx.query(
        `INSERT INTO document.comment (id, version, author, at, quote, anchor, text) OVERRIDING SYSTEM VALUE
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [c.id, c.version, c.author, c.at, c.quote, c.anchor === null ? null : JSON.stringify(c.anchor), text],
      )
    }
    for (const g of added(next.generations, was.generations)) {
      await tx.query('INSERT INTO document.generation (document, version, motion, day) VALUES ($1, $2, $3, $4)', [g.document, g.version, g.motion, g.day])
    }
    for (const [id, d] of next.documents) {
      const before = was.documents.get(id)
      if (before && JSON.stringify(before.embeds) !== JSON.stringify(d.embeds)) {
        await tx.query('UPDATE document.document SET embeds = $2 WHERE id = $1', [id, d.embeds])
      }
    }
    for (const a of added(next.adoptions, was.adoptions)) {
      const adopted = await tx.query(
        `INSERT INTO document.adoption (n, receipt, document, version, base, adopted) OVERRIDING SYSTEM VALUE
         SELECT $1::bigint, $2::bigint, $3::text, $4::text, $5::text, $6::date
         WHERE (SELECT b.version FROM document.adopted b WHERE b.document = $3::text) IS NOT DISTINCT FROM $7::text`,
        [a.n, a.receipt, a.document, a.version, a.base, a.adopted, from.adopted],
      )
      if (adopted.rowCount !== 1) {
        return null
      }
    }
    return { digest, hash }
  },
})
