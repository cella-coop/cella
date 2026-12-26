import { whole, type Db } from '@cella/org-db'
import { departures, inForce } from '@cella/org-policy/api'
import { cap, covers } from '@cella/org-circle/models'
import type { Deciding, Held, Issuing, Mandate, Proposing, Revising } from '../../../shared/models/circles.ts'
import { valued, type Disclosure } from '../../../shared/models/disclosure.ts'

// Every circle, the assembly first and the others by name, with the
// procedure its motions follow where no chain asks one (`motion.defaults_to`).
export async function deciding(db: Db): Promise<Deciding[]> {
  const { rows } = await db.query<Deciding>('SELECT id, name, motion.defaults_to(id, cella.verdict_date()) AS procedure FROM circle.circle ORDER BY assembly DESC, name')
  return rows
}

// What a policy grants in words, as `worded` writes it: what follows its
// power, up to "by motion", its cap or its scope. Read from its wording
// only to fill a Change's form, never by a guard.
const grants = (wording: string) => /\{power: [^}]+\}, to (.*?)(?:, by motion|, up to \{|, within \{|, in \{|, in its \{|$)/.exec(wording)?.[1] ?? ''

// What a circle's page offers to propose about it, the policies it has
// adopted that are in force, and the defaults of its form it left or
// never took. Its seats are decided by another circle holding
// `seat-member`, or else the assembly (`motion.decider`); a mandate in it
// is issued by the assembly, or by another circle that may decide about
// it and holds `adopt-policy` by motion.
export async function proposing(db: Db, circle: string): Promise<Proposing | null> {
  const found = await db.query<{ name: string; decider: Deciding }>(
    `SELECT c.name, json_build_object('id', d.id, 'name', d.name, 'procedure', motion.defaults_to(d.id, cella.verdict_date())) AS decider
     FROM circle.circle c
     JOIN circle.circle d ON d.id = motion.decider(c.id, ARRAY['seat-member'], cella.verdict_date())
     WHERE c.id = $1`,
    [circle],
  )
  if (!found.rows[0]) {
    return null
  }
  const circles = await db.query<{ id: string; name: string }>('SELECT id, name FROM circle.circle ORDER BY assembly DESC, name')
  const issuers = await db.query<Deciding>(
    `SELECT c.id, c.name, motion.defaults_to(c.id, cella.verdict_date()) AS procedure FROM circle.circle c
     WHERE c.assembly OR (motion.decides(c.id, $1) AND circle.holds(c.id, 'adopt-policy', cella.verdict_date(), $1))
     ORDER BY c.assembly DESC, c.name`,
    [circle],
  )
  const roles = await db.query<{ id: string; name: string }>(
    `SELECT r.id, r.name FROM circle.role r, circle.circle c
     WHERE c.id = $1 AND (r.circle = c.id OR (r.circle = '*' AND c.assembly)) ORDER BY r.circle = '*', r.name`,
    [circle],
  )
  // The members a mandate in it may be granted to: its own, and on the
  // assembly's page every circle's too.
  const members = await db.query<{ id: string; name: string }>(
    `SELECT x.id, x.name FROM (
       SELECT c.id, 'Members of ' || c.name AS name, 0 AS o FROM circle.circle c WHERE c.id = $1
       UNION ALL
       SELECT 'every', 'Members of every circle', 1 FROM circle.circle c WHERE c.id = $1 AND c.assembly
     ) x ORDER BY x.o`,
    [circle],
  )
  const mandates = await db.query<Omit<Held, 'text' | 'cap' | 'covers'> & { wording: string; currency: string; minorLimit: string | null; minorBudget: string | null; scopeName: string | null }>(
    `SELECT m.id::text AS id, m.policy, m.power || ' (' || coalesce(r.name, g.name, k.name) || ')' AS label,
            CASE WHEN r.id IS NOT NULL THEN 'role:' || m.grantee WHEN g.id IS NOT NULL THEN 'circle:' || m.grantee ELSE 'members:' || k.circle END AS grantee, m.power,
            cella.decimal(cella.minor(m."limit"), m.currency) AS "limit", cella.decimal(cella.minor(m.budget), m.currency) AS budget, m.per, m.scope,
            to_char(m."from", 'YYYY-MM-DD') AS "from", to_char(m.until, 'YYYY-MM-DD') AS until, m.issuer,
            coalesce(r.name, g.name, k.name) AS "granteeName", coalesce(i.name, m.issuer) AS "issuerName", s.name AS "scopeName",
            m.currency, cella.minor(m."limit") AS "minorLimit", cella.minor(m.budget) AS "minorBudget",
            CASE WHEN m."from" > cella.verdict_date() THEN 'pending' ELSE 'stands' END AS state,
            coalesce(w.legal, '') AS wording
     FROM circle.mandate m
     LEFT JOIN circle.role r ON r.id = m.grantee
     LEFT JOIN circle.circle g ON g.id = m.grantee
     LEFT JOIN (SELECT x.id, coalesce(c.id, 'every') AS circle, 'Members of ' || coalesce(c.name, 'every circle') AS name
                FROM circle.grantee x LEFT JOIN circle.circle c ON c.id = x.circle WHERE x.kind = 'members') k ON k.id = m.grantee
     LEFT JOIN circle.circle i ON i.id = m.issuer
     LEFT JOIN circle.circle s ON s.id = m.scope
     LEFT JOIN policy.wording w ON w.policy = m.policy
     WHERE (r.id = ANY($1) OR g.id = $2 OR (k.circle = ANY($3) AND m.template IS NULL)) AND (m.revoked IS NULL OR m.revoked > cella.verdict_date())
       AND (m.until IS NULL OR m.until > cella.verdict_date())
     ORDER BY r.id IS NULL, k.id IS NULL, coalesce(r.name, k.name, g.name), m.power, m.id`,
    [roles.rows.map((r) => r.id), circle, members.rows.map((m) => m.id)],
  )
  const open = await db.query<Proposing['open'][number]>(
    `SELECT m.motion, d.title, m.kind, to_char(d.deadline, 'YYYY-MM-DD') AS deadline
     FROM motion.circle_action m JOIN motion.motion d ON d.id = m.motion
     WHERE m.circle = $1 AND d.closed IS NULL ORDER BY d.deadline, m.motion`,
    [circle],
  )
  return {
    circle,
    name: found.rows[0].name,
    decider: found.rows[0].decider,
    issuers: issuers.rows,
    circles: circles.rows,
    roles: roles.rows,
    members: members.rows,
    mandates: mandates.rows.map(({ wording, currency, minorLimit, minorBudget, scopeName, ...m }) => ({
      ...m,
      text: grants(wording),
      cap: cap({ limit: whole(minorLimit, true), budget: whole(minorBudget, true), per: m.per as 'month' | 'year' | null, currency }),
      covers: covers({ scope: m.scope, scopeName }),
    })),
    open: open.rows,
    policies: await inForce(db, circle),
    departures: await departures(db, circle),
    disclosure: await disclosing(db, circle),
  }
}

// What a mandate's page offers to propose about it: changing or revoking
// it, while it stands on the verdict date, as the page of the circle that
// lists it offers, read from its grantee as the mandate holds it: the
// circle its role is of, the circle itself, or the circle whose members
// it names; a role every working circle has and the members of every
// circle are listed on the assembly's. Nothing once it is revoked or
// expired.
export async function revising(db: Db, mandate: string): Promise<Revising | null> {
  if (!/^\d+$/.test(mandate)) {
    return null
  }
  const { rows } = await db.query<{ policy: string; circle: string }>(
    `SELECT m.policy, coalesce(nullif(r.circle, '*'), g.id, k.circle, circle.assembly()) AS circle
     FROM circle.mandate m LEFT JOIN circle.role r ON r.id = m.grantee LEFT JOIN circle.circle g ON g.id = m.grantee
     LEFT JOIN circle.grantee k ON k.id = m.grantee AND k.kind = 'members'
     WHERE m.id = $1::bigint`,
    [mandate],
  )
  const found = rows[0]
  const p = found ? await proposing(db, found.circle) : null
  const held = p?.mandates.find((m) => m.policy === found?.policy)
  return p && held ? { circle: p.circle, circles: p.circles, held } : null
}

// A mandate as a motion's page names it: its power, its grantee and
// the circle that issued it by name, and its cap in minor units, read
// whole, which the page says in words.
const mandateColumns = `m.id::text AS id, m.power, coalesce(r.name, g.name, m.grantee) AS grantee, coalesce(i.name, m.issuer) AS issuer,
  cella.minor(m."limit") AS "limit", cella.minor(m.budget) AS budget, m.per`

// What a motion's actions do to the mandates (`motion.issues`): each
// grant's mandate and parent, each end's or replacement's mandate and
// what its close revokes, each mandate as its page names it.
export async function issuing(db: Db, motion: string): Promise<{ mandates: Issuing[] }> {
  const { rows } = await db.query<{ n: number; kind: 'policy' | 'end'; closed: boolean; granted: string | null; parent: string | null; flaw: string | null; ends: string | null; revokes: string[] | null }>(
    'SELECT n, kind, closed, granted::text, parent::text, flaw, ends::text, revokes::text[] AS revokes FROM motion.issues($1)',
    [motion],
  )
  const ids = [...new Set(rows.flatMap((r) => [r.granted, r.parent, r.ends, ...(r.revokes ?? [])]))].filter((id): id is string => id !== null)
  const named = await db.query<Mandate>(
    `SELECT ${mandateColumns} FROM circle.mandate m
     LEFT JOIN circle.role r ON r.id = m.grantee LEFT JOIN circle.circle g ON g.id = m.grantee
     LEFT JOIN circle.circle i ON i.id = m.issuer
     WHERE m.id = ANY($1::bigint[])`,
    [ids],
  )
  const by = new Map(named.rows.map((m) => [m.id, { ...m, limit: whole(m.limit, true), budget: whole(m.budget, true) }]))
  const of = (id: string | null) => (id === null ? null : (by.get(id) ?? null))
  return {
    mandates: rows.map((r) => ({
      n: r.n,
      kind: r.kind,
      closed: r.closed,
      granted: of(r.granted),
      parent: of(r.parent),
      flaw: r.flaw,
      ends: of(r.ends),
      revokes: (r.revokes ?? []).map(of).filter((m): m is Mandate => m !== null),
    })),
  }
}

// On the assembly's page, open books' disclosure rule in force on the
// verdict date (`circle.disclosed`), with the motion that adopted it, or
// none standing; on any other circle's, nothing.
async function disclosing(db: Db, circle: string): Promise<Disclosure | null> {
  const { rows } = await db.query<{ assembly: boolean; policy: string | null; motion: string | null; from: string | null; contributors: number | null; largest: string | null; two: string | null }>(
    `SELECT c.assembly, d.policy, p.motion, to_char(p.applies, 'YYYY-MM-DD') AS "from",
            d.contributors, d.largest::text AS largest, d.two::text AS two
     FROM circle.circle c
     LEFT JOIN circle.disclosed(cella.verdict_date()) d ON true
     LEFT JOIN policy.policy p ON p.id = d.policy
     WHERE c.id = $1`,
    [circle],
  )
  const found = rows[0]
  if (!found?.assembly) {
    return null
  }
  const largest = valued('largest', found.largest)
  const two = valued('two', found.two)
  const values = found.contributors === null || largest === null || two === null ? null : { contributors: found.contributors, largest, two }
  return { policy: found.policy, motion: found.motion, from: found.from, values }
}
