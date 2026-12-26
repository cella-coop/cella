import type { Db } from '@cella/org-db'
import type { Amending, Appointing, Decider, Duty, Featuring, Organization, Ruling, Standing } from '../../../shared/models/asking.ts'

const decider = `json_build_object('id', d.id, 'name', d.name, 'procedure', d.procedure)`

// A member's standing, the assembly that decides it, and the open
// motions asking something of them; on one's own page, whether one has
// applied, whether one may apply, as core's guard would judge one's own
// application before it is made (`circle_person.judged`), which reads the
// seats a non-member reads none of, who may, and the deadline an
// application's motion starts from, two
// weeks on. Someone with no membership has a standing only on their own
// page, where they may apply.
export async function standing(db: Db, member: string, actor?: string | null): Promise<Standing | null> {
  const own = actor === member
  const found = await db.query<Omit<Standing, 'member' | 'open' | 'own'>>(
    `SELECT m.status, to_char(m.applied, 'YYYY-MM-DD') AS applied, ${decider} AS decider,
            ($2 AND circle_person.judged('membership:member:apply', NULL) IS NULL) AS eligible, to_char(cella.verdict_date() + 14, 'YYYY-MM-DD') AS until
     FROM circle.applied() d LEFT JOIN membership.roster m ON m.address = $1
     WHERE (m.address IS NOT NULL OR $2)`,
    [member, own],
  )
  if (!found.rows[0]) {
    return null
  }
  const open = await db.query<Standing['open'][number]>(
    `SELECT d.id AS motion, d.title, to_char(d.deadline, 'YYYY-MM-DD') AS deadline
     FROM membership_motion.action a JOIN motion.docket d ON d.id = a.motion
     WHERE a.member = $1 AND d.closed IS NULL ORDER BY d.deadline`,
    [member],
  )
  return { member, ...found.rows[0], own, open: open.rows }
}

// Whom a motion may seat in a circle, anyone whose seat would count
// there, and in which of its roles; the seats held there, and the circle
// that decides.
export async function appointing(db: Db, circle: string): Promise<Appointing | null> {
  const found = await db.query<{ decider: Decider; root: boolean }>(
    `SELECT ${decider} AS decider, c.assembly AS root FROM circle.circle c
     JOIN circle.circle d ON d.id = motion.decider(c.id, ARRAY['seat-member'], cella.verdict_date()) WHERE c.id = $1`,
    [circle],
  )
  if (!found.rows[0]) {
    return null
  }
  const members = await db.query<{ id: string; name: string }>(
    `SELECT p.address AS id, p.name FROM person.person p WHERE circle_person.counts(p.address, $1, cella.verdict_date()) ORDER BY p.name`,
    [circle],
  )
  const roles = await db.query<{ id: string; name: string }>(
    `SELECT r.id, r.name FROM circle.role r WHERE r.circle = $1 OR (r.circle = '*' AND NOT $2) ORDER BY r.name`,
    [circle, found.rows[0].root],
  )
  const seats = await db.query<Appointing['seats'][number]>(
    `SELECT p.id::text AS id, mp.name || coalesce(', ' || r.name, '') AS label, p.member, p.role
     FROM circle.seat p JOIN person.person mp ON mp.address = p.member LEFT JOIN circle.role r ON r.id = p.role
     WHERE p.circle = $1 AND p.id IS NOT NULL AND p.until IS NULL ORDER BY mp.name, r.name`,
    [circle],
  )
  return { circle, decider: found.rows[0].decider, members: members.rows, roles: roles.rows, seats: seats.rows }
}

// A circle's terms on its Settings tab, from those in force: its name,
// purpose and procedure; the procedures in force it may take
// (`membership_motion.procedures`); the circle that decides its
// amendment, the assembly unless another holding `amend-circle` may
// (`motion.decider`), and the deadline asked, two weeks on; and why no
// write of the reader's changes them, since only a motion amends a
// circle. Below them its roles, and on the assembly's those every working
// circle has: each its name, duty and cap,
// the circle that decides its amendment and why no write of the reader's
// changes it. Its features are arranged apart, and the circle that
// arranges them is named (`circle.arranger`).
export async function amending(db: Db, circle: string): Promise<Amending | null> {
  const { rows } = await db.query<Omit<Amending, 'roles'>>(
    `SELECT c.id AS circle, c.name, c.purpose, c.procedure,
            (SELECT coalesce(json_agg(json_build_object('value', o.id, 'label', o.label) ORDER BY o.label), '[]')
             FROM motion.followed o WHERE o.id IN (SELECT membership_motion.procedures(cella.verdict_date()))) AS procedures,
            json_build_object('circle', d.id, 'name', d.name, 'deadline', to_char(cella.verdict_date() + 14, 'YYYY-MM-DD')) AS decider,
            c.name || '''s name, purpose and procedure change only by a motion of ' || d.name || ', which holds amend-circle: no one''s own write amends a circle' AS refused,
            c.name || '''s roles are made and changed only by a motion of ' || d.name || ', which holds amend-circle: no one''s own write changes a role' AS making,
            coalesce((SELECT a.name FROM circle.circle a WHERE a.id = circle.arranger(c.id, cella.verdict_date())), 'no circle') AS arranger
     FROM circle.circle c
     JOIN circle.circle d ON d.id = motion.decider(c.id, ARRAY['amend-circle'], cella.verdict_date())
     WHERE c.id = $1`,
    [circle],
  )
  if (!rows[0]) {
    return null
  }
  const roles = await db.query<Duty>(
    `SELECT r.id AS role, r.circle, r.name, r.duty, coalesce(r.holders::text, '') AS holders,
            json_build_object('circle', d.id, 'name', d.name, 'deadline', to_char(cella.verdict_date() + 14, 'YYYY-MM-DD')) AS decider,
            CASE WHEN r.circle = '*' THEN 'A role of every working circle is' ELSE c.name || '''s roles are' END
              || ' made and changed only by a motion of ' || d.name || ', which holds amend-circle: no one''s own write changes a role' AS refused
     FROM circle.circle c
     JOIN circle.role r ON r.circle = c.id OR (c.assembly AND r.circle = '*')
     JOIN circle.circle d ON d.id = motion.decider(r.circle, ARRAY['amend-circle'], cella.verdict_date())
     WHERE c.id = $1
     ORDER BY r.circle = '*', r.name`,
    [circle],
  )
  return { ...rows[0], roles: roles.rows }
}

