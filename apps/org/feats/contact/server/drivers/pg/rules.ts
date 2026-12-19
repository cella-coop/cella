import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Erasing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in contact's guard
// (`server/drivers/pg/003-personal.sql`): the contact as `c`, and the
// payload, the contact it names and its erasures, as `p`; what each
// erased, JSON the guard compares as `jsonb`, its sqlOnly rules read,
// by hand. A contact's kind, never null once it exists, which the first
// rule holds, compares with `=`.
const columns: Columns<Erasing> = {
  named: { sql: 'p.contact' },
  id: { sql: 'c.id' },
  kind: { sql: 'c.kind', notNull: true },
  person: { sql: 'c.person' },
  subject: { sql: 'p.subject' },
  details: { sql: 'p.details' },
}

// Every guard contact registers: its erasure's from rules, and its
// body's three, SQL's alone, as every body's are.
export const guards: Guard<Erasing>[] = [{ fn: 'contact.erases', on: ['contact:contact:erase'], columns }, ...bodyGuards('contact')]
