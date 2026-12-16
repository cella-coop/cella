import type { Db } from '@cella/org-db'
import type { Asked, People } from '../../../shared/models/admission.ts'

// What motions ask of members, for each motion or each member of the ids
// it reads, in their order.
export async function asked(db: Db, by: 'motion' | 'member', ids: readonly string[]): Promise<Asked[][]> {
  const { rows } = await db.query<Asked>(
    `SELECT a.motion || '/' || a.n AS id, a.motion, a.kind, a.member, mp.name, a.shares
     FROM membership_motion.action a LEFT JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = a.member
     WHERE a.${by} = ANY($1::text[])
     ORDER BY a.motion, a.n`,
    [ids],
  )
  return ids.map((id) => rows.filter((r) => r[by] === id))
}

// The members each motion's discussion names, of the ids it reads, in
// their order, by the reference each message gives: its author's
// address, and each handle it mentions that names one member.
export async function people(db: Db, motions: readonly string[]): Promise<People[]> {
  const { rows } = await db.query<{ motion: string; ref: string; address: string; name: string }>(
    `SELECT x.motion, x.ref, m.address, mp.name
     FROM (
       SELECT motion, member AS ref, member AS address FROM motion.messages WHERE motion = ANY($1::text[])
       UNION
       SELECT motion, handle, member FROM membership_motion.mention WHERE motion = ANY($1::text[]) AND member IS NOT NULL
     ) x
     JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = x.address`,
    [motions],
  )
  return motions.map((d) => Object.fromEntries(rows.filter((r) => r.motion === d).map((r) => [r.ref, { address: r.address, name: r.name }])))
}
