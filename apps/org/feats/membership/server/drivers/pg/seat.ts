import type { Permission } from '@cella/org-actions'
import { whole, type Db, type Judged } from '@cella/org-db'
import { sentences } from '@cella/org-policy/api'
import type { Held, Seat } from '@cella/org-circle/models'
import type { Power } from '../../../shared/models/power.ts'

const seat = `p.id::text AS id, p.circle, c.name AS "circleName", p.member, mp.name AS "memberName", p.role, r.name AS "roleName",
  to_char(p.since, 'YYYY-MM-DD') AS since, to_char(p.until, 'YYYY-MM-DD') AS until, c.procedure, c.assembly AS root`

const from = `FROM circle.seat p
  JOIN circle.circle c ON c.id = p.circle
  LEFT JOIN person.person mp ON mp.address = p.member
  LEFT JOIN circle.role r ON r.id = p.role`

// The seats in a circle, or a person's, member or not; ended ones last.
export async function seats(db: Db, by: { circle?: string; member?: string }): Promise<Seat[]> {
  const { rows } = await db.query<Seat>(
    `SELECT ${seat} ${from}
     WHERE ($1::text IS NULL OR p.circle = $1) AND ($2::text IS NULL OR p.member = $2)
     ORDER BY p.until IS NOT NULL, p.role IS NULL, mp.name, c.name`,
    [by.circle ?? null, by.member ?? null],
  )
  return rows
}

// The mandates a member holds on the verdict date, as `circle_person.holds`
// gives them: what `circle_person.may` grants them, before any limit is
// spent, the participant's once for each circle they sit in, a circle's
// copy of the default bundle by its role and its template's policy.
export async function held(db: Db, member: string): Promise<Held[]> {
  const { rows } = await db.query<Omit<Held, 'sentence'>>(
    `SELECT md.id || '@' || h.circle AS id, md.power, coalesce(md.policy, tm.policy) AS policy, cella.minor(md."limit") AS "limit",
       coalesce(cg.role, md.grantee) AS role, h.circle, c.name AS "circleName"
     FROM circle_person.holds($1, cella.verdict_date()) h
     JOIN circle.mandate md ON md.id = h.mandate
     LEFT JOIN circle.mandate tm ON tm.id = md.template
     LEFT JOIN circle.grantee cg ON cg.id = md.grantee AND cg.kind = 'circle_role'
     JOIN circle.circle c ON c.id = h.circle
     ORDER BY md.power, c.name, md.id`,
    [member],
  )
  // Each mandate reads as its policy's sentence, from the register.
  const read = await sentences(db, rows.map((r) => r.policy))
  return rows.map((r) => ({ ...r, sentence: read.get(r.policy) ?? r.policy, limit: whole(r.limit, true) }))
}

// Every power a person holds on the verdict date and what through, as
// `circle_person.may` and `circle_person.entitled` grant it: each mandate
// `circle_person.holds` gives, in the circle of its seat, with the tenure
// that holds its role there, a circle's role's by the role it is, none
// for the participant's, and its caps and scope; and each right `circle_person.rights` gives, with its power and
// limit, which it reads as its owner and answers the reader for
// themselves, or for anyone where they are a member: never by joining
// `circle.right`, which a non-member reads no row of. A power held twice
// is listed twice.
export async function powers(db: Db, member: string): Promise<Power[]> {
  const { rows } = await db.query<Power>(
    `SELECT 'm' || md.id || '@' || h.circle || coalesce('#' || t.id, '') AS id, md.power, md.id::text AS mandate,
       h.circle, c.name AS "circleName", t.role, r.name AS "roleName", t.id::text AS tenure,
       to_char(t.since, 'YYYY-MM-DD') AS since, to_char(t.until, 'YYYY-MM-DD') AS until,
       cella.minor(md."limit") AS "limit", cella.minor(md.budget) AS budget, md.per, md.scope, sc.name AS "scopeName", NULL::text AS "right"
     FROM circle_person.holds($1, cella.verdict_date()) h
     JOIN circle.mandate md ON md.id = h.mandate
     JOIN circle.circle c ON c.id = h.circle
     LEFT JOIN circle.grantee cg ON cg.id = md.grantee AND cg.kind = 'circle_role'
     LEFT JOIN circle.tenure t ON t.holder = $1 AND t.role = coalesce(cg.role, md.grantee) AND t.circle = h.circle
       AND (t.since IS NULL OR t.since <= cella.verdict_date()) AND (t.until IS NULL OR t.until > cella.verdict_date())
     LEFT JOIN circle.role r ON r.id = t.role
     LEFT JOIN circle.circle sc ON sc.id = md.scope
     UNION ALL
     SELECT 'r' || g.id, g.power, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
       cella.minor(g."limit"), NULL, NULL, NULL, NULL, g."right"
     FROM circle_person.rights($1, cella.verdict_date()) g
     ORDER BY power, "right" NULLS FIRST, "circleName", tenure NULLS LAST, mandate`,
    [member],
  )
  return rows.map((r) => ({ ...r, limit: whole(r.limit, true), budget: whole(r.budget, true) }))
}

// The circles each member sits in now, by address.
export const circlesOf = `SELECT member AS id, string_agg(DISTINCT circle, ', ' ORDER BY circle) AS circles
  FROM circle.seat WHERE until IS NULL GROUP BY member`

// How many members sit in each circle now, by circle, none where no one does.
export const seated = `SELECT c.id, count(DISTINCT p.member)::int AS seated
  FROM circle.circle c LEFT JOIN circle.seat p ON p.circle = c.id AND p.until IS NULL GROUP BY c.id`

// Whether the reader reads where people sit: a member of the scope reads
// every seat, and anyone signed in reads them where the coop publishes
// its seats; a non-member reads none, not even their own, so their page
// says where they sit is not theirs to read rather than that they sit
// nowhere (circle's "Who reads the structure").
export async function readsSeats(db: Db): Promise<boolean> {
  const { rows } = await db.query<{ reads: boolean }>(`SELECT circle.inside() OR circle.published('seats') AS reads`)
  return rows[0]?.reads ?? false
}

// A member's name, for their page to call them by when they sit nowhere.
export async function named(db: Db, member: string): Promise<string> {
  const { rows } = await db.query<{ name: string }>('SELECT name FROM person.person WHERE address = $1', [member])
  return rows[0]?.name ?? member
}

// Whether a person holds a power over a record of a circle on the verdict
// date, by a seat's mandate covering it or by a right, as circle-person's
// guard on every write with a power asks.
export async function may(db: Db, actor: string, power: string, circle: string): Promise<boolean> {
  const { rows } = await db.query<{ may: boolean }>(
    `SELECT circle_person.may($1, $2, NULL, $3, cella.verdict_date())
         OR circle_person.entitled($1, $2, NULL, cella.verdict_date()) AS may`,
    [actor, power, circle],
  )
  return rows[0]?.may ?? false
}

// Why the reader may not make each write on a record of each circle,
// before they make it, in one read: circle-person's judgement of each op
// over each circle, the guard's own function with no amount
// (`circle_person.judged`), for those it refuses alone.
export async function judge(db: Db, ops: Permission[], circles: (string | null)[]): Promise<Judged[]> {
  if (!ops.length || !circles.length) {
    return []
  }
  const { rows } = await db.query<Judged & { reason: string | null }>(
    'SELECT o AS op, c AS circle, circle_person.judged(o, c) AS reason FROM unnest($1::text[]) o CROSS JOIN unnest($2::text[]) c',
    [ops, circles],
  )
  return rows.filter((r): r is Judged => r.reason !== null)
}
