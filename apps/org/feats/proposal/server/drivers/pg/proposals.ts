import type { Db } from '@cella/org-db'
import type { Drafted } from '../../../shared/models/proposal.ts'
import type { OpenProposals, Proposals } from '../../ports/index.ts'

// The Proposals port over `proposal.proposal`, `proposal.author` and
// `proposal.revision`, on the reader's connection for a load and on a
// write's transaction for the rest.
export const postgres: OpenProposals = (tx: Db): Proposals => ({
  async draft(input, drafter) {
    const { rows } = await tx.query<Drafted>(
      `INSERT INTO proposal.proposal (title, circle, joint, created)
       VALUES ($1, coalesce(nullif($2, ''), circle.assembly()), nullif($3, ''), cella.verdict_date())
       RETURNING id AS proposal, circle, joint, to_char(created, 'YYYY-MM-DD') AS created`,
      [input.title, input.circle ?? '', input.joint ?? ''],
    )
    await tx.query('INSERT INTO proposal.author (proposal, person, joined) VALUES ($1, $2, cella.verdict_date())', [rows[0].proposal, drafter])
    return rows[0]
  },

  async circle(proposal) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM proposal.proposal WHERE id = $1', [proposal])
    return rows[0]?.circle ?? null
  },

  async hold(proposal) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM proposal.proposal WHERE id = $1 FOR UPDATE', [proposal])
    return rows[0]?.circle ?? null
  },

  // Numbered under the lock `hold` took; a proposal with no text yet
  // inserts nothing.
  async revise(proposal, note) {
    const { rows } = await tx.query<{ n: number; hash: string }>(
      `INSERT INTO proposal.revision (proposal, n, revised, note, snapshot)
       SELECT p.id, coalesce((SELECT max(r.n) FROM proposal.revision r WHERE r.proposal = p.id), 0) + 1, cella.verdict_date(), $2, p.body
       FROM proposal.proposal p WHERE p.id = $1 AND p.body IS NOT NULL
       RETURNING n, encode(hash, 'hex') AS hash`,
      [proposal, note],
    )
    return rows[0] ?? null
  },

  async publish(proposal) {
    const { rows } = await tx.query<{ opened: string }>(
      `UPDATE proposal.proposal SET state = 'open', opened = cella.verdict_date()
       WHERE id = $1 AND state = 'draft' RETURNING to_char(opened, 'YYYY-MM-DD') AS opened`,
      [proposal],
    )
    return rows[0]?.opened ?? null
  },

  async withdraw(proposal) {
    const { rows } = await tx.query<{ ended: string }>(
      `UPDATE proposal.proposal SET state = 'withdrawn', ended = cella.verdict_date()
       WHERE id = $1 AND state IN ('draft', 'open') RETURNING to_char(ended, 'YYYY-MM-DD') AS ended`,
      [proposal],
    )
    return rows[0]?.ended ?? null
  },

  async add(proposal, person) {
    const { rows } = await tx.query<{ joined: string }>(
      `INSERT INTO proposal.author (proposal, person, joined)
       SELECT $1, $2, cella.verdict_date() WHERE EXISTS (SELECT FROM person.person q WHERE q.address = $2)
       ON CONFLICT DO NOTHING RETURNING to_char(joined, 'YYYY-MM-DD') AS joined`,
      [proposal, person],
    )
    return rows[0]?.joined ?? null
  },

  async adopt(proposal, revision, motion) {
    const { rows } = await tx.query<{ adopted: string }>(
      `UPDATE proposal.proposal SET state = 'adopted', ended = cella.verdict_date(), motion = $3, adopted = $2
       WHERE id = $1 AND state = 'open' AND EXISTS (SELECT FROM proposal.revision r WHERE r.proposal = $1 AND r.n = $2)
       RETURNING to_char(ended, 'YYYY-MM-DD') AS adopted`,
      [proposal, revision, motion],
    )
    return rows[0]?.adopted ?? null
  },

  async lock(proposal) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM proposal.proposal WHERE id = $1 FOR UPDATE`,
      [proposal],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(proposal, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: string }>(
      `UPDATE proposal.proposal SET body = $2 WHERE id = $1 RETURNING circle, encode(body, 'hex') AS snapshot`,
      [proposal, snapshot],
    )
    return rows[0] ?? null
  },
})
