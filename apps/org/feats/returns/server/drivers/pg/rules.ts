import type { Columns, Guard } from '@cella/org-db'
import type { Adopting, Distributing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in returns' guards (`server/drivers/pg/`):
// the distribution as `d` and the payload as `x`, the terms as `t`, and
// the notary's verdict date. Each of a record's is null where the payload
// names none, so each compares with `IS NOT DISTINCT FROM`.

const distributed: Columns<Distributing> = {
  id: { sql: 'd.id' },
  approved: { sql: 'd.approved' },
  distributed: { sql: 'd.distributed' },
  end: { sql: 'make_date(d.year + 1, 1, 1)', type: 'date' },
  surplus: { sql: 'cella.minor(d.surplus)' },
  amount: { sql: 'x.surplus' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const adopted: Columns<Adopting> = {
  id: { sql: 't.id' },
  adopted: { sql: 't.adopted' },
  terms: { sql: 'x.terms' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard returns registers: its five from rules; `divides` and
// `copies`, SQL's alone; and each of its two bodies' three, SQL's alone,
// as every body's are, as core body's `bodyGuards` words them, named
// for the record they keep.
export const guards = [
  { fn: 'returns.drafts', on: ['returns:distribution:draft'], columns: distributed } satisfies Guard<Distributing>,
  { fn: 'returns.splits', on: ['returns:distribution:approve'], columns: distributed } satisfies Guard<Distributing>,
  {
    fn: 'returns.divides',
    sqlOnly: 'several records: the terms governing the year, by returns.terms_for and returns.basis_of, and the parts against each basis\'s portion, by returns.divided',
  },
  { fn: 'returns.distributes', on: ['returns:distribution:distribute'], columns: distributed } satisfies Guard<Distributing>,
  { fn: 'returns.employs', on: ['returns:part:employ'], columns: distributed } satisfies Guard<Distributing>,
  { fn: 'returns.adopts', on: ['returns:terms:adopt'], columns: adopted } satisfies Guard<Adopting>,
  {
    fn: 'returns.copies',
    sqlOnly: 'no SELECT CASE, and several records: the rule the terms copy, in the policy register, against what it marks',
  },
  { fn: 'returns.contributed_terms', sqlOnly: 'authority: each contributor holds discuss in the record\'s circle, as the notary reads it' },
  { fn: 'returns.based_terms', sqlOnly: 'concurrency: the save merged the body the record held, read under its row\'s lock' },
  { fn: 'returns.legible_terms', sqlOnly: 'authority: the saver reads the record, by its row-level policy\'s terms' },
  { fn: 'returns.contributed_distribution', sqlOnly: 'authority: each contributor holds discuss in the record\'s circle, as the notary reads it' },
  { fn: 'returns.based_distribution', sqlOnly: 'concurrency: the save merged the body the record held, read under its row\'s lock' },
  { fn: 'returns.legible_distribution', sqlOnly: 'authority: the saver reads the record, by its row-level policy\'s terms' },
]
