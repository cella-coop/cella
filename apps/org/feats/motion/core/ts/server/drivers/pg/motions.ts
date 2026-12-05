import type { Db } from '@cella/org-db'
import type { Proposed } from '../../../shared/models/motion.ts'
import type { Adoptable, Decision, Motions, Open } from '../../ports/index.ts'

// The Motions port over `motion.*`, on a write's transaction, or on the
// reader's connection for `decide`.
export const postgres: Open = (tx: Db): Motions => ({
  async lock() {
    await tx.query(`SELECT pg_advisory_xact_lock(hashtext('motion.motion'))`)
  },

  async propose(motion) {
    const { rows } = await tx.query<Proposed & { proposer: string }>(
      `INSERT INTO motion.motion (id, circle, author, proposer, title, method, procedure, ballot, proposed, deadline, body)
       SELECT 'm-' || y || '-' || lpad(x.next::text, greatest(3, length(x.next::text)), '0'),
              $1, $7, cella.reader(), $2, p.method, p.id, coalesce($6, p.ballot), cella.verdict_date(), $4, $5
       FROM (SELECT to_char(cella.verdict_date(), 'YYYY') AS y) v
       JOIN motion.procedure p ON p.id = $3
       CROSS JOIN LATERAL (
         SELECT coalesce(max(split_part(d.id, '-', 3)::int), 0) + 1 AS next
         FROM motion.motion d WHERE d.id LIKE 'm-' || v.y || '-%'
       ) x
       RETURNING id AS motion, to_char(proposed, 'YYYY-MM-DD') AS proposed, ballot, author, proposer`,
      [motion.circle, motion.title, motion.procedure, motion.deadline, motion.body, motion.ballot, motion.author],
    )
    return rows[0] ?? null
  },

  async act(motion, n, action) {
    await tx.query('INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, $2, $3, $4)', [motion, n, action.kind, action.args])
  },

  async fix(motion) {
    await tx.query('SELECT motion.fix($1)', [motion])
  },

  async vote(motion, member, stance) {
    const { rows } = await tx.query<{ receipt: string; secret: boolean }>(
      `INSERT INTO motion.vote (receipt, motion, member, stance, at)
       VALUES (cella.receipt(), $1, $2, $3, cella.verdict_date())
       RETURNING receipt, motion.secret(motion) AS secret`,
      [motion, member, stance],
    )
    return rows[0]
  },

  async close(motion) {
    const { rows } = await tx.query<{ closed: string; cutoff: string }>(
      `UPDATE motion.motion SET closed = cella.verdict_date(), cutoff = cella.receipt()
       WHERE id = $1
       RETURNING to_char(closed, 'YYYY-MM-DD') AS closed, cutoff`,
      [motion],
    )
    return rows[0] ?? null
  },

  async count(motion) {
    await tx.query('SELECT motion.count($1)', [motion])
  },

  async post(motion, member, reply, body) {
    const { rows } = await tx.query<{ message: string; mentions: string[]; links: string[] }>(
      `INSERT INTO motion.message (receipt, motion, member, reply, body, at)
       VALUES (cella.receipt(), $1, $2, $3, $4, cella.verdict_date())
       RETURNING receipt AS message, mentions, links`,
      [motion, member, reply, body],
    )
    return rows[0]
  },

  async carried(motion, n) {
    const { rows } = await tx.query<Adoptable>(
      `SELECT d.circle, m.args, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today
       FROM motion.action m JOIN motion.motion d ON d.id = m.motion
       WHERE m.motion = $1 AND m.n = $2 AND m.kind = 'policy'`,
      [motion, n],
    )
    return rows[0] ?? null
  },

  async replacing(circle, kind, replaces, applies, by) {
    const { rows } = await tx.query<{ flaw: string | null }>('SELECT motion.replacement_flaw($1, $2, $3, $4::date, $5) AS flaw', [
      circle,
      kind,
      replaces,
      applies,
      by,
    ])
    return rows[0].flaw
  },

  async procedure(policy) {
    await tx.query('SELECT motion.procedure_from($1)', [policy])
  },

  async hash(policy) {
    const { rows } = await tx.query<{ hash: string }>(`SELECT encode(hash, 'hex') AS hash FROM policy.policy WHERE id = $1`, [policy])
    return rows[0].hash
  },

  async ended(motion, n) {
    const { rows } = await tx.query<{ policy: string }>(
      `SELECT m.args ->> 'policy' AS policy FROM motion.action m WHERE m.motion = $1 AND m.n = $2 AND m.kind = 'end'`,
      [motion, n],
    )
    return rows[0]?.policy ?? null
  },

  async decide(asked) {
    const { rows } = await tx.query<Decision>(
      `SELECT d.decider, c.name,
              (SELECT coalesce(r.name, g.name) FROM (SELECT) x
               LEFT JOIN circle.role r ON r.id = $3 LEFT JOIN circle.circle g ON g.id = $8) AS grantee,
              (SELECT x.power || ' from ' || coalesce(r.name, g.name, x.grantee) FROM circle.mandate x
               LEFT JOIN circle.role r ON r.id = x.grantee LEFT JOIN circle.circle g ON g.id = x.grantee WHERE x.policy = $4) AS mandate,
              (SELECT s.policy FROM circle.disclosed(cella.verdict_date()) s) AS standing,
              coalesce(CASE WHEN $2 = 'withhold' THEN motion.withhold_flaw($1, $4, cella.verdict_date()) END, f.reason) AS flaw,
              f.field
       FROM circle.circle c
       CROSS JOIN LATERAL (
         SELECT CASE WHEN $2 IN ('revoke', 'change') THEN (SELECT r.circle FROM policy.policy r WHERE r.id = $4)
                     WHEN $2 IN ('disclose', 'withhold') THEN circle.assembly()
                     ELSE coalesce($9, motion.decider(c.id, ARRAY['adopt-policy', $5::jsonb ->> 'power'], cella.verdict_date(), $5::jsonb)) END AS decider
       ) d
       LEFT JOIN LATERAL motion.grant_flaw(d.decider, $6, coalesce($7::date, $10::date, cella.verdict_date()), $11::date) f ON $6 IS NOT NULL
       WHERE c.id = $1`,
      [asked.circle, asked.kind, asked.role, asked.policy, asked.grant, asked.wording, asked.from, asked.grantee, asked.issuer, asked.deadline, asked.until],
    )
    return rows[0] ?? null
  },
})
