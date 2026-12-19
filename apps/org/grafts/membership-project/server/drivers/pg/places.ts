import type { Db } from '@cella/org-db'
import type { Place } from '../../../shared/models/actions.ts'
import type { By, Places, Held, OpenPlaces } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The project, its circle, currency and archiving, from `project.portfolio`.
const project = `(SELECT row_to_json(r) FROM (SELECT p.circle, p.id, p.currency, to_char(p.archived, 'YYYY-MM-DD') AS archived FROM project.portfolio p WHERE p.id = $1) r) AS p`

// The Places port over `membership_project.lead`, `.member` and `.share`,
// reading the project from `project.portfolio`, on the reader's connection
// for `reads` and on a write's transaction for the rest.
export const postgres: OpenPlaces = (tx: Db): Places => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so one they cannot read is none.
  async reads(project) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM project.readable WHERE id = $1) AS reads', [project])
    return rows[0].reads
  },

  async load(id) {
    const { rows } = await tx.query<{ p: Held | null; lead: string | null; members: string[] } & By>(
      `SELECT ${project},
         (SELECT l.member FROM membership_project.lead l WHERE l.project = $1) AS lead,
         coalesce((SELECT array_agg(m.member ORDER BY m.member) FROM membership_project.member m WHERE m.project = $1), '{}') AS members,
         ${by}`,
      [id],
    )
    const { p, lead, members, actor, today } = rows[0]
    const placed: Place | null = lead === null && members.length === 0 ? null : { project: id, lead, members }
    return { project: p, placed, by: { actor, today } }
  },
  async claim(id) {
    const { rows } = await tx.query<{ p: Held | null; share: string } & By>(
      `SELECT ${project}, nextval(pg_get_serial_sequence('membership_project.share', 'id'))::text AS share, ${by}`,
      [id],
    )
    const { p, share, actor, today } = rows[0]
    return { project: p, share: Number(share), by: { actor, today } }
  },
  async place(id, next) {
    await tx.query('DELETE FROM membership_project.lead WHERE project = $1', [id])
    if (next?.lead) {
      await tx.query('INSERT INTO membership_project.lead (project, member) VALUES ($1, $2)', [id, next.lead])
    }
    await tx.query('DELETE FROM membership_project.member WHERE project = $1', [id])
    for (const member of next?.members ?? []) {
      await tx.query('INSERT INTO membership_project.member (project, member) VALUES ($1, $2)', [id, member])
    }
  },
  async grant(next) {
    await tx.query(
      `INSERT INTO membership_project.share (id, project, member, currency, amount, granted) VALUES ($1, $2, $3, $4, cella.amount($5), $6::date)`,
      [next.id, next.project, next.member, next.currency, next.amount, next.granted],
    )
  },
})
