import type { Db } from '@cella/org-db'
import type { Bodied, Books, Open } from '../../ports/index.ts'

// Each bodied record's statements, keyed on the record: the read of its
// owning circle, the lock that reads the hash of its saved body, and the
// save that writes it.
const bodies: Record<Bodied, { circle: string; lock: string; save: string }> = {
  account: {
    circle: 'SELECT circle FROM account.account WHERE code = $1',
    lock: `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM account.account WHERE code = $1 FOR UPDATE`,
    save: `UPDATE account.account SET body = $2 WHERE code = $1 RETURNING circle, cella.body_logged('account.account', 'code', code::text, body) AS snapshot`,
  },
  period: {
    circle: 'SELECT circle FROM account.period WHERE month = $1',
    lock: `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM account.period WHERE month = $1 FOR UPDATE`,
    save: `UPDATE account.period SET body = $2 WHERE month = $1 RETURNING circle, cella.body_logged('account.period', 'month', month::text, body) AS snapshot`,
  },
  terms: {
    circle: 'SELECT circle FROM account.terms WHERE id = $1',
    lock: `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM account.terms WHERE id = $1 FOR UPDATE`,
    save: `UPDATE account.terms SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('account.terms', 'id', id::text, body) AS snapshot`,
  },
}

// The Books port over `account.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async open(month) {
    await tx.query('INSERT INTO account.period (month) VALUES ($1) ON CONFLICT DO NOTHING', [month])
  },

  async close(month) {
    const { rows } = await tx.query<{ closed: string }>(
      `UPDATE account.period SET closed = cella.verdict_date() WHERE month = $1
       RETURNING to_char(closed, 'YYYY-MM-DD') AS closed`,
      [month],
    )
    return rows[0]?.closed ?? ''
  },

  async adopt(policy) {
    const made = await tx.query<{ terms: string | null }>('SELECT account.terms_from($1) AS terms', [policy])
    const terms = made.rows[0]?.terms ?? ''
    const { rows } = await tx.query<{ adopted: string }>(`SELECT to_char(adopted, 'YYYY-MM-DD') AS adopted FROM account.terms WHERE id = $1`, [terms])
    return { terms, adopted: rows[0]?.adopted ?? '' }
  },

  async freeze(holder) {
    const { rows } = await tx.query<{ code: string }>(
      'UPDATE account.account SET frozen = true WHERE holder = $1 AND NOT frozen RETURNING code',
      [holder],
    )
    return rows.map((r) => r.code)
  },

  async circles(holder) {
    const { rows } = await tx.query<{ circle: string }>('SELECT DISTINCT circle FROM account.account WHERE holder = $1 ORDER BY circle', [holder])
    return rows.map((r) => r.circle)
  },

  async chart(code, label) {
    const { rows } = await tx.query<{ code: string }>(
      `INSERT INTO account.account (code, label, kind, parent)
       SELECT $1, $2, account.kind_of($1),
              (SELECT p.code FROM account.account p WHERE $1 LIKE p.code || '%' AND p.code <> $1 ORDER BY length(p.code) DESC LIMIT 1)
       WHERE account.kind_of($1) IS NOT NULL AND NOT EXISTS (SELECT FROM account.account a WHERE a.code = $1)
       RETURNING code`,
      [code, label],
    )
    return rows.map((r) => r.code)
  },

  async hold(parent, label, holder) {
    const { rows } = await tx.query<{ code: string }>(
      `INSERT INTO account.account (code, label, kind, parent, holder)
       SELECT p.code || lpad(x.next::text, greatest(2, length(x.next::text)), '0'), $2, p.kind, p.code, $3
       FROM account.account p
       CROSS JOIN LATERAL (
         SELECT coalesce(max(substr(a.code, length(p.code) + 1)::integer), 0) + 1 AS next
         FROM account.account a WHERE a.parent = p.code AND a.code ~ ('^' || p.code || '[0-9]{2,}$')
       ) x
       WHERE p.code = $1
       RETURNING code`,
      [parent, label, holder],
    )
    return rows[0]?.code ?? null
  },

  async lock(record, key) {
    const { rows } = await tx.query<{ replaced: string }>(bodies[record].lock, [key])
    return rows[0]?.replaced ?? ''
  },

  async circle(record, key) {
    const { rows } = await tx.query<{ circle: string }>(bodies[record].circle, [key])
    return rows[0]?.circle ?? null
  },

  async save(record, key, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(bodies[record].save, [key, snapshot])
    return rows[0] ?? null
  },
})
