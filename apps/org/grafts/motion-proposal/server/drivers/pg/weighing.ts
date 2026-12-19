import type { Db } from '@cella/org-db'
import type { Stance } from '@cella/org-motion/models'
import type { Adopting, Kept, Open, Weighing } from '../../ports/index.ts'

// The Weighing port over the motion feat's motions and actions, core's
// policies and `motion_proposal.*`.
export const postgres: Open = (tx: Db): Weighing => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so one they cannot read is none.
  async motion(motion) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM motion.readable WHERE id = $1) AS reads', [motion])
    return rows[0].reads
  },

  async cast(motion, member, marks) {
    const { rows } = await tx.query<Kept>(
      `INSERT INTO motion_proposal.ballot (circle, receipt, motion, member, marks, at)
       SELECT d.circle, cella.receipt(), d.id, $2, $3::jsonb::text, cella.verdict_date() FROM motion.docket d WHERE d.id = $1
       RETURNING receipt, motion.secret(motion) AS secret`,
      [motion, member, JSON.stringify(marks)],
    )
    return rows[0]
  },

  // `motion_proposal.stance`.
  async stance(motion, member, marks) {
    const { rows } = await tx.query<{ stance: Stance }>('SELECT motion_proposal.stance($1, $2, $3) AS stance', [motion, member, JSON.stringify(marks)])
    return rows[0].stance
  },

  // `motion_proposal.choices_from`, which refuses values that make none.
  async choose(policy) {
    await tx.query('SELECT motion_proposal.choices_from($1)', [policy])
  },

  // `motion_proposal.reads` of what the rule marks (`motion_proposal.marked_by`).
  async reads(policy) {
    const { rows } = await tx.query<{ reads: boolean }>(
      `SELECT motion_proposal.reads(motion_proposal.marked_by(p.id)) AS reads FROM policy.policy p WHERE p.id = $1 AND p.kind = 'rule'`,
      [policy],
    )
    return rows[0]?.reads ?? false
  },

  async circleOf(motion) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM motion.docket WHERE id = $1', [motion])
    return rows[0]?.circle
  },

  async consider(motion, proposal, revision) {
    const { rows } = await tx.query<{ considered: string }>(
      `INSERT INTO motion_proposal.consideration (motion, proposal, revision, considered)
       VALUES ($1, $2, $3, cella.verdict_date())
       ON CONFLICT DO NOTHING RETURNING to_char(considered, 'YYYY-MM-DD') AS considered`,
      [motion, proposal, revision],
    )
    return rows[0]?.considered
  },

  // A proposal action's revision, or the one a choice's count chose
  // (`motion_proposal.adopted`), on a motion closed and passing.
  async adopting(motion) {
    const { rows } = await tx.query<Adopting>(
      `SELECT split_part(a.args ->> 'revision', '@', 1) AS proposal, split_part(a.args ->> 'revision', '@', 2)::integer AS revision, a.n
       FROM motion.actions a JOIN motion.docket d ON d.id = a.motion
       WHERE a.motion = $1 AND a.kind = 'proposal' AND a.args ->> 'revision' ~ '^p-[0-9]+@[0-9]+$'
         AND d.closed IS NOT NULL AND coalesce((motion.tally(d.id)).passes, false)
       UNION ALL
       SELECT x.proposal, x.revision, a.n
       FROM motion.actions a JOIN motion.docket d ON d.id = a.motion
       CROSS JOIN LATERAL motion_proposal.adopted(d.id) x
       WHERE a.motion = $1 AND a.kind = 'choice' AND x.proposal IS NOT NULL
         AND d.closed IS NOT NULL AND coalesce((motion.tally(d.id)).passes, false)
       ORDER BY n`,
      [motion],
    )
    return rows.map((r) => ({ proposal: r.proposal, revision: r.revision }))
  },
})