// The org's particulars in force and the procedure protecting them, the
// assembly that alone replaces them, and the scope's address and
// timezone, as Settings' Organization page shows them to every member.
export async function organization(db: Db): Promise<Organization> {
  const { rows } = await db.query<Organization>(
    `SELECT (SELECT to_jsonb(p) FROM circle.particulars() p) AS particulars,
            (SELECT r.protected FROM circle.particulars() p JOIN policy.policy r ON r.id = p.policy) AS protected,
            CASE WHEN a.id IS NOT NULL THEN json_build_object('circle', a.id, 'name', a.name, 'deadline', to_char(cella.verdict_date() + 14, 'YYYY-MM-DD')) END AS decider,
            'The org''s particulars change only by a motion of ' || coalesce(a.name, 'the assembly')
              || ', which adopts them as a policy: no one''s own write changes them' AS refused,
            nullif(current_setting('cella.scope', true), '') AS scope,
            nullif(current_setting('cella.timezone', true), '') AS timezone,
            (SELECT j.subdivision FROM cella.jurisdiction j) AS subdivision
     FROM (SELECT) one LEFT JOIN circle.applied() a ON true`,
  )
  return rows[0]
}

// A circle's features page: whether it is the root, its features in
// force, every feature the org installed, the layout's groups, those
// the circle shows and the features it hides; the features the guard of
// enabling judges (`circle.judged`) and those the circle enables, its
// own setting apart from what it shows; whether the reader changes
// them at once, holding `arrange-features` over the circle by a seat, and
// otherwise the circle whose motion does, the circle itself where it
// holds the power over itself (`circle.arranger`), and why no write of
// the reader's changes them; none for a circle there is not. Where no
// circle holds it, the assembly is named, whose motion is refused until
// one does.
export async function featuring(db: Db, circle: string): Promise<Featuring | null> {
  const { rows } = await db.query<Featuring>(
    `SELECT c.id AS circle, c.name, c.assembly AS root, circle.features(c.id) AS features,
            (SELECT coalesce(json_agg(i.f ORDER BY i.f), '[]') FROM circle.installed() i(f)) AS installed,
            (SELECT coalesce(json_agg(json_build_object('id', g.id, 'name', g.name,
                      'features', (SELECT coalesce(json_agg(f.feat ORDER BY f.position), '[]') FROM circle.feature f WHERE f."group" = g.id)) ORDER BY g.position), '[]')
             FROM circle.feature_group g) AS groups,
            (SELECT coalesce(json_agg(s."group" ORDER BY s."group"), '[]') FROM circle.shown s WHERE s.circle = c.id) AS shown,
            (SELECT coalesce(json_agg(h.feat ORDER BY h.feat), '[]') FROM circle.hidden h WHERE h.circle = c.id) AS hidden,
            (SELECT coalesce(json_agg(j.f ORDER BY j.f), '[]') FROM circle.judged() j(f)) AS judged,
            (SELECT coalesce(json_agg(e.feat ORDER BY e.feat), '[]') FROM circle.enabled_feature e WHERE e.circle = c.id) AS enabled,
            circle_person.may(cella.reader(), 'arrange-features', NULL, c.id, cella.verdict_date()) AS may,
            json_build_object('circle', d.id, 'name', d.name, 'deadline', to_char(cella.verdict_date() + 14, 'YYYY-MM-DD')) AS decider,
            c.name || '''s features change only by a motion of ' || d.name || ', which holds arrange-features over '
              || CASE WHEN d.id = c.id THEN 'itself' ELSE c.name END || ': your own write does not change them' AS refused
     FROM circle.circle c
     JOIN circle.circle d ON d.id = coalesce(circle.arranger(c.id, cella.verdict_date()), circle.assembly())
     WHERE c.id = $1`,
    [circle],
  )
  return rows[0] ?? null
}

// A circle's rules page: its settings as it has them
// (`circle.settings`), and the circle that decides a rule changing them,
// the circle itself where it holds `adopt-policy`, else the assembly;
// none for a circle there is not.
export async function ruling(db: Db, circle: string): Promise<Ruling | null> {
  const { rows } = await db.query<Ruling>(
    `SELECT c.id AS circle, c.name, c.assembly,
            (SELECT coalesce(json_agg(to_jsonb(s) ORDER BY s.name), '[]') FROM circle.settings(c.id) s) AS settings,
            json_build_object('circle', d.id, 'name', d.name, 'deadline', to_char(cella.verdict_date() + 14, 'YYYY-MM-DD')) AS decider,
            c.name || '''s settings change only by a rule a motion of ' || d.name || ' adopts: no one''s own write changes them' AS refused
     FROM circle.circle c
     JOIN circle.circle d ON d.id = CASE WHEN c.assembly OR circle.holds(c.id, 'adopt-policy', cella.verdict_date(), c.id) THEN c.id ELSE circle.assembly() END
     WHERE c.id = $1`,
    [circle],
  )
  return rows[0] ?? null
}
