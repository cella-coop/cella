import type { Db } from '@cella/org-db'
import type { Assigned } from '../../../shared/models/assignment.ts'

// Who does each task, by task: the assignee's name, which a board may
// group by, and their address, by which their page jumps to their tasks.
// Its assignments read through core's `circle.linked`, so a member its
// reader cannot read is named Restricted, with no address.
export const assignees = `SELECT a.task AS id, coalesce(mp.name, 'Restricted') AS assignee, m.address AS assigned
  FROM circle.linked(NULL::membership_task.assignment) a
  LEFT JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = a.member`

// Who does each task of the ids it reads, in their order, none where it
// is unassigned, each with the active members it may go to, read once
// for the call. Its assignments read through core's `circle.linked`,
// each of a task its reader reads, so a member they cannot read is
// Restricted: assigned, their address and name null.
export async function assigned(db: Db, tasks: readonly string[]): Promise<Assigned[]> {
  const { rows } = await db.query<{ task: string; address: string | null; name: string | null }>(
    `SELECT a.task, m.address, mp.name FROM circle.linked(NULL::membership_task.assignment) a
     JOIN task.worklist t ON t.id = a.task
     LEFT JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = a.member
     WHERE a.task = ANY($1::text[])`,
    [tasks],
  )
  const { rows: members } = await db.query<{ address: string; name: string }>(
    `SELECT m.address, p.name FROM membership.roster m JOIN person.person p ON p.address = m.address WHERE membership.active(m.address, cella.verdict_date()) ORDER BY p.name`,
  )
  const by = new Map(rows.map(({ task, ...a }) => [task, a]))
  return tasks.map((t) => ({ assignee: by.get(t) ?? null, members }))
}
