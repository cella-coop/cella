import type { Db, Read } from '@cella/org-db'
import type { Person } from '../../../shared/models/person.ts'

const columns = 'address AS id, address, name, email, phone'

// Everyone the coop knows as the collection lists them, by name.
export const listing: Read = { sql: `SELECT ${columns}, circle FROM person.person`, order: 'name' }

// Everyone the coop knows, by name.
export async function people(db: Db): Promise<Person[]> {
  const { rows } = await db.query<Person>(`SELECT ${columns} FROM person.person ORDER BY name`)
  return rows
}

export async function person(db: Db, address: string): Promise<Person | null> {
  const { rows } = await db.query<Person>(`SELECT ${columns} FROM person.person WHERE address = $1`, [address])
  return rows[0] ?? null
}

// The acting person as their Account settings read them: their name and
// contact details, and whether they opted their own figures into open
// books' disclosure rule.
export async function account(db: Db, address: string): Promise<(Person & { discloses: boolean }) | null> {
  const { rows } = await db.query<Person & { discloses: boolean }>(`SELECT ${columns}, discloses FROM person.person WHERE address = $1`, [address])
  return rows[0] ?? null
}
