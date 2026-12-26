import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'
import type { By, Members, Open } from '../../ports/index.ts'

// Each column of `membership.member` evolve holds, but its address, with
// the type its value is cast to, so a day compares as a date.
const types: Record<Exclude<keyof Evolved, 'address'>, string> = {
  status: 'text',
  since: 'date',
  shares: 'integer',
  invited: 'date',
  applied: 'date',
  suspended: 'date',
  reinstated: 'date',
  exited: 'date',
  exit: 'text',
}
const columns = Object.keys(types) as (keyof typeof types)[]

// A membership's columns as evolve holds them, each day as its date.
const evolved = `m.address, m.status, to_char(m.since, 'YYYY-MM-DD') AS since, m.shares,
  to_char(m.invited, 'YYYY-MM-DD') AS invited, to_char(m.applied, 'YYYY-MM-DD') AS applied,
  to_char(m.suspended, 'YYYY-MM-DD') AS suspended, to_char(m.reinstated, 'YYYY-MM-DD') AS reinstated,
  to_char(m.exited, 'YYYY-MM-DD') AS exited, m.exit`

// Who writes, as the write's transaction reads (`write` sets it; none
// outside a write, as a test runs `admitting` alone), and
// the verdict date.
const by = `coalesce(current_setting('cella.actor', true), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Members port over `membership.*`, on the reader's connection for a
// load and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Members => ({
  // Under the row-level policies of whoever the connection reads as, so a
  // membership its reader cannot read is none.
  async load(address) {
    const { rows } = await tx.query<Evolved>(`SELECT ${evolved} FROM membership.member m WHERE m.address = $1`, [address])
    return rows[0] ?? null
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  async logged() {
    const { rows } = await tx.query<{ n: number }>(`SELECT coalesce((SELECT h.n FROM cella.head h), 0)::float8 AS n`)
    return rows[0].n
  },

  async root() {
    const { rows } = await tx.query<{ circle: string | null; role: string | null }>(
      `SELECT circle.assembly() AS circle, (SELECT r.id FROM circle.role r WHERE r.id = 'member' AND r.circle = circle.assembly()) AS role`,
    )
    return rows[0]
  },

  async active(address) {
    const { rows } = await tx.query<{ active: boolean }>('SELECT membership.active($1, cella.verdict_date()) AS active', [address])
    return rows[0].active
  },

  async append(next, from) {
    if (from === null) {
      const { rowCount } = await tx.query(
        `INSERT INTO membership.member (address, ${columns.join(', ')})
         VALUES ($1, ${columns.map((c, i) => `$${i + 2}::${types[c]}`).join(', ')})
         ON CONFLICT (address) DO NOTHING`,
        [next.address, ...columns.map((c) => next[c])],
      )
      return rowCount === 1
    }
    // Only the columns evolve changed are set, so the lifecycle's trigger
    // fires only on a move, and each must still hold what was loaded.
    const changed = columns.filter((c) => next[c] !== from[c])
    if (!changed.length) {
      return true
    }
    const values: unknown[] = [next.address, from.status]
    const set = changed.map((c) => `${c} = $${values.push(next[c])}::${types[c]}`)
    const held = changed.map((c) => `${c} IS NOT DISTINCT FROM $${values.push(from[c])}::${types[c]}`)
    const { rowCount } = await tx.query(
      `UPDATE membership.member SET ${set.join(', ')} WHERE address = $1 AND status = $2 AND ${held.join(' AND ')}`,
      values,
    )
    return rowCount === 1
  },

  async link(member, digest) {
    await tx.query(`INSERT INTO membership.link (digest, member, made) VALUES (decode($1, 'hex'), $2, cella.verdict_date())`, [digest, member])
  },

  async linked(secret, member) {
    const { rows } = await tx.query<{ link: string }>(
      `SELECT encode(digest, 'hex') AS link FROM membership.link WHERE digest = sha256(decode($1, 'hex')) AND member = $2`,
      [secret, member],
    )
    return rows[0]?.link ?? null
  },

  async accepted(member) {
    return Boolean((await tx.query('SELECT FROM membership.invitation WHERE member = $1', [member])).rowCount)
  },

  async accept(member, key, label) {
    const { rows } = await tx.query<{ accepted: string }>(
      `INSERT INTO membership.invitation (member, key, label, accepted) VALUES ($1, decode($2, 'hex'), $3, cella.verdict_date())
       RETURNING to_char(accepted, 'YYYY-MM-DD') AS accepted`,
      [member, key, label],
    )
    return rows[0].accepted
  },
})
