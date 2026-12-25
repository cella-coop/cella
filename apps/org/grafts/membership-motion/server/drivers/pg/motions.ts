import type { Db } from '@cella/org-db'
import { kept, type Replaced } from '../../../shared/models/evolve.ts'
import type { Founded } from '../../../shared/models/founding.ts'
import type { Applying, Carrying, Deciding, Motions, Open } from '../../ports/index.ts'

// The Motions port over the motion feat's motions and actions, core's
// circles and people, and `membership_motion.*`.
export const postgres: Open = (tx: Db): Motions => ({
  // `motion.required`, on the verdict date.
  async required(circle, actions) {
    const { rows } = await tx.query<{ procedure: string | null }>(
      'SELECT motion.required($1, $2::jsonb, cella.verdict_date()) AS procedure',
      [circle, JSON.stringify(actions)],
    )
    return rows[0]?.procedure ?? null
  },

  // `circle.role_key`.
  async roleKey(name, taken) {
    const { rows } = await tx.query<{ id: string }>('SELECT circle.role_key($1, $2::text[]) AS id', [name, taken])
    return rows[0].id
  },

  async applying(member) {
    const { rows } = await tx.query<Applying>(
      `SELECT d AS decider, (SELECT p.name FROM person.person p WHERE p.address = $1) AS name
       FROM circle.assembly() d WHERE d IS NOT NULL`,
      [member],
    )
    return rows[0]
  },

  // The circle holding `seat-member` over `circle` (`motion.decider`), or
  // the assembly.
  async deciding(circle, member, role) {
    const { rows } = await tx.query<Deciding>(
      `SELECT d.id AS decider,
              (SELECT mp.name FROM person.person mp WHERE mp.address = $2) AS member,
              (SELECT c.name FROM circle.circle c WHERE c.id = $1) AS circle,
              (SELECT r.name FROM circle.role r WHERE r.id = $3) AS role
       FROM circle.circle d
       WHERE d.id = coalesce(motion.decider($1, ARRAY['seat-member'], cella.verdict_date()), circle.assembly())`,
      [circle, member, role],
    )
    return rows[0]
  },

  async locks(motion) {
    const { rows } = await tx.query<{ circle: string }>(
      `SELECT DISTINCT m.args ->> 'circle' AS circle FROM motion.actions m WHERE m.motion = $1 AND m.kind IN ('arrange-features', 'show-group', 'hide-item', 'enable-feature', 'amend-circle') AND m.args ? 'circle'`,
      [motion],
    )
    return rows.map((r) => r.circle)
  },

  // Whether it passed comes from its tally, which a secret ballot opens
  // at its close; of a motion of options, only the actions that run,
  // its own and the chosen option's (`motion.actions`' `runs`).
  async carrying(motion) {
    const { rows } = await tx.query<Carrying>(
      `SELECT m.n, m.kind, m.args, d.circle FROM motion.actions m JOIN motion.docket d ON d.id = m.motion
       WHERE m.motion = $1 AND m.runs AND d.closed IS NOT NULL AND coalesce((motion.tally(d.id)).passes, false)
       ORDER BY m.n`,
      [motion],
    )
    return rows
  },

  // The rows `membership_motion.replaced` holds of the motion, by their
  // key.
  async replaced(motion) {
    const { rows } = await tx.query<Replaced>('SELECT motion, op, subject, what, was FROM membership_motion.replaced WHERE motion = $1', [motion])
    return new Map(rows.map((r) => [kept(r), r]))
  },

  // The row, as `membership_motion.keep_replaced` writes it, of a motion
  // that exists.
  async keep(row) {
    await tx.query(
      `INSERT INTO membership_motion.replaced (motion, op, subject, what, was)
       SELECT d.id, $2, $3, $4, $5::jsonb FROM motion.docket d WHERE d.id = $1`,
      [row.motion, row.op, row.subject, row.what, JSON.stringify(row.was ?? null)],
    )
  },

  // `cella.carry` and `cella.carried_refs`.
  async carried() {
    const { rows } = await tx.query<{ carried: Founded['carried']; refs: Founded['refs'] }>(
      'SELECT c AS carried, cella.carried_refs(c) AS refs FROM cella.carry() c',
    )
    return rows[0]
  },
})
