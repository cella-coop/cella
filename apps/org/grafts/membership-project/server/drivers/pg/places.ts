import type { Db } from '@cella/org-db'
import { seatingHeld, unseatingHeld } from '@cella/org-circle/api'
import { heldFor, roles } from '../../../shared/models/commands.ts'
import type { By, Places, Held, OpenPlaces, Tenure } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The project, its circle, currency and archiving, from `project.portfolio`.
const project = `(SELECT row_to_json(r) FROM (SELECT p.circle, p.id, p.currency, to_char(p.archived, 'YYYY-MM-DD') AS archived FROM project.portfolio p WHERE p.id = $1) r) AS p`

// The Places port over `membership_project.share` and core's tenures of
// the project lead and project member roles, read by `circle.seat` and
// written by core's published tenure write, reading the project from
// `project.portfolio`, on the reader's connection for `reads` and on a
// write's transaction for the rest.
export const postgres: OpenPlaces = (tx: Db): Places => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so one they cannot read is none.
  async reads(project) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM project.readable WHERE id = $1) AS reads', [project])
    return rows[0].reads
  },

  async load(id, named) {
    const { rows } = await tx.query<{ p: Held | null; tenures: Tenure[]; inactive: string | null } & By>(
      `SELECT ${project},
         coalesce((SELECT json_agg(json_build_object('seat', s.id::float8, 'circle', s.circle, 'member', s.member, 'role', s.role) ORDER BY s.id)
                   FROM circle.seat s WHERE s.held = $2 AND s.role = ANY($3::text[]) AND s.until IS NULL), '[]') AS tenures,
         (SELECT n.member FROM unnest($4::text[]) WITH ORDINALITY n(member, at)
          WHERE NOT membership.active(n.member, cella.verdict_date()) ORDER BY n.at LIMIT 1) AS inactive,
         ${by}`,
      [id, heldFor(id), [roles.lead, roles.member], named],
    )
    const { p, tenures, inactive, actor, today } = rows[0]
    return { project: p, tenures, inactive, by: { actor, today } }
  },
  async claim(id) {
    const { rows } = await tx.query<{ p: Held | null; share: string } & By>(
      `SELECT ${project}, nextval(pg_get_serial_sequence('membership_project.share', 'id'))::text AS share, ${by}`,
      [id],
    )
    const { p, share, actor, today } = rows[0]
    return { project: p, share: Number(share), by: { actor, today } }
  },
  async seat(circle, member, role, id) {
    return (await seatingHeld(tx, { circle, member, role, held: heldFor(id) })).seat
  },
  async unseat(circle, member, role, id) {
    return (await unseatingHeld(tx, { circle, member, role, held: heldFor(id) })).seat
  },

  async grant(next) {
    await tx.query(
      `INSERT INTO membership_project.share (id, project, member, currency, amount, granted) VALUES ($1, $2, $3, $4, cella.amount($5), $6::date)`,
      [next.id, next.project, next.member, next.currency, next.amount, next.granted],
    )
  },
})
