import { whole, type Db, type Read } from '@cella/org-db'
import type { Circle, Depth, Detail, Kept, Lens, Standing, Provenance, Role, Sat, Spans } from '../../../shared/models/circle.ts'

// Circles never nest, so they list the assembly first and the others by
// name.
const order = '(CASE WHEN c.assembly THEN 0 ELSE 1 END)::text || c.name'

// The circles as the collection lists them.
export const listing: Read = {
  sql: `SELECT c.id, c.name, c.assembly, c.purpose, c.procedure, c.icon, ${order} AS listed FROM circle.circle c`,
  order: 'listed',
}

// The circles, the assembly first and the others by name.
export async function circles(db: Db): Promise<Circle[]> {
  const { rows } = await db.query<Circle>(`SELECT c.id, c.name, c.assembly, c.purpose, c.procedure, c.icon FROM circle.circle c ORDER BY ${order}`)
  return rows
}

// The circles a person sits in on any day from `from` to `until`, both
// included, by any seat, the assembly first and the others by name.
export async function sitting(db: Db, person: string, from: string, until: string): Promise<Sat[]> {
  const { rows } = await db.query<Sat>(
    `SELECT c.id, c.name FROM circle.circle c
     WHERE EXISTS (
       SELECT FROM circle.seat s WHERE s.circle = c.id AND s.member = $1
         AND (s.since IS NULL OR s.since <= $3::date) AND (s.until IS NULL OR s.until > $2::date)
     )
     ORDER BY ${order}`,
    [person, from, until],
  )
  return rows
}

// Every circle a person has sat in, by any seat, the assembly first and
// the others by name, each with its seats' spans, earliest first, so a
// form reads the circles of whichever day it names (`sittingOn`).
export async function spans(db: Db, person: string): Promise<Spans[]> {
  const { rows } = await db.query<Sat & { since: string | null; until: string | null }>(
    `SELECT c.id, c.name, to_char(s.since, 'YYYY-MM-DD') AS since, to_char(s.until, 'YYYY-MM-DD') AS until
     FROM circle.circle c JOIN circle.seat s ON s.circle = c.id
     WHERE s.member = $1
     ORDER BY ${order}, s.since NULLS FIRST`,
    [person],
  )
  const by = new Map<string, Spans>()
  for (const { id, name, since, until } of rows) {
    const c = by.get(id) ?? { id, name, spans: [] }
    c.spans.push({ since, until })
    by.set(id, c)
  }
  return [...by.values()]
}

// The circles a person may lens the coop on: every circle they read,
// the assembly first, then those they sit in on `day`, then the rest,
// each in the circles' order, with the features each enabled. A person
// who reads no circle, as one who is no member reads none, has the
// assembly alone, as `circle.applied()` names it to whoever may apply:
// the circle every read of theirs narrows to.
export async function lenses(db: Db, person: string, day: string): Promise<Lens[]> {
  const { rows } = await db.query<Lens>(
    `SELECT c.id, c.name, c.assembly, c.icon, circle.features(c.id) AS features, EXISTS (
       SELECT FROM circle.seat s WHERE s.circle = c.id AND s.member = $1
         AND (s.since IS NULL OR s.since <= $2::date) AND (s.until IS NULL OR s.until > $2::date)
     ) AS sits
     FROM circle.circle c
     ORDER BY c.assembly DESC, sits DESC, ${order}`,
    [person, day],
  )
  if (rows.length) {
    return rows
  }
  const root = await db.query<Lens>(
    `SELECT a.id, a.name, true AS assembly, NULL::text AS icon, circle.features(a.id) AS features, false AS sits FROM circle.applied() a`,
  )
  return root.rows
}

