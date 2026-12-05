import type { Db } from '@cella/org-db'
import type { Ending, Members, Open } from '../interfaces/index.ts'

// What each ending move leaves, keyed on the move: the status, which is
// also the column dating it, how an exited member left, a suspension
// leaving none, and whether it clears the day the last suspension was
// lifted, so `suspended` and `reinstated` bound the latest.
const endings: Record<Ending, { status: 'suspended' | 'exited'; exit: string | null; lifted: string }> = {
  suspend: { status: 'suspended', exit: null, lifted: ', reinstated = NULL' },
  exclude: { status: 'exited', exit: 'excluded', lifted: '' },
  withdraw: { status: 'exited', exit: 'withdrew', lifted: '' },
}

// The Members port over `membership.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Members => ({
  async has(address) {
    return Boolean((await tx.query('SELECT FROM membership.member WHERE address = $1', [address])).rowCount)
  },

  async invite(address) {
    const { rows } = await tx.query<{ invited: string }>(
      `INSERT INTO membership.member (address, status, invited) VALUES ($1, 'invited', cella.verdict_date())
       RETURNING to_char(invited, 'YYYY-MM-DD') AS invited`,
      [address],
    )
    return rows[0].invited
  },

  async link(member, digest) {
    await tx.query(`INSERT INTO membership.link (digest, member, made) VALUES (decode($1, 'hex'), $2, cella.verdict_date())`, [digest, member])
  },

  async apply(member) {
    const { rows } = await tx.query<{ applied: string }>(
      `INSERT INTO membership.member (address, status, invited, applied) VALUES ($1, 'invited', cella.verdict_date(), cella.verdict_date())
       ON CONFLICT (address) DO UPDATE SET applied = cella.verdict_date()
       WHERE membership.member.status = 'invited' AND membership.member.applied IS NULL
       RETURNING to_char(applied, 'YYYY-MM-DD') AS applied`,
      [member],
    )
    return rows[0]?.applied ?? null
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

  async admit(member, shares) {
    const { rows } = await tx.query<{ since: string }>(
      `UPDATE membership.member SET status = 'active', since = cella.verdict_date(), shares = $2
       WHERE address = $1 AND status IN ('invited', 'active')
       RETURNING to_char(since, 'YYYY-MM-DD') AS since`,
      [member, shares],
    )
    return rows[0]?.since ?? null
  },

  async credit(member, shares) {
    const { rows } = await tx.query<{ shares: number }>(
      `UPDATE membership.member SET shares = shares + $2
       WHERE address = $1 AND membership.active(address, cella.verdict_date())
       RETURNING shares`,
      [member, shares],
    )
    return rows[0]?.shares ?? null
  },

  async end(member, move) {
    const { status, exit, lifted } = endings[move]
    const { rows } = await tx.query<{ on: string }>(
      `UPDATE membership.member SET status = $2, ${status} = cella.verdict_date(), exit = $3${lifted}
       WHERE address = $1
       RETURNING to_char(${status}, 'YYYY-MM-DD') AS on`,
      [member, status, exit],
    )
    return rows[0]?.on ?? null
  },

  async reinstate(member) {
    const { rows } = await tx.query<{ on: string }>(
      `UPDATE membership.member SET status = 'active', reinstated = cella.verdict_date() WHERE address = $1
       RETURNING to_char(reinstated, 'YYYY-MM-DD') AS on`,
      [member],
    )
    return rows[0]?.on ?? null
  },
})
