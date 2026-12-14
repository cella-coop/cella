import type { Columns, Guard } from '@cella/org-db'
import type { Attaching } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `blob.attaches`
// (`server/drivers/pg/004-attach.sql`): the socket the record's kind plugs as `s`, and
// the attachment the write left as `a`.
const attaching: Columns<Attaching> = {
  socket: { sql: 's.kind' },
  attached: { sql: 'a.id' },
}

// Every guard blob registers: its one, from rules.
export const guards = [{ fn: 'blob.attaches', on: ['blob:attachment:attach'], columns: attaching } satisfies Guard<Attaching>]
