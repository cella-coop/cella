import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Saving } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `report.saves`
// (`server/drivers/pg/001-report.sql`): the id the payload names as `x`, a
// report the feat draws as `d`, a member's own as `r`, and the notary's
// actor and verdict date. What its
// definition reads from is JSON its sqlOnly rule compares as `jsonb`, by
// hand; where it is null, its type is null too and is no object, and the
// rule before it refuses.
const columns: Columns<Saving> = {
  named: { sql: 'x.id' },
  drawn: { sql: 'd.id' },
  id: { sql: 'r.id' },
  owner: { sql: 'r.owner' },
  saved: { sql: 'r.saved' },
  reads: { sql: 'json_typeof(r.definition -> \'from\')' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard report registers: its save's from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Saving>[] = [{ fn: 'report.saves', on: ['report:report:save'], columns }, ...bodyGuards('report')]
