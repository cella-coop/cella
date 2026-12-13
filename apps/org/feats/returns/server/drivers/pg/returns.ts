import type { Db } from '@cella/org-db'
import type { Copied } from '../../../shared/models/evolve.ts'
import type { Bodied, By, Made, Open, Returns, Rule } from '../../ports/index.ts'

// Who writes and the verdict date, as each load reads them.
const by = `coalesce(current_setting('cella.actor', true), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// Each bodied record's statements, keyed on the record: the lock that
// reads the hash of its saved body, and the save that writes it.
const bodies: Record<Bodied, { lock: string; save: string }> = {
  terms: {
    lock: `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM returns.terms WHERE id = $1 FOR UPDATE`,
    save: `UPDATE returns.terms SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('returns.terms', 'id', id::text, body) AS snapshot`,
  },
  distribution: {
    lock: `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM returns.distribution WHERE id = $1 FOR UPDATE`,
    save: `UPDATE returns.distribution SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('returns.distribution', 'id', id::text, body) AS snapshot`,
  },
}

// The Returns port over `returns.terms`, `returns.distribution`,
// `returns.share` and `returns.part`, on a write's transaction.
export const postgres: Open = (tx: Db): Returns => ({
  // What the rule would make its terms of, read as `returns.terms_from`
  // reads it: a rule of the register that marks a value of this feat's.
  async loadRule(policy) {
    const { rows } = await tx.query<{ terms: Copied | null; rule: Rule | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (
                 SELECT t.id, t.policy, to_char(t.adopted, 'YYYY-MM-DD') AS adopted FROM returns.terms t WHERE t.policy = $1) r) AS terms,
              (SELECT row_to_json(r) FROM (
                 SELECT to_char(p.adopted, 'YYYY-MM-DD') AS adopted FROM policy.policy p
                 WHERE p.id = $1 AND p.kind = 'rule' AND returns.reads(returns.marked_by(p.id))) r) AS rule,
              ${by}`,
      [policy],
    )
    const { terms, rule, actor, today } = rows[0]
    return { terms, rule, by: { actor, today } }
  },

  async appendTerms(policy) {
    const { rows } = await tx.query<{ terms: string | null }>('SELECT returns.terms_from($1) AS terms', [policy])
    return rows[0]?.terms ?? ''
  },

  // A year with no adopted terms takes `mix` as a placeholder, which
  // never stands: `returns.drafts` refuses the write.
  async draft(year, surplus) {
    const { rows } = await tx.query<{ id: string; currency: string; circle: string }>(
      `INSERT INTO returns.distribution (id, year, surplus, basis)
       VALUES ($1::integer::text, $1::integer, cella.amount($2::bigint), coalesce(returns.basis_of(returns.terms_for($1::integer)), 'mix'))
       ON CONFLICT (year) DO UPDATE SET surplus = excluded.surplus, basis = excluded.basis
       RETURNING id, currency, circle`,
      [year, surplus],
    )
    return rows[0]
  },

  async split(distribution, surplus, kinds, percents) {
    await tx.query('DELETE FROM returns.share WHERE distribution = $1', [distribution])
    if (percents.some((p) => p > 0)) {
      await tx.query(
        `INSERT INTO returns.share (distribution, kind, percent, amount)
         SELECT $1, k.kind, k.hundredths / 100.0, cella.amount((cella.allocate(cella.amount($2::bigint), $4::bigint[]))[k.n])
         FROM unnest($3::text[], $4::bigint[]) WITH ORDINALITY AS k (kind, hundredths, n)
         WHERE k.hundredths > 0`,
        [distribution, surplus, kinds, percents],
      )
    }
  },

  async approve(distribution) {
    const { rows } = await tx.query<{ approved: string; currency: string }>(
      `UPDATE returns.distribution SET approved = cella.verdict_date() WHERE id = $1
       RETURNING to_char(approved, 'YYYY-MM-DD') AS approved, currency`,
      [distribution],
    )
    return rows[0] ?? null
  },

  async divide(distribution) {
    await tx.query('SELECT returns.divide($1)', [distribution])
    const { rows } = await tx.query<Made>(
      'SELECT worker, basis, quantity, paid_in, cella.minor(amount) AS cents FROM returns.part WHERE distribution = $1 ORDER BY worker, basis',
      [distribution],
    )
    return rows
  },

  async distribute(distribution) {
    const { rows } = await tx.query<{ distributed: string; year: number; surplus: string; currency: string }>(
      `UPDATE returns.distribution SET distributed = cella.verdict_date() WHERE id = $1
       RETURNING to_char(distributed, 'YYYY-MM-DD') AS distributed, year, cella.minor(surplus) AS surplus, currency`,
      [distribution],
    )
    return rows[0] ?? null
  },

  async lock(record, id) {
    const { rows } = await tx.query<{ replaced: string }>(bodies[record].lock, [id])
    return rows[0]?.replaced ?? ''
  },

  async save(record, id, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(bodies[record].save, [id, snapshot])
    return rows[0] ?? null
  },
})
