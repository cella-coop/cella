import type { Columns, Guard } from '@cella/org-db'
import { owns, rules, type Adopting, type Freezing, type Owning, type Perioded } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in account's guards (`server/drivers/pg/`):
// the payload as `x`, or `p` in a freeze's and an own write's, the period
// as `p`, the books' span of periods as `s`, the terms as `t`, and the
// notary's actor and verdict date. A column never null once its record is
// there, which a rule before it holds, compares with `=`.

const perioded: Columns<Perioded> = {
  named: { sql: 'x.month' },
  month: { sql: 'p.month' },
  closed: { sql: 'p.closed', type: 'date' },
  end: { sql: 'account.period_end(p.month)', notNull: true, type: 'date' },
  earlier: { sql: '(SELECT count(*) FROM account.period q WHERE q.month < p.month AND q.closed IS NULL)', notNull: true, type: 'number' },
  held: { sql: 's.held', notNull: true, type: 'number' },
  spanned: { sql: 's.spanned', notNull: true, type: 'number' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const freezing: Columns<Freezing> = {
  holder: { sql: 'p.holder' },
  unfrozen: { sql: '(SELECT count(*) FROM account.account a WHERE a.holder = p.holder AND NOT a.frozen)', notNull: true, type: 'number' },
  circles: { sql: "(SELECT string_agg(DISTINCT a.circle, ', ' ORDER BY a.circle) FROM account.account a WHERE a.holder = p.holder)" },
  circle: { sql: "payload ->> 'circle'" },
}

const owning: Columns<Owning> = {
  whose: { sql: 'p.whose' },
  actor: { sql: 'cella.actor()' },
}

const adopting: Columns<Adopting> = {
  policy: { sql: 'x.policy' },
  id: { sql: 't.id' },
  terms: { sql: 'x.terms' },
  adopted: { sql: 't.adopted' },
  span: { sql: 't.delay + 12 * (t.repayments - 1)', type: 'number' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard account registers: its five from rules, and its three
// bodies' three each, SQL's alone, as every body's are. Two judge the
// member's own freeze, so each names its own rules: `account.owns` that
// the capital is the actor's, `owns`, and `account.freezes` every other.
export const guards = [
  { fn: 'account.closes', on: ['account:period:close'], columns: perioded } satisfies Guard<Perioded>,
  { fn: 'account.opens', on: ['account:period:open'], columns: perioded } satisfies Guard<Perioded>,
  {
    fn: 'account.freezes',
    on: ['account:account:freeze', 'account:own:freeze'],
    columns: freezing,
    rules: rules.filter((r) => !owns.includes(r)),
  } satisfies Guard<Freezing>,
  { fn: 'account.owns', on: ['account:own:freeze', 'account:own:withdraw'], columns: owning, rules: owns } satisfies Guard<Owning>,
  { fn: 'account.adopts', on: ['account:terms:adopt'], columns: adopting } satisfies Guard<Adopting>,
  { fn: 'account.contributed_account', sqlOnly: 'authority: each contributor holds discuss in the account\'s circle, as the notary reads it' },
  { fn: 'account.based_account', sqlOnly: 'concurrency: the save merged the body the account held, read under its row\'s lock' },
  { fn: 'account.legible_account', sqlOnly: 'authority: the saver reads the account, by its row-level policy\'s terms' },
  { fn: 'account.contributed_period', sqlOnly: 'authority: each contributor holds discuss in the period\'s circle, as the notary reads it' },
  { fn: 'account.based_period', sqlOnly: 'concurrency: the save merged the body the period held, read under its row\'s lock' },
  { fn: 'account.legible_period', sqlOnly: 'authority: the saver reads the period, by its row-level policy\'s terms' },
  { fn: 'account.contributed_terms', sqlOnly: 'authority: each contributor holds discuss in the terms\' circle, as the notary reads it' },
  { fn: 'account.based_terms', sqlOnly: 'concurrency: the save merged the body the terms held, read under its row\'s lock' },
  { fn: 'account.legible_terms', sqlOnly: 'authority: the saver reads the terms, by their row-level policy\'s terms' },
]
