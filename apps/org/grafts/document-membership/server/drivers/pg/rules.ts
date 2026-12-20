import type { Columns, Guard } from '@cella/org-db'
import type { Reading } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in document-membership's guard
// (`server/drivers/pg/001-document-membership.sql`): the payload as `p`, the version
// as `v`, the member's reading of it as `r`, and the notary's actor and
// verdict date.
const columns: Columns<Reading> = {
  member: { sql: 'p.member' },
  named: { sql: 'p.version' },
  version: { sql: 'v.id' },
  read: { sql: 'r.read' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard document-membership registers: its one, from rules.
export const guards: Guard<Reading>[] = [{ fn: 'document_membership.reads', on: ['document-membership:version:read'], columns }]
