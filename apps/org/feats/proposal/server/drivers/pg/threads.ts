import type { Db } from '@cella/org-db'
import type { Of, OpenThreads, Threads } from '../../ports/index.ts'

// The Threads port over `proposal.comment`, `proposal.mention` and
// `proposal.reaction`, on the reader's connection for a load and on a
// write's transaction for the rest.
export const postgres: OpenThreads = (tx: Db): Threads => ({
  async post(input, author, mentions) {
    const { rows } = await tx.query<{ id: string; circle: string }>(
      `INSERT INTO proposal.comment (id, proposal, author, parent, text, posted)
       VALUES (cella.receipt(), $1, $2, $3, $4, cella.verdict_date())
       RETURNING id, circle`,
      [input.proposal, author, input.parent, input.text],
    )
    const comment = Number(rows[0].id)
    for (const [i, person] of mentions.entries()) {
      await tx.query(
        'INSERT INTO proposal.mention (comment, n, person) SELECT $1, $2, $3 WHERE EXISTS (SELECT FROM person.person WHERE address = $3)',
        [comment, i + 1, person],
      )
    }
    if (input.parent !== null) {
      await tx.query('UPDATE proposal.comment SET resolved = NULL WHERE id = $1 AND resolved IS NOT NULL', [input.parent])
    }
    return { comment, circle: rows[0].circle }
  },

  async resolve(comment, resolved) {
    const { rows } = await tx.query<Of>(
      `UPDATE proposal.comment SET resolved = CASE WHEN parent IS NULL AND $2 THEN cella.verdict_date() END
       WHERE id = $1 RETURNING proposal, circle`,
      [comment, resolved],
    )
    return rows[0] ?? null
  },

  async of(comment) {
    const { rows } = await tx.query<Of>('SELECT proposal, circle FROM proposal.comment WHERE id = $1', [comment])
    return rows[0] ?? null
  },

  async proposal(proposal) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM proposal.proposal WHERE id = $1', [proposal])
    return rows[0]?.circle ?? null
  },

  async react(comment, person, emoji, on) {
    if (on) {
      await tx.query('INSERT INTO proposal.reaction (comment, person, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [comment, person, emoji])
    } else {
      await tx.query('DELETE FROM proposal.reaction WHERE comment = $1 AND person = $2 AND emoji = $3', [comment, person, emoji])
    }
  },
})