// A circle, its roles, those every circle but the assembly has among
// them, and how the mandates link it to the other circles: those that
// issued what it and its roles hold, and those it issued to.
export async function circle(db: Db, id: string): Promise<Detail | null> {
  const found = await db.query<Circle>('SELECT c.id, c.name, c.assembly, c.purpose, c.procedure, c.icon FROM circle.circle c WHERE c.id = $1', [id])
  const c = found.rows[0]
  if (!c) {
    return null
  }
  const roles = await db.query<Role>(
    `SELECT id, circle, name, duty FROM circle.role WHERE circle = $1 OR (circle = '*' AND NOT $2) ORDER BY circle = '*', name`,
    [id, c.assembly],
  )
  // A grantee is this circle's when it is the circle, one of its own
  // roles, a role every circle has as held in it or its members; a role
  // every circle has, and the members of every circle, link no circle by
  // itself.
  const links = await db.query<{ id: string; name: string; way: 'issuer' | 'issued' }>(
    `SELECT DISTINCT o.id, o.name, 'issuer' AS way
     FROM circle.mandate m JOIN circle.circle o ON o.id = m.issuer
     WHERE o.id <> $1 AND (m.grantee = $1 OR m.grantee IN (SELECT r.id FROM circle.role r WHERE r.circle = $1)
       OR m.grantee IN (SELECT k.id FROM circle.grantee k WHERE k.kind IN ('circle_role', 'members') AND k.circle = $1))
     UNION
     SELECT DISTINCT o.id, o.name, 'issued'
     FROM circle.mandate m
     LEFT JOIN circle.role r ON r.id = m.grantee
     LEFT JOIN circle.grantee cr ON cr.id = m.grantee AND cr.kind IN ('circle_role', 'members')
     JOIN circle.circle o ON o.id = coalesce(cr.circle, r.circle, m.grantee)
     WHERE m.issuer = $1 AND o.id <> $1
     ORDER BY name`,
    [id],
  )
  return {
    ...c,
    issuers: links.rows.filter((l) => l.way === 'issuer').map(({ id, name }) => ({ id, name })),
    issued: links.rows.filter((l) => l.way === 'issued').map(({ id, name }) => ({ id, name })),
    roles: roles.rows,
  }
}

// A mandate's cap in minor units, read whole, never through a float.
const capped = <T extends Standing>(m: T): T => ({ ...m, limit: whole(m.limit, true), budget: whole(m.budget, true) })

// A mandate's grant as its page reads it, `m` the mandate: its grantee's
// name and circle, a circle's role's its role's name and that circle,
// a circle's members as such and that circle, the members of every
// circle as such and none,
// its issuer's name and that of the circle its scope
// covers, its policy, a circle's copy of the default bundle its template's, and where it stands on the verdict date, an end by revocation or term since the day
// it came.
const held = `m.id::text, m.grantee,
  coalesce(r.name, kr.name, CASE WHEN cr.kind = 'members' THEN 'Members of ' || coalesce(mc.name, 'every circle') END, g.name, m.grantee) AS "granteeName",
  CASE WHEN cr.id IS NOT NULL THEN cr.circle WHEN r.id IS NULL THEN g.id WHEN r.circle <> '*' THEN r.circle END AS circle,
  m.issuer, coalesce(i.name, m.issuer) AS "issuerName", s.name AS "scopeName", m.parent::text, m.power, coalesce(m.policy, t.policy) AS policy, m.procedure,
  m.currency, cella.minor(m."limit") AS "limit", cella.minor(m.budget) AS budget, m.per, m.scope,
  to_char(m."from", 'YYYY-MM-DD') AS "from", to_char(m.until, 'YYYY-MM-DD') AS until, to_char(m.revoked, 'YYYY-MM-DD') AS revoked,
  CASE WHEN m.revoked <= cella.verdict_date() AND (m.until IS NULL OR m.revoked <= m.until) THEN 'revoked'
       WHEN m.until <= cella.verdict_date() THEN 'expired'
       WHEN m."from" > cella.verdict_date() THEN 'pending'
       ELSE 'stands' END AS state,
  to_char(CASE WHEN m.revoked <= cella.verdict_date() AND (m.until IS NULL OR m.revoked <= m.until) THEN m.revoked
       WHEN m.until <= cella.verdict_date() THEN m.until
       ELSE m."from" END, 'YYYY-MM-DD') AS since`
