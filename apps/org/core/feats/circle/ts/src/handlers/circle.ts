import { randomBytes } from 'node:crypto'
import type { Outcome } from '@cella/org-actions'
import { write, type Db, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { Amend, Amended, Arrange, Arranged, Create, Created, Enable, Enabled, Hidden, Hide, Icon, Iconed, Install, Installed, Kept, Retire, Retired, Saving, Show, Shown, Terms } from '../models/circle.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// A write named for its verb in -ing, as `amending`, is the write itself,
// which a graft may extend in its transaction, as membership-motion keeps
// what a change its motion carried out replaced; the verb writes it.

// Creates a circle, citing the motion that creates it: beside every other
// and inside none, deciding by consent until a motion changes it. It
// issues the circle its own copy of the default bundle in force on the
// verdict date (`circle.furnish`), which its members and its roles hold
// there from that day with no further motion, and its entry names the
// bundle and carries each copy with the template it was copied from.
export async function create(input: Create, deps: Deps): Out<'circle:circle:create', Created> {
  return write(deps, {
    op: 'circle:circle:create' satisfies Action,
    request: input,
    state: async (tx) => {
      await tx.query(`INSERT INTO circle.circle (id, name, purpose) VALUES ($1, $2, $3)`, [input.id, input.name, input.purpose])
      const { rows } = await tx.query<{ bundle: string[]; copies: { mandate: number; template: number }[] }>(
        `SELECT circle.bundle(cella.verdict_date()) AS bundle, circle.furnish($1, cella.verdict_date()) AS copies`,
        [input.id],
      )
      return { circle: input.id, bundle: rows[0].bundle.map(Number), copies: rows[0].copies }
    },
    payload: (v) => ({ circle: v.circle, name: input.name, purpose: input.purpose, bundle: v.bundle, copies: v.copies, motion: input.motion }),
  })
}

const terms = ['name', 'purpose', 'procedure'] as const

// Amends a circle, citing the motion that changes it: its name, its
// purpose or its procedure from the verdict date, its id never. Its
// entry carries each term it changed and what it was.
export function amending(input: Amend): Write<Amended> {
  const given: Terms = Object.fromEntries(terms.filter((t) => input[t] !== undefined && input[t] !== null).map((t) => [t, input[t]]))
  return {
    op: 'circle:circle:amend' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<Required<Terms>>(
        `SELECT name, purpose, procedure FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`,
        [input.circle],
      )
      const was: Terms = Object.fromEntries(Object.keys(given).map((t) => [t, rows[0]?.[t as keyof Terms] ?? null]))
      await tx.query(
        `UPDATE circle.circle SET name = coalesce($2, name), purpose = coalesce($3, purpose), procedure = coalesce($4, procedure) WHERE id = $1`,
        [input.circle, given.name ?? null, given.purpose ?? null, given.procedure ?? null],
      )
      return { circle: input.circle, was }
    },
    payload: (v) => ({ circle: v.circle, ...given, was: v.was, motion: input.motion }),
  }
}

export async function amend(input: Amend, deps: Deps): Out<'circle:circle:amend', Amended> {
  return write(deps, amending(input))
}

// Arranges the coop's layout of features at its root, replaced by the
// listing given: citing the motion that arranges it,
// `circle:circle:arrange`, or, citing none, at once by the actor's own
// power over the root, `circle:feature:arrange`. It takes the root's lock
// first, in a statement of its own, so the layout it reads after is the
// newest, which a concurrent arrangement may have changed while it
// waited. A listing `circle.listing_flaw` refuses lays nothing, for the
// guard to refuse it in its words. Each group keeps its id where the
// listing keeps or renames it (`circle.grouped`). Its entry carries the
// listing, the ids of its groups in order, the layout it replaced, as
// `circle.layout` spells it, and the features installed as it is
// arranged, which the layout then knows, so none waits in the default
// group, and those that waited there before it; so a motion's and a
// holder's fold alike.
export function arranging(input: Arrange): Write<Arranged> {
  return {
    op: (input.motion ? 'circle:circle:arrange' : 'circle:feature:arrange') satisfies Action,
    request: input,
    state: async (tx) => {
      const locked = await tx.query(`SELECT id FROM circle.circle WHERE id = $1 AND assembly FOR NO KEY UPDATE`, [input.circle])
      if (!locked.rowCount) {
        return { circle: input.circle, groups: [], was: '', installed: [], waiting: [] }
      }
      const { rows } = await tx.query<{ was: string; flaw: string | null; installed: string[]; waiting: string[] }>(
        `SELECT w.was, circle.listing_flaw($1, $2, w.was, w.waiting) AS flaw, ARRAY(SELECT circle.installed()) AS installed, w.waiting
         FROM (SELECT circle.layout() AS was, ARRAY(SELECT circle.waiting()) AS waiting) w`,
        [input.circle, input.features],
      )
      const was = rows[0]?.was ?? ''
      const installed = rows[0]?.installed ?? []
      const waiting = rows[0]?.waiting ?? []
      if (rows[0]?.flaw) {
        return { circle: input.circle, groups: [], was, installed, waiting }
      }
      const grouped = await tx.query<{ groups: string[] }>(`SELECT circle.grouped($1) AS groups`, [input.features])
      const groups = grouped.rows[0]?.groups ?? []
      await tx.query(`SELECT circle.lay($1, $2, $3)`, [input.features, groups, installed])
      return { circle: input.circle, groups, was, installed, waiting }
    },
    payload: (v) => ({ circle: v.circle, features: input.features, groups: v.groups, was: v.was, installed: v.installed, waiting: v.waiting, ...(input.motion ? { motion: input.motion } : {}) }),
  }
}

