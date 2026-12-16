import type { Db } from '@cella/org-db'
import type { Copied, Kept } from '../../../shared/models/evolve.ts'
import type { Bodied, Books, By, Held, Open, Rule } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date; no one outside a write, as a test that opens accounts
// on its own transaction reads it.
const by = `coalesce(current_setting('cella.actor', true), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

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

// The Books port over `account.*`, on a write's transaction, and on the
// reader's connection for a load's `circle`.
export const postgres: Open = (tx: Db): Books => ({
  async loadPeriods() {
    const { rows } = await tx.query<{ periods: Kept[] } & By>(
      `SELECT coalesce((SELECT json_agg(r ORDER BY r.month) FROM (
         SELECT month, to_char(closed, 'YYYY-MM-DD') AS closed FROM account.period) r), '[]') AS periods, ${by}`,
    )
    const { periods, actor, today } = rows[0]
    return { periods, by: { actor, today } }
  },

  // A capital account's label names its holder: the log keeps it as its
  // commitment, so the load leaves it out.
  async loadChart(holder) {
    const { rows } = await tx.query<{ accounts: Held[] } & By>(
      `SELECT coalesce((SELECT json_agg(r ORDER BY r.code) FROM (
         SELECT a.code, CASE WHEN a.holder IS NULL THEN a.label END AS label, NULL AS committed, a.kind, a.parent, a.holder,
                a.frozen, a.cash, a.circle
         FROM account.account a WHERE $1::text IS NULL OR a.holder = $1) r), '[]') AS accounts, ${by}`,
      [holder ?? null],
    )
    const { accounts, actor, today } = rows[0]
    return { accounts, by: { actor, today } }
  },

  // What the rule would make its terms of, read as `account.terms_from`
  // reads it: a rule of the register that marks a value of this feat's.
  async loadRule(policy) {
    const { rows } = await tx.query<{ terms: Copied | null; rule: Rule | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (
                 SELECT t.id, t.policy, to_char(t.adopted, 'YYYY-MM-DD') AS adopted FROM account.terms t WHERE t.policy = $1) r) AS terms,
              (SELECT row_to_json(r) FROM (
                 SELECT to_char(p.adopted, 'YYYY-MM-DD') AS adopted, c.delay + 12 * (c.repayments - 1) AS span
                 FROM policy.policy p, account.capital(account.marked_by(p.id)) c
                 WHERE p.id = $1 AND p.kind = 'rule' AND account.reads(account.marked_by(p.id))) r) AS rule,
              ${by}`,
      [policy],
    )
    const { terms, rule, actor, today } = rows[0]
    return { terms, rule, by: { actor, today } }
  },

  async appendPeriod(next, from) {
    if (from === null) {
      const { rowCount } = await tx.query('INSERT INTO account.period (month) VALUES ($1) ON CONFLICT DO NOTHING', [next.month])
      return rowCount === 1
    }
    const { rowCount } = await tx.query(
      'UPDATE account.period SET closed = $2 WHERE month = $1 AND closed IS NOT DISTINCT FROM $3',
      [next.month, next.closed, from.closed],
    )
    return rowCount === 1
  },

  async appendOpened(accounts) {
    if (accounts.length === 0) {
      return 0
    }
    const { rowCount } = await tx.query(
      `INSERT INTO account.account (code, label, kind, parent, holder)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
       ON CONFLICT DO NOTHING`,
      [accounts.map((a) => a.code), accounts.map((a) => a.label), accounts.map((a) => a.kind), accounts.map((a) => a.parent), accounts.map((a) => a.holder)],
    )
    return rowCount ?? 0
  },

  async appendFrozen(holder, accounts) {
    if (accounts.length === 0) {
      return 0
    }
    const { rowCount } = await tx.query(
      `UPDATE account.account a SET frozen = true FROM unnest($2::text[], $3::text[]) AS l(code, circle)
       WHERE a.code = l.code AND a.holder = $1 AND a.circle = l.circle AND NOT a.frozen`,
      [holder, accounts.map((a) => a.code), accounts.map((a) => a.circle)],
    )
    return rowCount ?? 0
  },

  async appendTerms(policy) {
    const { rows } = await tx.query<{ terms: string | null }>('SELECT account.terms_from($1) AS terms', [policy])
    return rows[0]?.terms ?? ''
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
