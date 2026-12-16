import { whole, type Db } from '@cella/org-db'
import type { Copied, Split, Yearly } from '../../../shared/models/evolve.ts'
import type { Bodied, By, Held, Loaded, Made, Open, Returns, Rule } from '../../ports/index.ts'

// Who writes and the verdict date, as a write's transaction reads them.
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

// A distribution as evolve holds it, by its year or by its id, with its
// shares, its version; none where there is none.
async function read(tx: Db, key: { year: number } | { id: string }): Promise<Loaded | null> {
  const where = 'year' in key ? 'd.year = $1::integer' : 'd.id = $1'
  const { rows } = await tx.query<{ d: (Omit<Yearly, 'surplus'> & { surplus: string }) | null; shares: (Omit<Split, 'amount'> & { amount: string })[] }>(
    `SELECT (SELECT row_to_json(x) FROM (
               SELECT d.id, d.year, d.currency, cella.minor(d.surplus)::text AS surplus,
                      to_char(d.approved, 'YYYY-MM-DD') AS approved, to_char(d.distributed, 'YYYY-MM-DD') AS distributed
               FROM returns.distribution d WHERE ${where}) x) AS d,
            (SELECT coalesce(json_agg(x ORDER BY x.kind), '[]') FROM (
               SELECT s.distribution, s.kind, (s.percent * 100)::integer AS hundredths, cella.minor(s.amount)::text AS amount
               FROM returns.share s JOIN returns.distribution d ON d.id = s.distribution WHERE ${where}) x) AS shares`,
    ['year' in key ? key.year : key.id],
  )
  const { d, shares } = rows[0]
  return d ? { distribution: { ...d, surplus: whole(d.surplus) }, shares: shares.map((s) => ({ ...s, amount: whole(s.amount) })) } : null
}

// Whether a distribution read again is the one loaded: its approval, its
// distribution, its surplus and its shares.
const same = (a: Loaded, b: Loaded): boolean => {
  const split = (l: Loaded) => JSON.stringify(l.shares.map((s) => [s.kind, s.hundredths, s.amount]).sort())
  const { distribution: x } = a
  const { distribution: y } = b
  return x.year === y.year && x.surplus === y.surplus && x.approved === y.approved && x.distributed === y.distributed && split(a) === split(b)
}

// The Returns port over `returns.terms`, `returns.distribution`,
// `returns.share` and `returns.part`, on the reader's connection for a
// load and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Returns => ({
  // What the rule would make its terms of, read as `returns.terms_from`
  // reads it: a rule of the register that marks a value of this feat's,
  // under the row-level policies of whoever the connection reads as.
  async loadRule(policy) {
    const { rows } = await tx.query<Rule>(
      `SELECT to_char(p.adopted, 'YYYY-MM-DD') AS adopted FROM policy.policy p
       WHERE p.id = $1 AND p.kind = 'rule' AND returns.reads(returns.marked_by(p.id))`,
      [policy],
    )
    return rows[0] ?? null
  },

  async copied(policy) {
    const { rows } = await tx.query<{ terms: Copied | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (
                 SELECT t.id, t.policy, to_char(t.adopted, 'YYYY-MM-DD') AS adopted FROM returns.terms t WHERE t.policy = $1) r) AS terms,
              ${by}`,
      [policy],
    )
    const { terms, actor, today } = rows[0]
    return { terms, by: { actor, today } }
  },

  async appendTerms(policy) {
    const { rows } = await tx.query<{ terms: string | null }>('SELECT returns.terms_from($1) AS terms', [policy])
    return rows[0]?.terms ?? ''
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // distribution its reader cannot read is none.
  async load(key) {
    return read(tx, key)
  },

  async by() {
    const { rows } = await tx.query<{ base: string } & By>(`SELECT cella.base() AS base, ${by}`)
    const { base, actor, today } = rows[0]
    return { base, by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as.
  async loadBodied(record, id) {
    const { rows } = await tx.query<Held>(`SELECT id, circle FROM returns.${record} WHERE id = $1`, [id])
    return rows[0] ?? null
  },

  // A new distribution inserted, passed over where one of its year lands
  // beside it; one held updated where it is still as loaded, its row
  // locked first, so a write racing it waits and is then read. A draft,
  // the one write that gives shares, sets the basis of the terms governing
  // its year each time, its surplus changed or not; a year with no adopted
  // terms takes `mix` as a placeholder basis, which never stands:
  // `returns.drafts` refuses the write. Its shares replace those it held.
  async append(next, from, shares) {
    const basis = `coalesce(returns.basis_of(returns.terms_for($2::integer)), 'mix')`
    let circle: string | null
    if (!from) {
      const { rows } = await tx.query<{ circle: string }>(
        `INSERT INTO returns.distribution (id, year, currency, surplus, basis)
         VALUES ($1, $2::integer, $3, cella.amount($4::bigint), ${basis})
         ON CONFLICT DO NOTHING RETURNING circle`,
        [next.id, next.year, next.currency, next.surplus],
      )
      circle = rows[0]?.circle ?? null
    } else {
      const { rows: locked } = await tx.query<{ circle: string }>('SELECT circle FROM returns.distribution WHERE id = $1 FOR UPDATE', [next.id])
      const now = locked.length ? await read(tx, { id: next.id }) : null
      if (!now || !same(now, from)) {
        return null
      }
      const was = from.distribution
      const values: unknown[] = [next.id, next.year]
      const sets: string[] = []
      if (next.surplus !== was.surplus) {
        values.push(next.surplus)
        sets.push(`surplus = cella.amount($${values.length}::bigint)`)
      }
      if (shares) {
        sets.push(`basis = ${basis}`)
      }
      if (next.approved !== was.approved) {
        values.push(next.approved)
        sets.push(`approved = $${values.length}::date`)
      }
      if (next.distributed !== was.distributed) {
        values.push(next.distributed)
        sets.push(`distributed = $${values.length}::date`)
      }
      if (sets.length) {
        await tx.query(`UPDATE returns.distribution SET ${sets.join(', ')} WHERE id = $1 AND year = $2::integer`, values)
      }
      circle = locked[0].circle
    }
    if (circle !== null && shares) {
      await tx.query('DELETE FROM returns.share WHERE distribution = $1', [next.id])
      await tx.query(
        `INSERT INTO returns.share (distribution, kind, percent, amount)
         SELECT $1, s.kind, s.hundredths / 100.0, cella.amount(s.amount)
         FROM jsonb_to_recordset($2::jsonb) AS s(kind text, hundredths bigint, amount bigint)`,
        [next.id, JSON.stringify(shares.map((s) => ({ kind: s.kind, hundredths: s.hundredths, amount: s.amount })))],
      )
    }
    return circle
  },

  async divide(distribution) {
    await tx.query('SELECT returns.divide($1)', [distribution])
    const { rows } = await tx.query<Made>(
      'SELECT worker, basis, quantity, paid_in, cella.minor(amount) AS cents FROM returns.part WHERE distribution = $1 ORDER BY worker, basis',
      [distribution],
    )
    return rows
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
