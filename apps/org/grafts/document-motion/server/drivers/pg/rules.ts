import type { Columns, Guard } from '@cella/org-db'
import type { Judged } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in document-motion's guards
// (`server/drivers/pg/`): the cited motion as `d`, its action asking to adopt the
// document as `a`, the version the payload names as `v`, and the payload as `p`. Both hashes,
// never null once the rules before hold the action and the version
// there, compare with `=`.
const columns: Columns<Judged> = {
  cited: { sql: 'p.motion' },
  document: { sql: 'p.document' },
  named: { sql: 'p.version' },
  id: { sql: 'd.id' },
  asking: { sql: 'a.motion' },
  version: { sql: 'v.id' },
  asked: { sql: 'a.hash', notNull: true },
  hash: { sql: 'v.hash', notNull: true },
}

// Every guard document-motion registers: its one from rules, and those on
// a proposal and a post, SQL's alone.
export const guards = [
  { fn: 'document_motion.adopts', on: ['document:document:adopt'], columns } satisfies Guard<Judged>,
  { fn: 'document_motion.asks', sqlOnly: 'several records: each action of the motion to adopt, its version, and the others naming versions of one document' },
  { fn: 'document_motion.links', sqlOnly: 'several records: each link the message gives, against the documents and their versions, by document_motion.linked' },
  { fn: 'document_motion.options', sqlOnly: 'several records: each option of the motion linking a document, against the document\'s versions and their hashes' },
]
