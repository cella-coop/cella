import { whole, type Db } from '@cella/org-db'
import type { Commissioned, For } from '../../../shared/models/commission.ts'

// The contact each project is for, by project: its name, and its id, by
// which a contact's Projects tab lists its projects; one its reader
// cannot read named Restricted, with no id.
export const contactOf = `SELECT m.project AS id, coalesce(c.name, 'Restricted') AS contact, c.id AS contact_id
  FROM circle.linked(NULL::contact_project.commission) m LEFT JOIN contact.named c ON c.id = m.contact`

// Whom each project of the ids it reads is for, in their order, none
// where it is linked to no contact, each with the clients it may be
// linked to, read once for the call. Its commissions read through core's
// `circle.linked`, each of a project its reader reads, so a contact they
// cannot read is Restricted: linked, its id and name null.
export async function commissioner(db: Db, projects: readonly string[]): Promise<For[]> {
  const linked = await db.query<{ project: string; id: string | null; name: string | null }>(
    `SELECT m.project, c.id, c.name FROM circle.linked(NULL::contact_project.commission) m
     JOIN project.portfolio p ON p.id = m.project LEFT JOIN contact.named c ON c.id = m.contact
     WHERE m.project = ANY($1::text[])`,
    [projects],
  )
  const all = await db.query<{ id: string; name: string }>(`SELECT id, name FROM contact.named WHERE client IS NOT NULL AND NOT archived ORDER BY name`)
  const by = new Map(linked.rows.map(({ project, ...c }) => [project, c]))
  return projects.map((p) => ({ contact: by.get(p) ?? null, contacts: all.rows }))
}

// The projects each contact of the ids it reads commissioned, in their
// order, the latest started first. Its commissions read through core's
// `circle.linked`, each of a contact its reader reads, so a project they
// cannot read is a Restricted row after those they read, every field
// null.
export async function commissioned(db: Db, contacts: readonly string[]): Promise<Commissioned[][]> {
  const { rows } = await db.query<Omit<Commissioned, 'budget'> & { budget: string | null; contact: string }>(
    `SELECT m.contact, p.id, p.title, to_char(p.started, 'YYYY-MM-DD') AS started, to_char(p.due, 'YYYY-MM-DD') AS due,
            cella.minor(p.budget) AS budget
     FROM circle.linked(NULL::contact_project.commission) m JOIN contact.named c ON c.id = m.contact
     LEFT JOIN project.portfolio p ON p.id = m.project
     WHERE m.contact = ANY($1::text[]) ORDER BY p.id IS NULL, p.started DESC, p.id`,
    [contacts],
  )
  return contacts.map((c) => rows.filter((r) => r.contact === c).map(({ contact: _, ...r }) => ({ ...r, budget: whole(r.budget, true) })))
}
