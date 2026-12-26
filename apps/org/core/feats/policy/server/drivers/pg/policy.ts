import type { Db } from '@cella/org-db'
import type { Adopting, Default, Left, Ordered, Policy, Standing } from '../../../shared/models/index.ts'

// The register's pg driver: every statement the feat runs, each write's
// on the transaction the write that adopts or ends a policy hands it.

// Adopts a policy in the write's transaction, through the register's own
// function; a flawed wording or a replacement of a policy not in force is
// refused there. Returns its id.
export async function adopting(tx: Db, p: Adopting): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    'SELECT policy.adopt($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11) AS id',
    [p.circle, p.kind, p.legal, p.friendly ?? null, p.motion, p.n, p.applies, p.until ?? null, p.replaces ?? null, p.protected ?? null, p.takes ?? null],
  )
  return rows[0].id
}

const select = `SELECT p.id, p.circle, p.kind, p.motion, policy.sentence(w.legal) AS sentence, w.legal, w.friendly,
         coalesce((SELECT json_agg(json_build_object('name', v.name, 'type', v.type, 'literal', v.literal, 'value', v.value, 'stricter', v.stricter) ORDER BY v.n)
                   FROM policy.value v WHERE v.policy = p.id), '[]') AS values,
         to_char(p.adopted, 'YYYY-MM-DD') AS adopted, to_char(p.applies, 'YYYY-MM-DD') AS applies,
         to_char(p.ends, 'YYYY-MM-DD') AS ends, p.replaces, p.protected, p.takes,
         coalesce((SELECT d.hash <> policy.hash(CASE WHEN policy.open(d.kind, d.legal) THEN policy.predicate(w.legal) ELSE w.legal END, w.friendly)
                   OR d.protected IS DISTINCT FROM p.protected FROM policy.default d WHERE d.id = p.takes), false) AS outdated
  FROM policy.policy p JOIN policy.wording w ON w.policy = p.id`

// The policies of a circle in force today, by the day each applies.
export async function inForce(db: Db, circle: string): Promise<Policy[]> {
  const { rows } = await db.query<Policy>(
    `${select} WHERE p.id IN (SELECT f.id FROM policy.in_force($1, cella.verdict_date()) f) ORDER BY p.applies, p.id`,
    [circle],
  )
  return rows
}

// Every policy the register keeps, in force or not, newest first.
export async function register(db: Db): Promise<Policy[]> {
  const { rows } = await db.query<Policy>(`${select} ORDER BY p.adopted DESC, p.id DESC`)
  return rows
}

// Ends a policy on the verdict date in the write's transaction, by the
// motion's action `n`, through the register's own function; a policy not
// in force is refused there. Returns the day it ends.
export async function ending(tx: Db, policy: string, motion: string, n: number): Promise<string> {
  const { rows } = await tx.query<{ ends: string }>(`SELECT to_char(policy.end($1, $2, $3), 'YYYY-MM-DD') AS ends`, [policy, motion, n])
  return rows[0].ends
}

// The legal wording of each policy named, as it reads, by its id.
export async function sentences(db: Db, ids: string[]): Promise<Map<string, string>> {
  const { rows } = await db.query<{ id: string; sentence: string }>(
    'SELECT w.policy AS id, policy.sentence(w.legal) AS sentence FROM policy.wording w WHERE w.policy = ANY($1)',
    [ids],
  )
  return new Map(rows.map((r) => [r.id, r.sentence]))
}

// A circle's policies in force on a day, in their order: each where the
// first policy of its line reads (the policy it replaces, the one that
// one replaced, and so on back), by the motion and the action that
// adopted that one, so a replacement takes the place of the policy it
// replaces. As the document feat generates the statutes.
export async function inOrder(db: Db, circle: string, day: string): Promise<Ordered[]> {
  const { rows } = await db.query<Ordered>(
    `WITH RECURSIVE line (id, first) AS (
       SELECT p.id, p.id FROM policy.policy p WHERE p.replaces IS NULL
       UNION ALL
       SELECT p.id, l.first FROM policy.policy p JOIN line l ON p.replaces = l.id
     )
     SELECT f.id, f.kind, policy.sentence(w.legal) AS sentence
     FROM policy.in_force($1, $2::date) f
     JOIN policy.wording w ON w.policy = f.id
     JOIN line l ON l.id = f.id
     JOIN policy.policy o ON o.id = l.first
     ORDER BY o.motion, o.n`,
    [circle, day],
  )
  return rows
}

// Each legal form the register offers, by its id, label and region, in
// its ids' order, as the founding page offers them to choose from.
export async function forms(db: Db): Promise<{ id: string; label: string; region: string }[]> {
  const { rows } = await db.query<{ id: string; label: string; region: string }>(`SELECT id, label, region FROM policy.form ORDER BY id`)
  return rows
}

// The defaults of the form `form`, in its order, by their keys, kinds,
// wordings and protection, as the motion feat's template generator takes
// them.
export async function offered(db: Db, form: string): Promise<{ key: string; kind: string; legal: string; friendly: string | null; protected: string | null }[]> {
  const { rows } = await db.query<{ key: string; kind: string; legal: string; friendly: string | null; protected: string | null }>(
    `SELECT key, kind, legal, friendly, protected FROM policy.default WHERE form = $1 ORDER BY n`,
    [form],
  )
  return rows
}

// Every default the register offers, form by form in its order, as the
// New motion form offers them to take.
export async function defaults(db: Db): Promise<Default[]> {
  const { rows } = await db.query<Default>(
    `SELECT d.id, f.label || ', ' || f.region AS form, d.kind, policy.sentence(d.legal) AS sentence, d.source,
            to_char(d.reviewed, 'YYYY-MM-DD') AS reviewed
     FROM policy.default d JOIN policy.form f ON f.id = d.form ORDER BY f.id, d.n`,
  )
  return rows
}

// Where each default stands in a circle on a day, today unless one is
// named, in its form's order (`policy.standing`).
export async function standing(db: Db, circle: string, day?: string): Promise<Standing[]> {
  const { rows } = await db.query<Standing>(
    `SELECT s.id, s.form_label AS form, s.kind, s.sentence, s.source, to_char(s.reviewed, 'YYYY-MM-DD') AS reviewed,
            s.standing, s.policy, s.left_by AS "leftBy", to_char(s.left_on, 'YYYY-MM-DD') AS "leftOn"
     FROM policy.standing($1, coalesce($2::date, cella.verdict_date())) s`,
    [circle, day ?? null],
  )
  return rows
}

// The defaults each motion left, by its actions (`policy.left_by`), for
// each of the motions it reads, in their order, in one query for the
// call.
export async function leftBy(db: Db, motions: readonly string[]): Promise<Left[][]> {
  const { rows } = await db.query<Left & { motion: string }>(
    `SELECT m.motion, l.id, l.form_label AS form, l.sentence, l.policy, l.action
     FROM unnest($1::text[]) WITH ORDINALITY m(motion, n) CROSS JOIN LATERAL policy.left_by(m.motion) l ORDER BY m.n`,
    [motions],
  )
  return motions.map((id) => rows.filter((r) => r.motion === id).map(({ motion: _, ...l }) => l))
}

// The defaults of its form a circle left, let lapse or never took, on a
// day, today unless one is named: as its page lists them and the
// statutes read them.
export async function departures(db: Db, circle: string, day?: string): Promise<Standing[]> {
  return (await standing(db, circle, day)).filter((s) => s.standing === 'left' || s.standing === 'lapsed' || s.standing === 'not taken')
}
