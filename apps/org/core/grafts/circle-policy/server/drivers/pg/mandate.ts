import type { Db } from '@cella/org-db'
import { sentences } from '@cella/org-policy/api'
import { copied, type Copy, type Granted, type Mandate, type Table, type Worded } from '../../../shared/models/index.ts'
import type { Loaded, Mandates } from '../../ports/index.ts'

// The function that copies each kind of copy a rule makes, in the write
// that adopts it; a right is the grant's own (`circle_policy.grant_from`).
const from: Partial<Record<Table, string>> = {
  disclosure: 'circle_policy.disclosure_from',
  publication: 'circle_policy.publication_from',
  particulars: 'circle_policy.particulars_from',
  setting_value: 'circle_policy.setting_from',
  human_only: 'circle_policy.human_only_from',
}

const day = (c: string) => `to_char(${c}, 'YYYY-MM-DD')`

// A policy's terms from the register, each value marked as written, the
// greatest of a name marked twice, as `circle_policy.mandated` reads it;
// and the mandates and copies it and the policy it replaces granted.
async function load(tx: Db, policy: string): Promise<Loaded> {
  const { rows } = await tx.query<{
    circle: string
    kind: string
    marks: Record<string, string>
    applies: string
    ends: string | null
    replaces: string | null
    mandates: (Mandate & { id: string })[]
    copies: Copy[]
  }>(
    `SELECT p.circle, p.kind, ${day('p.applies')} AS applies, ${day('p.ends')} AS ends, p.replaces,
       coalesce((SELECT jsonb_object_agg(v.name, v.literal) FROM (SELECT name, max(literal) AS literal FROM policy.value
                 WHERE policy = p.id GROUP BY name) v), '{}') AS marks,
       coalesce((SELECT json_agg(json_build_object('id', m.id::text, 'policy', m.policy, 'issuer', m.issuer, 'grantee', m.grantee,
                   'power', m.power, 'per', m.per, 'procedure', m.procedure, 'scope', m.scope, 'from', ${day('m."from"')},
                   'until', ${day('m.until')}, 'revoked', ${day('m.revoked')}))
                 FROM circle.mandate m WHERE m.policy IN (p.id, p.replaces)), '[]') AS mandates,
       coalesce((SELECT json_agg(c) FROM (
                   SELECT 'right' AS "table", policy, ${day('"from"')} AS "from", ${day('until')} AS until, ${day('revoked')} AS revoked FROM circle.right
                   UNION ALL SELECT 'disclosure', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.disclosure
                   UNION ALL SELECT 'publication', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.publication
                   UNION ALL SELECT 'particulars', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.particulars
                   UNION ALL SELECT 'setting_value', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.setting_value
                   UNION ALL SELECT DISTINCT 'human_only', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.human_only
                 ) c WHERE c.policy IN (p.id, p.replaces)), '[]') AS copies
     FROM policy.policy p WHERE p.id = $1`,
    [policy],
  )
  const p = rows[0]
  if (!p) {
    throw new Error(`circle-policy: ${policy} is no policy the register holds`)
  }
  return {
    terms: { circle: p.circle, kind: p.kind, marks: p.marks, until: p.ends, replaces: p.replaces },
    applies: p.applies,
    ends: p.ends,
    state: {
      mandates: new Map(p.mandates.map((m) => [Number(m.id), { ...m, id: Number(m.id) }])),
      copies: new Map(p.copies.map((c) => [copied(c.table, c.policy), c])),
    },
  }
}

const ids = (v: string[] | null | undefined): number[] => (v ?? []).map(Number)

// The Mandates port over the register and the circles' writes, on the
// write's transaction.
export const postgres = (tx: Db): Mandates => ({
  load: (policy) => load(tx, policy),

  async grant(policy, replaces, applies, copies, grants) {
    let revoked: number[] = []
    if (replaces) {
      const { rows } = await tx.query<{ revoked: string[] }>('SELECT revoked FROM circle.withdraw($1, $2::date)', [replaces, applies])
      revoked = ids(rows[0]?.revoked)
    }
    for (const table of copies) {
      const fn = from[table]
      if (fn) {
        await tx.query(`SELECT ${fn}($1)`, [policy])
      }
    }
    // The first human-only command and the disclosure its copies made,
    // read once made, as the entry carries their ids where it made any.
    const made = await tx.query<{ human_only: string | null; disclosure: string | null }>(
      `SELECT (SELECT min(h.id) FROM circle.human_only h WHERE h.policy = $1) AS human_only, (SELECT d.id FROM circle.disclosure d WHERE d.policy = $1) AS disclosure`,
      [policy],
    )
    const kept = {
      ...(made.rows[0]?.human_only ? { human_only: Number(made.rows[0].human_only) } : {}),
      ...(made.rows[0]?.disclosure ? { disclosure: Number(made.rows[0].disclosure) } : {}),
    }
    if (!grants) {
      return { mandate: null, right: null, revoked, ...kept }
    }
    const { rows } = await tx.query<{ mandate: string | null }>('SELECT circle_policy.grant_from($1) AS mandate', [policy])
    // The right it gave, read once given, as the entry carries its id.
    const given = await tx.query<{ id: string }>('SELECT id FROM circle.right WHERE policy = $1', [policy])
    return {
      mandate: rows[0]?.mandate === null || rows[0]?.mandate === undefined ? null : Number(rows[0].mandate),
      right: given.rows[0] ? Number(given.rows[0].id) : null,
      revoked,
      ...kept,
    }
  },

  async revoke(policy, ends) {
    const { rows } = await tx.query<{ mandate: string | null; revoked: string[] }>('SELECT mandate, revoked FROM circle.withdraw($1, $2::date)', [policy, ends])
    const row = rows[0]
    return { mandate: row?.mandate === null || row?.mandate === undefined ? null : Number(row.mandate), revoked: ids(row?.revoked) }
  },
})

// Each mandate's policy, a circle's copy of the default bundle its
// template's: its sentence as it reads, from the register, and the motion
// that adopted it; or null where the reader reads no such mandate; for
// each of the mandates it reads, in their order, their sentences read
// once for the call.
export async function worded(db: Db, ids: readonly string[]): Promise<(Worded | null)[]> {
  const { rows } = await db.query<{ id: string; policy: string; motion: string | null }>(
    `SELECT m.id::text AS id, coalesce(m.policy, t.policy) AS policy, p.motion FROM circle.mandate m
     LEFT JOIN circle.mandate t ON t.id = m.template LEFT JOIN policy.policy p ON p.id = coalesce(m.policy, t.policy) WHERE m.id = ANY($1::bigint[])`,
    [ids.filter((id) => /^\d+$/.test(id))],
  )
  const read = await sentences(db, [...new Set(rows.map((m) => m.policy))])
  const by = new Map(rows.map(({ id, ...m }) => [id, { ...m, sentence: read.get(m.policy) ?? m.policy }]))
  return ids.map((id) => by.get(id) ?? null)
}