const joined = `LEFT JOIN circle.role r ON r.id = m.grantee
  LEFT JOIN circle.grantee cr ON cr.id = m.grantee AND cr.kind IN ('circle_role', 'members')
  LEFT JOIN circle.role kr ON kr.id = cr.role
  LEFT JOIN circle.circle mc ON mc.id = cr.circle AND cr.kind = 'members'
  LEFT JOIN circle.circle g ON g.id = m.grantee
  LEFT JOIN circle.circle i ON i.id = m.issuer
  LEFT JOIN circle.circle s ON s.id = m.scope
  LEFT JOIN circle.mandate t ON t.id = m.template`

// The mandates as the collection lists them, by power, then by the day
// each came.
export const mandating: Read = {
  sql: `SELECT ${held} FROM circle.mandate m ${joined}`,
  order: 'power, "from", id::bigint',
}

// A mandate and where its authority comes from: its chain by
// `circle.chain`, from the root the assembly issued down to itself, and
// what was issued under it by `circle.under`, each read as the structure
// is, so a link the reader does not read is left out, and with it every
// link above, withheld where the highest link read has a parent; or null
// where the reader reads no such mandate.
export async function mandate(db: Db, id: string): Promise<Provenance | null> {
  if (!/^\d+$/.test(id)) {
    return null
  }
  const found = await db.query<Standing>(`SELECT ${held} FROM circle.mandate m ${joined} WHERE m.id = $1`, [id])
  const m = found.rows[0]
  if (!m) {
    return null
  }
  const chain = await db.query<Depth>(
    `SELECT ${held}, k.depth FROM circle.chain($1) k JOIN circle.mandate m ON m.id = k.id ${joined} ORDER BY k.depth`,
    [id],
  )
  const under = await db.query<Depth>(
    `SELECT ${held}, u.depth FROM circle.under($1) u JOIN circle.mandate m ON m.id = u.id ${joined} WHERE u.depth > 0 ORDER BY u.depth, m.id`,
    [id],
  )
  const withheld = (chain.rows[0]?.parent ?? null) !== null
  return { ...capped(m), chain: chain.rows.map(capped), under: under.rows.map(capped), withheld }
}

// The assembly's id, the coop's root, which a member who does not read
// its row is still in where they have chosen no other circle.
export async function assembly(db: Db): Promise<string | null> {
  const { rows } = await db.query<{ id: string | null }>('SELECT circle.assembly() AS id')
  return rows[0]?.id ?? null
}

// The views circles keep of `collection` that a reader in `inside` is
// offered: that circle's own, then those the other circles publish,
// by circle, then by name, as row-level security lets them read.
export async function kept(db: Db, collection: string, inside: string | null): Promise<Kept[]> {
  const { rows } = await db.query<Kept>(
    `SELECT v.id AS view, v.circle, v.collection, v.name, v.spec, v.published FROM circle.view v
     WHERE v.collection = $1 AND (v.circle = $2 OR v.published)
     ORDER BY v.circle = $2 DESC, v.circle, v.name, v.id`,
    [collection, inside],
  )
  return rows
}

// The feats the coop retired, in the order of their names: a slice
// joining one is built read-only, and the shell draws none of its forms.
export async function retired(db: Db): Promise<string[]> {
  const { rows } = await db.query<{ feat: string }>('SELECT f AS feat FROM circle.retired() f')
  return rows.map((r) => r.feat)
}

// The feats the build holds, in the order of their names, each with the
// countries it holds jurisdiction data for, none where it keeps none, as
// `cella migrate` writes the catalogue: what the motion feat's template
// generator installs from.
export async function catalogue(db: Db): Promise<{ feat: string; countries: string[] | null }[]> {
  const { rows } = await db.query<{ feat: string; countries: string[] | null }>('SELECT feat, countries FROM circle.catalogue ORDER BY feat')
  return rows
}
