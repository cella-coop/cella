import type { Columns, Guard } from '@cella/org-db'
import type { Generating, Handmade } from '../models/rules.ts'

// Where each field a rule reads sits in document's guards
// (`core/sql/004-generated.sql`): the generated document as `g`, the
// version as `v`, its generation of the motion as `r`, a version citing
// the motion as `cited`, and the day the version must read as `d`.

const generated: Columns<Generating> = {
  generated: { sql: 'g.document' },
  cited: { sql: 'cited.version' },
  version: { sql: 'v.id' },
  day: { sql: 'r.day', type: 'date' },
  reads: { sql: 'd.reads', type: 'date' },
}

const handmade: Columns<Handmade> = {
  generated: { sql: 'g.document' },
}

// Every guard document registers: its generation's and a generated
// document's from rules, and its adoption's, SQL's alone.
export const guards = [
  { fn: 'document.generates', on: ['document:document:generate'], columns: generated } satisfies Guard<Generating>,
  { fn: 'document.handmade', on: ['document:document:edit', 'document:document:version', 'document:document:adopt'], columns: handmade } satisfies Guard<Handmade>,
  {
    fn: 'document.adopts',
    sqlOnly: 'it judges adopt and generate beside handmade and generates, whose rules judge those commands, and a command\'s rules are one guard\'s WHENs; its base is the latest adoption\'s version, concurrency',
  } satisfies Guard,
]
