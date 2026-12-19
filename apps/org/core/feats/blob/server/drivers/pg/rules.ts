import type { Columns, Guard } from '@cella/org-db'
import type { Attaching } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `blob.attaches`
// (`server/drivers/pg/004-attach.sql`): the payload as `x`, the socket the
// record's kind plugs as `s`, and the attachment the write left as `a`.
// What its words name alone, the kind, the blob and what `blob.stored`
// finds, no rule compares.
const attaching: Columns<Attaching> = {
  kind: { sql: 'split_part(x.record, \'/\', 1)' },
  blob: { sql: 'x.blob' },
  flaw: { sql: 'blob.stored(x.blob, s.class, CASE WHEN s.class = \'none\' THEN NULL ELSE x.h ->> \'subject\' END)' },
  socket: { sql: 's.kind' },
  attached: { sql: 'a.id' },
}

// Every guard blob registers: its one, from rules.
export const guards = [{ fn: 'blob.attaches', on: ['blob:attachment:attach'], columns: attaching } satisfies Guard<Attaching>]
