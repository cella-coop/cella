import type { Db } from '@cella/org-db'
import type { Fragment } from '@cella/org-body/models'
import type { Appended, Documents, Kept, Open } from '../../ports/index.ts'

// The Documents port over `document.*`, on a write's transaction, or on
// the database for what a write reads before it.
export const postgres: Open = (tx: Db): Documents => ({
  async taken(id) {
    const taken = await tx.query('SELECT FROM document.document WHERE id = $1', [id])
    return Boolean(taken.rowCount)
  },

  async start(id, title, circle) {
    const started = await tx.query<{ circle: string }>(
      'INSERT INTO document.document (id, title, circle) VALUES ($1, $2, coalesce($3, circle.assembly())) RETURNING circle',
      [id, title, circle],
    )
    return started.rows[0].circle
  },

  async append(document, author, bytes) {
    const { rows } = await tx.query<Appended>(
      `INSERT INTO document.update (receipt, document, author, at, bytes)
       VALUES (cella.receipt(), $1, $2, cella.verdict_date(), $3)
       RETURNING receipt, encode(cella.digest(bytes), 'hex') AS digest, n, encode(bytes, 'hex') AS update, circle`,
      [document, author, bytes],
    )
    return rows[0]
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

  async embeds(document, to) {
    const set = await tx.query('UPDATE document.document SET embeds = $2 WHERE id = $1', [document, to])
    return set.rowCount === 1
  },

  async save(document, snapshot, frontier, vv) {
    const { rows } = await tx.query<Kept>(
      `INSERT INTO document.version (document, saved, snapshot, frontier, vv)
       VALUES ($1, cella.verdict_date(), $2, $3, $4)
       RETURNING id, n, encode(hash, 'hex') AS hash, encode(snapshot, 'hex') AS snapshot, circle`,
      [document, snapshot, JSON.stringify(frontier), JSON.stringify(vv)],
    )
    return rows[0]
  },

  async snapshot(version) {
    const { rows } = await tx.query<{ snapshot: Uint8Array }>('SELECT snapshot FROM document.version WHERE id = $1', [version])
    return rows[0] ? new Uint8Array(rows[0].snapshot) : null
  },

  async comment(version, author, quote, anchor, text) {
    const { rows } = await tx.query<{ id: string; circle: string }>(
      `INSERT INTO document.comment (version, author, at, quote, anchor, text)
       VALUES ($1, $2, cella.verdict_date(), $3, $4, $5)
       RETURNING id, circle`,
      [version, author, quote, anchor && JSON.stringify(anchor), text],
    )
    return { id: Number(rows[0].id), circle: rows[0].circle }
  },

  async adopt(document, version, base) {
    const { rows } = await tx.query<{ receipt: string; n: string; adopted: string; hash: string | null }>(
      `INSERT INTO document.adoption (receipt, document, version, base, adopted)
       VALUES (cella.receipt(), $1, $2, $3, cella.verdict_date())
       RETURNING receipt, n, to_char(adopted, 'YYYY-MM-DD') AS adopted,
         (SELECT encode(v.hash, 'hex') FROM document.version v WHERE v.id = $2 AND v.document = $1) AS hash`,
      [document, version, base],
    )
    return rows[0]
  },

  async generated(document) {
    const found = await tx.query<{ circle: string; template: Fragment[] }>('SELECT circle, template FROM document.generated WHERE document = $1', [document])
    return found.rows[0] ?? null
  },

  async reads(document, day) {
    const reads = await tx.query<{ day: string | null }>(
      `SELECT to_char(document.reads((SELECT a.version FROM document.adopted a WHERE a.document = $1), $2::date), 'YYYY-MM-DD') AS day`,
      [document, day],
    )
    return reads.rows[0].day
  },

  async generation(document, version, motion, day) {
    await tx.query(
      `INSERT INTO document.generation (document, version, motion, day) VALUES ($1, $2, $3, $4)`,
      [document, version, motion, day],
    )
  },

  async supersede(document, version) {
    const adopted = await tx.query<{ receipt: string; n: string; adopted: string; base: string | null }>(
      `INSERT INTO document.adoption (receipt, document, version, base, adopted)
       VALUES (cella.receipt(), $1, $2, (SELECT a.version FROM document.adopted a WHERE a.document = $1), cella.verdict_date())
       RETURNING receipt, n, to_char(adopted, 'YYYY-MM-DD') AS adopted, base`,
      [document, version],
    )
    return adopted.rows[0]
  },
})
