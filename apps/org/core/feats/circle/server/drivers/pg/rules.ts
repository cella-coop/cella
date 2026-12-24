import type { Columns, Guard } from '@cella/org-db'
import type { Enabling, Hiding, Installing, Retiring, Showing, Viewing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in circle's guards (`server/drivers/pg/`): the
// payload, read as each guard reads it, and the circle as `c`. A value
// the payload says, past the rule before that holds its JSON type a
// boolean, is never null, and whether a circle holds a row is never
// null: each compares with `=`. What a guard's words name alone, a name
// the payload carries or what a flaw function finds, no rule compares.

const showed: Columns<Showing> = {
  circle: { sql: 'payload ->> \'circle\'' },
  group: { sql: 'payload ->> \'group\'' },
  flaw: { sql: 'circle.row_flaw(payload ->> \'circle\', payload ->> \'group\')' },
  shownType: { sql: 'jsonb_typeof(payload -> \'shown\')' },
  wasType: { sql: 'jsonb_typeof(payload -> \'was\')' },
  shown: { sql: '(payload ->> \'shown\')::boolean', notNull: true },
  was: { sql: '(payload ->> \'was\')::boolean', notNull: true },
  held: { sql: 'EXISTS (SELECT FROM circle.shown s WHERE s.circle = payload ->> \'circle\' AND s."group" = payload ->> \'group\')', notNull: true },
}

const hid: Columns<Hiding> = {
  circle: { sql: 'payload ->> \'circle\'' },
  item: { sql: 'payload ->> \'item\'' },
  flaw: { sql: 'circle.item_flaw(payload ->> \'circle\', coalesce(payload ->> \'item\', \'\'))' },
  hiddenType: { sql: 'jsonb_typeof(payload -> \'hidden\')' },
  wasType: { sql: 'jsonb_typeof(payload -> \'was\')' },
  hidden: { sql: '(payload ->> \'hidden\')::boolean', notNull: true },
  was: { sql: '(payload ->> \'was\')::boolean', notNull: true },
  held: { sql: 'EXISTS (SELECT FROM circle.hidden h WHERE h.circle = payload ->> \'circle\' AND h.feat = payload ->> \'item\')', notNull: true },
}

const enabled: Columns<Enabling> = {
  circle: { sql: 'payload ->> \'circle\'' },
  feature: { sql: 'payload ->> \'feature\'' },
  flaw: { sql: 'circle.enable_flaw(payload ->> \'circle\', payload ->> \'feature\')' },
  enabledType: { sql: 'jsonb_typeof(payload -> \'enabled\')' },
  wasType: { sql: 'jsonb_typeof(payload -> \'was\')' },
  enabled: { sql: '(payload ->> \'enabled\')::boolean', notNull: true },
  was: { sql: '(payload ->> \'was\')::boolean', notNull: true },
  held: { sql: 'circle.enabled(payload ->> \'circle\', payload ->> \'feature\')', notNull: true },
}

const viewed: Columns<Viewing> = {
  circle: { sql: 'c.id' },
  named: { sql: 'p.circle' },
  specType: { sql: 'jsonb_typeof(payload -> \'spec\')' },
  publishedType: { sql: 'jsonb_typeof(payload -> \'published\')' },
}

const installed: Columns<Installing> = {
  names: { sql: 'payload ->> \'names\'' },
  flaw: { sql: 'circle.install_flaw(payload ->> \'names\', ARRAY(SELECT jsonb_array_elements_text(payload -> \'was\')))' },
  featsType: { sql: 'jsonb_typeof(payload -> \'feats\')' },
  wasType: { sql: 'jsonb_typeof(payload -> \'was\')' },
}

const retired: Columns<Retiring> = {
  names: { sql: 'payload ->> \'names\'' },
  flaw: { sql: 'circle.retire_flaw(payload ->> \'names\', ARRAY(SELECT jsonb_array_elements_text(payload -> \'was\')))' },
  featsType: { sql: 'jsonb_typeof(payload -> \'feats\')' },
  graftsType: { sql: 'jsonb_typeof(payload -> \'grafts\')' },
  wasType: { sql: 'jsonb_typeof(payload -> \'was\')' },
}

// Every guard circle registers: its six from rules, and three SQL's
// alone.
export const guards = [
  {
    fn: 'circle.arranged',
    sqlOnly: 'several records: the layout\'s listing, by circle.listing_flaw, which a motion\'s proposal judges too, and the coop\'s features, groups and installs against what its entry says; no SELECT CASE',
  } satisfies Guard,
  { fn: 'circle.showed', on: ['circle:group:show', 'circle:circle:show'], columns: showed } satisfies Guard<Showing>,
  { fn: 'circle.hid', on: ['circle:item:hide', 'circle:circle:hide-item'], columns: hid } satisfies Guard<Hiding>,
  {
    fn: 'circle.enabling',
    sqlOnly: 'several records: a circle the payload names, unless the op is registered the root\'s by design (circle.rootward), and each feature the op concerns, by the owner of its power, enabled in it; on every op of a feat or a graft with a power, as each is registered; no SELECT CASE',
  } satisfies Guard,
  { fn: 'circle.enabled_as', on: ['circle:feature:enable', 'circle:circle:enable'], columns: enabled } satisfies Guard<Enabling>,
  { fn: 'circle.viewed', on: ['circle:view:save'], columns: viewed } satisfies Guard<Viewing>,
  { fn: 'circle.installs', on: ['circle:circle:install'], columns: installed } satisfies Guard<Installing>,
  { fn: 'circle.retires', on: ['circle:circle:retire'], columns: retired } satisfies Guard<Retiring>,
  {
    fn: 'circle.roots',
    sqlOnly: 'no term at all: circle\'s part of a founding is never a write of its own, so it is refused settled alone, whatever it carries',
  } satisfies Guard,
]
