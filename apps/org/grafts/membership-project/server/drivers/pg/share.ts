import { whole, type Db } from '@cella/org-db'
import type { Placed, Granted, Held, Pot } from '../../../shared/models/share.ts'

// What each project has shared out, by project, nothing where it has
// shared none.
export const shared = 'SELECT project AS id, shared FROM membership_project.pot'

// The pot of each project of the ids it reads, in their order: its
// budget, its shares and its project members, with the active members a share or a
// seat may go to, read once for the call.
export async function pot(db: Db, projects: readonly string[]): Promise<Pot[]> {
  const { rows } = await db.query<{ project: string; budget: string | null; shared: string; remaining: string | null; archived: boolean }>(
    `SELECT t.project, t.budget, t.shared, t.remaining, p.archived IS NOT NULL AS archived
     FROM membership_project.pot t JOIN project.portfolio p ON p.id = t.project WHERE t.project = ANY($1::text[])`,
    [projects],
  )
  const { rows: shares } = await db.query<Omit<Granted, 'amount'> & { amount: string; project: string }>(
    `SELECT s.project, s.id::text AS id, s.member, mp.name, cella.minor(s.amount) AS amount, to_char(s.granted, 'YYYY-MM-DD') AS granted
     FROM membership_project.share s JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = s.member
     WHERE s.project = ANY($1::text[]) ORDER BY s.granted, s.id`,
    [projects],
  )
  const { rows: members } = await db.query<{ address: string; name: string }>(
    `SELECT m.address, p.name FROM membership.roster m JOIN person.person p ON p.address = m.address WHERE membership.active(m.address, cella.verdict_date()) ORDER BY p.name`,
  )
  // Its lead and its project members read through core's `circle.linked`,
  // each of a project its reader reads, so a member they cannot read is
  // Restricted: their address and name null, a project member after those
  // they read.
  const { rows: leads } = await db.query<Placed & { project: string }>(
    `SELECT l.project, m.address, p.name FROM circle.linked(NULL::membership_project.lead) l
     JOIN project.portfolio pr ON pr.id = l.project
     LEFT JOIN (membership.roster m JOIN person.person p ON p.address = m.address) ON m.address = l.member
     WHERE l.project = ANY($1::text[])`,
    [projects],
  )
  const { rows: placed } = await db.query<Placed & { project: string }>(
    `SELECT c.project, m.address, p.name FROM circle.linked(NULL::membership_project.member) c
     JOIN project.portfolio pr ON pr.id = c.project
     LEFT JOIN (membership.roster m JOIN person.person p ON p.address = m.address) ON m.address = c.member
     WHERE c.project = ANY($1::text[]) ORDER BY m.address IS NULL, p.name, m.address`,
    [projects],
  )
  const n = (x: string | null | undefined) => whole(x, true)
  const of = <T extends { project: string }>(all: T[], p: string) => all.filter((r) => r.project === p).map(({ project: _, ...r }) => r)
  return projects.map((p) => {
    const r = rows.find((t) => t.project === p)
    return {
      budget: n(r?.budget),
      shared: whole(r?.shared ?? 0),
      remaining: n(r?.remaining),
      shares: of(shares, p).map((s) => ({ ...s, amount: whole(s.amount) })),
      members,
      archived: r?.archived ?? false,
      lead: of(leads, p)[0] ?? null,
      placed: of(placed, p),
    }
  })
}

// The shares of each member of the addresses it reads, in their order,
// across projects, the latest first.
export async function held(db: Db, members: readonly string[]): Promise<Held[][]> {
  const { rows } = await db.query<Omit<Held, 'amount'> & { amount: string; member: string }>(
    `SELECT s.member, s.id::text AS id, s.project, p.title, cella.minor(s.amount) AS amount, to_char(s.granted, 'YYYY-MM-DD') AS granted
     FROM membership_project.share s JOIN project.portfolio p ON p.id = s.project
     WHERE s.member = ANY($1::text[]) ORDER BY s.granted DESC, s.id DESC`,
    [members],
  )
  return members.map((m) => rows.filter((r) => r.member === m).map(({ member: _, ...r }) => ({ ...r, amount: whole(r.amount) })))
}
