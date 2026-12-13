import type { Db } from '@cella/org-db'
import { sentences } from '@cella/org-policy/api'
import type { Granted, Worded } from '../../../shared/models/index.ts'
import type { Mandates } from '../../ports/index.ts'

// The mandate and the mandates revoked, as `circle_policy.mandate_from` and
// `circle_policy.mandate_ended` return them.
async function granted(tx: Db, sql: string, policy: string): Promise<Granted> {
  const { rows } = await tx.query<{ mandate: string | null; revoked: string[] | null }>(sql, [policy])
  const row = rows[0]
  return {
    mandate: row?.mandate === null || row?.mandate === undefined ? null : Number(row.mandate),
    revoked: (row?.revoked ?? []).map(Number),
  }
}

// The Mandates port over the graft's functions, on the write's
// transaction.
export const postgres = (tx: Db): Mandates => ({
  grant: (policy) => granted(tx, 'SELECT mandate, revoked FROM circle_policy.mandate_from($1)', policy),
  revoke: (policy) => granted(tx, 'SELECT mandate, revoked FROM circle_policy.mandate_ended($1)', policy),
})

// A mandate's policy, a circle's copy of the default bundle its
// template's: its sentence as it reads, from the register, and the motion
// that adopted it; or null where the reader reads no such mandate.
export async function worded(db: Db, id: string): Promise<Worded | null> {
  if (!/^\d+$/.test(id)) {
    return null
  }
  const { rows } = await db.query<{ policy: string; motion: string | null }>(
    `SELECT coalesce(m.policy, t.policy) AS policy, p.motion FROM circle.mandate m
     LEFT JOIN circle.mandate t ON t.id = m.template LEFT JOIN policy.policy p ON p.id = coalesce(m.policy, t.policy) WHERE m.id = $1`,
    [id],
  )
  const m = rows[0]
  if (!m) {
    return null
  }
  const read = await sentences(db, [m.policy])
  return { ...m, sentence: read.get(m.policy) ?? m.policy }
}