export async function arrange(input: Arrange, deps: Deps): Out<'circle:circle:arrange' | 'circle:feature:arrange', Arranged> {
  return write(deps, arranging(input))
}

// Shows a group of the layout in a circle, or stops: citing the motion
// that does, `circle:circle:show`, or, citing none, at once by the
// actor's own power over the circle, `circle:group:show`. One row: it
// takes the circle's lock, before its submit takes the log's head as every
// write does (`hold`), reads whether the circle showed the group,
// `was`, and sets it, so its entry carries the row and what it was, and
// two writes of one row are ordered.
export function showing(input: Show): Write<Shown> {
  return {
    op: (input.motion ? 'circle:circle:show' : 'circle:group:show') satisfies Action,
    request: input,
    state: async (tx) => {
      await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [input.circle])
      const { rows } = await tx.query<{ was: boolean }>(
        `SELECT EXISTS (SELECT FROM circle.shown s WHERE s.circle = $1 AND s."group" = $2) AS was`,
        [input.circle, input.group],
      )
      await tx.query(`SELECT circle.show($1, $2, $3)`, [input.circle, input.group, input.shown])
      return { ...input, was: rows[0]?.was ?? false }
    },
    payload: (v) => ({ circle: v.circle, group: v.group, shown: v.shown, was: v.was, ...(v.motion ? { motion: v.motion } : {}) }),
  }
}

export async function show(input: Show, deps: Deps): Out<'circle:circle:show' | 'circle:group:show', Shown> {
  return write(deps, showing(input))
}

// Hides a menu item of the layout in a circle, or stops, display alone:
// citing the motion that does, `circle:circle:hide-item`, or, citing
// none, at once, `circle:item:hide`, its row and what it was ordered as
// a group's is.
export function hiding(input: Hide): Write<Hidden> {
  return {
    op: (input.motion ? 'circle:circle:hide-item' : 'circle:item:hide') satisfies Action,
    request: input,
    state: async (tx) => {
      await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [input.circle])
      const { rows } = await tx.query<{ was: boolean }>(
        `SELECT EXISTS (SELECT FROM circle.hidden h WHERE h.circle = $1 AND h.feat = $2) AS was`,
        [input.circle, input.item],
      )
      await tx.query(`SELECT circle.hide($1, $2, $3)`, [input.circle, input.item, input.hidden])
      return { ...input, was: rows[0]?.was ?? false }
    },
    payload: (v) => ({ circle: v.circle, item: v.item, hidden: v.hidden, was: v.was, ...(v.motion ? { motion: v.motion } : {}) }),
  }
}

export async function hide(input: Hide, deps: Deps): Out<'circle:circle:hide-item' | 'circle:item:hide', Hidden> {
  return write(deps, hiding(input))
}

// Enables a feature in a circle, or stops: its own setting, apart from
// what it shows, which the guard of enabling reads; citing the motion
// that does, `circle:circle:enable`, or, citing none, at once,
// `circle:feature:enable`, its row and what it was ordered as a group's
// is.
export function enabling(input: Enable): Write<Enabled> {
  return {
    op: (input.motion ? 'circle:circle:enable' : 'circle:feature:enable') satisfies Action,
    request: input,
    state: async (tx) => {
      await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [input.circle])
      const { rows } = await tx.query<{ was: boolean }>(`SELECT circle.enabled($1, $2) AS was`, [input.circle, input.feature])
      await tx.query(`SELECT circle.enable($1, $2, $3)`, [input.circle, input.feature, input.enabled])
      return { ...input, was: rows[0]?.was ?? false }
    },
    payload: (v) => ({ circle: v.circle, feature: v.feature, enabled: v.enabled, was: v.was, ...(v.motion ? { motion: v.motion } : {}) }),
  }
}

