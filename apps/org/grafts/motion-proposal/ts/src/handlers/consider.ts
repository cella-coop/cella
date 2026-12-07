import type { Outcome } from '@cella/org-actions'
import { done, refusal, write, type Deps, type Done } from '@cella/org-db'
import { adopt } from '@cella/org-proposal/api'
import type { actions } from '../models/actions.ts'
import type { Consider, Considered } from '../models/consideration.ts'

type Action = keyof typeof actions

// Has a choice weigh a proposal among the others, at a revision, on
// the verdict date, in the motion's circle, which the payload names for
// the power's guard. `motion_proposal.considers` refuses it once the
// motion has a stance or is closed, for a proposal not open, at a
// revision not its latest, or weighed by another open motion, each saying
// what would let it.
export async function consider(input: Consider, deps: Deps): Promise<Outcome<(typeof actions)['motion-proposal:proposal:consider'], Considered>> {
  return write(deps, {
    op: 'motion-proposal:proposal:consider' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM motion.motion WHERE id = $1', [input.motion])
      if (!rows[0]) {
        throw refusal(`no motion ${input.motion}`)
      }
      const made = await tx.query<{ considered: string }>(
        `INSERT INTO motion_proposal.consideration (circle, motion, proposal, revision, considered)
         VALUES ($1, $2, $3, $4, cella.verdict_date())
         ON CONFLICT DO NOTHING RETURNING to_char(considered, 'YYYY-MM-DD') AS considered`,
        [rows[0].circle, input.motion, input.proposal, input.revision],
      )
      return { ...input, circle: rows[0].circle, considered: made.rows[0]?.considered ?? '' }
    },
    payload: (v) => ({ ...v }),
  })
}

// What follows a passing motion's close: the proposal it adopts, adopted
// at the revision it weighs by the proposal feat's write, an effect citing
// the close and the motion, its actor whoever closed it; for a choice, the
// one its count chose alone, where it carries against keeping things as
// they are. A motion that did not pass, adopts none, or whose choice is
// tied or keeps things as they are, makes no write; the proposals it
// weighed stand open, not adopted, revisable for a later motion.
export async function carried(request: unknown, deps: Deps): Promise<Done[]> {
  const { motion } = request as { motion: string }
  const { rows } = await deps.db.query<{ proposal: string; revision: number }>(
    `SELECT split_part(a.args ->> 'revision', '@', 1) AS proposal, split_part(a.args ->> 'revision', '@', 2)::integer AS revision, a.n
     FROM motion.action a JOIN motion.motion d ON d.id = a.motion
     WHERE a.motion = $1 AND a.kind = 'proposal' AND a.args ->> 'revision' ~ '^p-[0-9]+@[0-9]+$'
       AND d.closed IS NOT NULL AND coalesce((motion.tally(d.id)).passes, false)
     UNION ALL
     SELECT x.proposal, x.revision, a.n
     FROM motion.action a JOIN motion.motion d ON d.id = a.motion
     CROSS JOIN LATERAL motion_proposal.adopted(d.id) x
     WHERE a.motion = $1 AND a.kind = 'choice' AND x.proposal IS NOT NULL
       AND d.closed IS NOT NULL AND coalesce((motion.tally(d.id)).passes, false)
     ORDER BY n`,
    [motion],
  )
  const out: Done[] = []
  for (const r of rows) {
    out.push(done('proposal:proposal:adopt', await adopt({ proposal: r.proposal, revision: r.revision, motion }, deps)))
  }
  return out
}
