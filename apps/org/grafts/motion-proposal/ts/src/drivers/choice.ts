import type { Db } from '@cella/org-db'
import type { Choice, Methods } from '../models/ballot.ts'

// The voting methods each circle's choices may take today, by its
// choice policy, its default first, as the New motion form offers them.
export async function methods(db: Db): Promise<Methods> {
  const { rows } = await db.query<{ circle: string; value: string; label: string }>(
    `SELECT c.id AS circle, m.id AS value, m.label
     FROM circle.circle c
     CROSS JOIN LATERAL motion_proposal.allowed(c.id, cella.verdict_date()) a
     JOIN motion_proposal.method m ON m.id = ANY (a.methods)
     ORDER BY c.id, m.id <> a."default", m.n`,
  )
  const out: Methods = {}
  for (const r of rows) {
    ;(out[r.circle] ??= []).push({ value: r.value, label: r.label })
  }
  return out
}

// A choice on its motion's page, or null for a motion that is none.
export async function choice(db: Db, motion: string): Promise<Choice | null> {
  const { rows } = await db.query<Omit<Choice, 'options' | 'mine'>>(
    `SELECT c.method, m.label, m.mark, motion_proposal.credits(d.id) AS credits,
            d.closed IS NULL AND EXISTS (SELECT FROM motion.roll r WHERE r.motion = d.id AND r.member = cella.reader()) AS casts,
            motion_proposal.count(d.id) AS count
     FROM motion_proposal.choice c JOIN motion.motion d ON d.id = c.motion JOIN motion_proposal.method m ON m.id = c.method
     WHERE c.motion = $1`,
    [motion],
  )
  if (!rows[0]) {
    return null
  }
  const options = await db.query<{ option: string; title: string }>(
    `SELECT o.option, CASE WHEN o.option = 'keep' THEN 'Keep things as they are' ELSE coalesce(p.title, o.option) END AS title
     FROM motion_proposal.option o LEFT JOIN proposal.proposal p ON p.id = o.option
     WHERE o.motion = $1 ORDER BY o.option = 'keep', length(o.option), o.option`,
    [motion],
  )
  const mine = await db.query<{ marks: string }>(
    `SELECT marks FROM motion_proposal.ballot WHERE motion = $1 AND member = cella.reader() AND marks <> 'redacted' ORDER BY receipt DESC LIMIT 1`,
    [motion],
  )
  return { ...rows[0], options: options.rows, mine: mine.rows[0] ? JSON.parse(mine.rows[0].marks) : null }
}