export async function enable(input: Enable, deps: Deps): Out<'circle:circle:enable' | 'circle:feature:enable', Enabled> {
  return write(deps, enabling(input))
}

// Installs feats, or whole categories, in the coop, by the motion it
// cites: those the names name not installed yet, read with those
// installed before it in the write's transaction, which its entry
// carries; ordered, as an install changes what every later write of the
// layout judges installed. Its guards judge the names
// (`circle.installs`) and that the motion carries them.
export async function install(input: Install, deps: Deps): Out<'circle:circle:install', Installed> {
  return write(deps, {
    op: 'circle:circle:install' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ was: string[]; feats: string[] }>(
        `SELECT ARRAY(SELECT circle.live()) AS was,
                ARRAY(SELECT f FROM circle.named($1) f WHERE f NOT IN (SELECT circle.live()) ORDER BY f) AS feats`,
        [input.names],
      )
      const { was, feats } = rows[0]
      await tx.query(`SELECT circle.install($1)`, [feats])
      return { ...input, feats, was }
    },
    payload: (v) => ({ names: v.names, feats: v.feats, was: v.was, motion: v.motion }),
  })
}

// Retires feats, or whole categories, in the coop, by the motion it
// cites: those the names name installed and not retired, read with those
// installed before it and the grafts joining them in the write's
// transaction, which its entry carries, each kept with the write's day;
// ordered, as an install is. Its guards judge the names
// (`circle.retires`) and that the motion carries them.
export async function retire(input: Retire, deps: Deps): Out<'circle:circle:retire', Retired> {
  return write(deps, {
    op: 'circle:circle:retire' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ was: string[]; feats: string[]; grafts: string[] }>(
        `SELECT w.was, w.feats, ARRAY(SELECT circle.joints(w.feats)) AS grafts
         FROM (SELECT ARRAY(SELECT circle.live()) AS was,
                      ARRAY(SELECT f FROM circle.named($1) f WHERE f IN (SELECT circle.live()) ORDER BY f) AS feats) w`,
        [input.names],
      )
      const { was, feats, grafts } = rows[0]
      await tx.query(`SELECT circle.retire($1, cella.verdict_date())`, [feats])
      return { ...input, feats, grafts, was }
    },
    payload: (v) => ({ names: v.names, feats: v.feats, grafts: v.grafts, was: v.was, motion: v.motion }),
  })
}

// Sets or clears a circle's own icon, a cosmetic setting apart from its
// name, purpose, procedure and features, at once by a holder of
// `arrange-features` over it: the last write wins.
export async function icon(input: Icon, deps: Deps): Out<'circle:circle:icon', Iconed> {
  return write(deps, {
    op: 'circle:circle:icon' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rowCount } = await tx.query('UPDATE circle.circle SET icon = $2 WHERE id = $1', [input.circle, input.icon])
      if (!rowCount) {
        throw new Error(`no circle ${input.circle}`)
      }
      return { circle: input.circle, icon: input.icon }
    },
    payload: (v) => ({ ...v }),
  })
}

// Holds the circles named, in their ids' order, as a write about to touch
// them takes them: before its submit takes the log's head, so every write
// takes the circles first and the head after. A close calls it for the
// circles its motion's actions name, since its effects write them after
// its own submit (`show`, `hide`, `enable`, `arrange` take one circle the same way).
// No key lock: a row referring to a circle is still written meanwhile.
export async function hold(db: Db, circles: string[]): Promise<void> {
  await db.query(`SELECT id FROM circle.circle WHERE id = ANY ($1) ORDER BY id FOR NO KEY UPDATE`, [circles])
}

// Saves a view of a collection to a circle, at once by a holder of
// `arrange-features` over it, published to the coop or not: a new view
// of its own id each time, never another changed. A spec that is no
// object is saved as no row, since the table holds only objects, and its
// entry carries it as given, for `circle.viewed` to refuse in words
// rather than the table's check in its own.
export async function view(input: Saving, deps: Deps): Out<'circle:view:save', Kept> {
  return write(deps, {
    op: 'circle:view:save' satisfies Action,
    request: input,
    state: async (tx) => {
      const id = randomBytes(8).toString('hex')
      await tx.query(
        `INSERT INTO circle.view (id, circle, collection, name, spec, published)
         SELECT $1::text, $2::text, $3::text, $4::text, $5::jsonb, $6::boolean WHERE jsonb_typeof($5::jsonb) = 'object'`,
        [id, input.circle, input.collection, input.name, input.spec, input.published],
      )
      return { view: id, ...input } as Kept
    },
    payload: (v) => ({ ...v }),
  })
}
