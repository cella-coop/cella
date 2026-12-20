import type { Columns, Guard } from '@cella/org-db'
import type { Posting } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `returns_transaction.posted`
// (`server/drivers/pg/001-returns-transaction.sql`): the payload as `x`,
// the distribution as `d`, its posting as `p` and the entry it names as
// `e`. Each is null where there is none, so each compares with `IS NOT
// DISTINCT FROM`.
const columns: Columns<Posting> = {
  named: { sql: 'x.distribution' },
  entry: { sql: 'p.entry' },
  dated: { sql: 'e.date' },
  distributed: { sql: 'd.distributed' },
}

// Every guard returns-transaction registers: `posted` from rules, and
// two SQL's alone.
export const guards = [
  { fn: 'returns_transaction.posted', on: ['returns:distribution:distribute'], columns } satisfies Guard<Posting>,
  {
    fn: 'returns_transaction.reserves',
    sqlOnly: 'several records: the legal share, by returns.share_of, the legal reserve read from the journal and the highest capital, by returns_transaction.highest',
  },
  { fn: 'returns_transaction.interest', sqlOnly: 'no SELECT CASE: it refuses nothing, kept registered since a graft deletes no guard it registered' },
]
