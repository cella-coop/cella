import type { Columns, Guard } from '@cella/org-db'
import type { Minuting } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in document-meeting's guard
// (`server/drivers/pg/001-document-meeting.sql`): the payload as `w`, the meeting's
// minutes as `n`.
const columns: Columns<Minuting> = {
  meeting: { sql: 'w.meeting' },
  named: { sql: 'w.document' },
  minutes: { sql: 'n.document' },
}

// Every guard document-meeting registers: its one, from rules.
export const guards: Guard<Minuting>[] = [{ fn: 'document_meeting.keeps', on: ['meeting:meeting:minute'], columns }]
