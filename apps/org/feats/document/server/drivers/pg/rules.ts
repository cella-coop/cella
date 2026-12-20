import type { Columns, Guard } from '@cella/org-db'
import { adopts, generates, handmade, type Adopting, type Generating, type Handmade } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in document's guards
// (`server/drivers/pg/001-document.sql`, `004-generated.sql`): the generated
// document as `g`, the version as `v`, its generation of the motion as
// `r`, a version citing the motion as `cited`, and the day the version
// must read as `d`; in `adopts`, the write's adoption as `a` and the
// version it adopts as `v`; in both, the payload as `p`.

const generated: Columns<Generating> = {
  document: { sql: 'p.document' },
  motion: { sql: 'p.motion' },
  asked: { sql: 'p.version' },
  generated: { sql: 'g.document' },
  cited: { sql: 'cited.version' },
  version: { sql: 'v.id' },
  day: { sql: 'r.day', type: 'date' },
  reads: { sql: 'd.reads', type: 'date' },
}

const made: Columns<Handmade> = {
  generated: { sql: 'g.document' },
}

const adopted: Columns<Adopting> = {
  document: { sql: 'p.document' },
  asked: { sql: 'p.version' },
  receipt: { sql: 'a.receipt' },
  version: { sql: 'v.id' },
}

// Every guard document registers, each from rules: `generates` and
// `adopts` on generate, `handmade` and `adopts` on adopt, so each names
// its own.
export const guards = [
  { fn: 'document.generates', on: ['document:document:generate'], columns: generated, rules: generates } satisfies Guard<Generating>,
  { fn: 'document.handmade', on: ['document:document:edit', 'document:document:version', 'document:document:adopt'], columns: made, rules: handmade } satisfies Guard<Handmade>,
  { fn: 'document.adopts', on: ['document:document:adopt', 'document:document:generate'], columns: adopted, rules: adopts } satisfies Guard<Adopting>,
]
