import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Detail } from './project.ts'
import { base, places } from '@cella/org-ui/models'

// A project's state evolved from its domain events (architecture.md,
// "Domain events over time"): a project started under the id its entry
// names, its milestones added under their numbers, each completion,
// budget, icon and archive set as its folds set them. A project has no
// lifecycle of its own, so no step moves it; evolve refuses what the
// folds and the feat's triggers refuse, an archived project frozen, and
// an event on a project or a milestone not there, which the folds would
// pass over. Its
// body, which a body's save folds apart, and its comments, mentions and
// reactions, rows of their own, its evolve leaves out. The folds stay
// the authority: its test holds a log folded by them and replayed by
// this evolve equal, project by project, as every e2e scenario folded
// holds its log (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it: `v` the version of each
// domain event its op makes, as the notary stamped it when it was
// appended (`$v`).
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
  v: Readonly<Record<string, number>>
}

// A milestone as `project.milestone` holds it, in its project's circle.
export interface EvolvedMilestone {
  circle: string
  project: string
  n: number
  title: string
  due: string | null
  completed: string | null
}

// A project as evolve makes it from the log: as `project.project` holds
// it, but its body, its budget in its currency's minor units; and its
// milestones, by number.
export interface Evolved {
  id: string
  title: string
  circle: string
  summary: string
  started: string
  due: string | null
  currency: string
  budget: number | null
  archived: string | null
  icon: string | null
  milestones: EvolvedMilestone[]
}

// Project's domain events, each an entry of one of its commands read as
// its folds read it: each day is the one its entry names.
export type Event =
  | { type: 'created'; n: number; project: string; title: string; circle: string; summary: string; started: string; due: string | null }
  | { type: 'added'; n: number; project: string; milestone: number; title: string; due: string | null }
  | { type: 'completed'; n: number; project: string; milestone: number; day: string }
  | { type: 'budgeted'; n: number; project: string; amount: number; currency: string }
  | { type: 'iconed'; n: number; project: string; icon: string | null }
  | { type: 'archived'; n: number; project: string; day: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { created: 1, added: 1, completed: 1, budgeted: 1, iconed: 1, archived: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`project: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

const named = (v: unknown, n: number, what: string): string => {
  if (typeof v !== 'string' || v === '') {
    throw new Error(`project: entry ${n} names no ${what}`)
  }
  return v
}

const number = (v: unknown, n: number, what: string): number => {
  const m = Number(v)
  if (v === null || v === undefined || !Number.isSafeInteger(m)) {
    throw new Error(`project: entry ${n} names its ${what} as ${JSON.stringify(v)}, not as a whole number`)
  }
  return m
}

// The domain event an entry of the log is, or null for one that changes
// no project's row: a body's save, a comment's post, resolve or reaction,
// or another feat's. A budget is in the currency its entry names, `base`,
// the coop's, where it names none.
export function event(entry: Entry, base: string): Event | null {
  const p = entry.payload
  const at = { n: entry.n, project: String(p.project) }
  switch (entry.op) {
    case 'project:project:create':
      return {
        type: 'created',
        ...at,
        title: named(p.title, entry.n, 'title'),
        circle: named(p.circle, entry.n, 'circle'),
        summary: typeof p.summary === 'string' ? p.summary : named(p.summary, entry.n, 'summary'),
        started: named(p.started, entry.n, 'start'),
        due: text(p.due),
      }
    case 'project:milestone:add':
      return { type: 'added', ...at, milestone: number(p.n, entry.n, 'milestone'), title: named(p.title, entry.n, 'title'), due: text(p.due) }
    case 'project:milestone:complete':
      return { type: 'completed', ...at, milestone: number(p.n, entry.n, 'milestone'), day: named(p.completed, entry.n, 'completion day') }
    case 'project:project:budget':
      return { type: 'budgeted', ...at, amount: number(p.amount, entry.n, 'amount'), currency: typeof p.currency === 'string' ? p.currency : base }
    case 'project:project:icon':
      return { type: 'iconed', ...at, icon: text(p.icon) }
    case 'project:project:archive':
      return { type: 'archived', ...at, day: named(p.archived, entry.n, 'archive day') }
    default:
      return null
  }
}

// A project its triggers let change: refused once archived, as
// `project.stays_archived` and `project.live` refuse it.
function live(s: Evolved, e: Event): Evolved {
  if (s.archived !== null) {
    throw new Error(`project: entry ${e.n} has ${s.id} ${e.type}, which was archived on ${s.archived}`)
  }
  return s
}

// The milestone of a project an event names, refused where it has none.
function milestone(s: Evolved, n: number, m: number): EvolvedMilestone {
  const found = s.milestones.find((x) => x.n === m)
  if (!found) {
    throw new Error(`project: entry ${n} names milestone ${m} of ${s.id}, which it does not have`)
  }
  return found
}

// The project after an event, from the one before it: a creation from
// none, in the base currency, with no budget, icon or milestone; a
// milestone added under a number not taken, in the project's circle; a
// completion, on its day unless complete already; a budget and its
// currency; an icon, or none; an archive on its day, unless archived
// already. A project archived takes no budget, icon or milestone event.
export function evolve(s: Evolved | null, e: Event, base: string): Evolved {
  if (e.type === 'created') {
    if (s) {
      throw new Error(`project: entry ${e.n} creates ${e.project}, which is already there`)
    }
    return {
      id: e.project,
      title: e.title,
      circle: e.circle,
      summary: e.summary,
      started: e.started,
      due: e.due,
      currency: base,
      budget: null,
      archived: null,
      icon: null,
      milestones: [],
    }
  }
  if (!s) {
    throw new Error(`project: entry ${e.n} has ${e.project} ${e.type}, which no create made`)
  }
  switch (e.type) {
    case 'added': {
      live(s, e)
      if (e.milestone <= 0 || s.milestones.some((m) => m.n === e.milestone)) {
        throw new Error(`project: entry ${e.n} adds milestone ${e.milestone} to ${s.id}, which is taken or no number`)
      }
      const made: EvolvedMilestone = { circle: s.circle, project: s.id, n: e.milestone, title: e.title, due: e.due, completed: null }
      return { ...s, milestones: [...s.milestones, made].sort((a, b) => a.n - b.n) }
    }
    case 'completed': {
      live(s, e)
      const m = milestone(s, e.n, e.milestone)
      return { ...s, milestones: s.milestones.map((x) => (x === m ? { ...x, completed: x.completed ?? e.day } : x)) }
    }
    case 'budgeted':
      return { ...live(s, e), budget: e.amount, currency: e.currency }
    case 'iconed':
      return { ...live(s, e), icon: e.icon }
    case 'archived':
      return s.archived === null ? { ...s, archived: e.day } : s
  }
}

// An amount a founding carries, `cella.amount`'s text, its whole minor
// units, refused past what a number holds exactly or as an earlier shape
// where it is not minor units, as `40.00`: until launch a log is rebuilt,
// never upgraded, as `cella.fold_carried` refuses it.
const carriedMinor = (v: unknown, n: number, id: string): number | null => {
  if (v === null || v === undefined) {
    return null
  }
  const m = /^-?\d+$/.test(String(v)) ? Number(v) : Number.NaN
  if (!Number.isSafeInteger(m)) {
    throw new Error(`project: entry ${n} carries ${id} with a budget of ${JSON.stringify(v)}, not in minor units; until launch a log is rebuilt, never upgraded: rebuild the database with cella db reset`)
  }
  return m
}

// The projects the log's founding, its first entry, carries, as evolve
// holds them, each as `project.project` held it but its body, with the
// milestones `project.milestone` held of it; none for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const milestones = rows('project.milestone').map(
    (r): EvolvedMilestone => ({
      circle: String(r.circle),
      project: String(r.project),
      n: Number(r.n),
      title: String(r.title),
      due: text(r.due),
      completed: text(r.completed),
    }),
  )
  return rows('project.project').map((r) => ({
    id: String(r.id),
    title: String(r.title),
    circle: String(r.circle),
    summary: String(r.summary ?? ''),
    started: String(r.started),
    due: text(r.due),
    currency: String(r.currency),
    budget: carriedMinor(r.budget, entry.n, String(r.id)),
    archived: text(r.archived),
    icon: text(r.icon),
    milestones: milestones.filter((m) => m.project === String(r.id)).sort((a, b) => a.n - b.n),
  }))
}

// The projects a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the project it names. `base`
// is the coop's base currency, `cella.base()`.
export function replay(entries: Iterable<Entry>, base: string): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry, base)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.project, evolve(state.get(e.project) ?? null, e, base))
    }
  }
  return state
}

// An amount as Set budget's command reads it (`budget` in `forms.ts`, by
// `minor` of `@cella/org-db`): typed in the coop's base currency, with a
// point or a comma, its thousands spaced or not, into whole minor units
// of `places` decimals, more than nothing and no more than a number holds
// exactly; null for any amount that command refuses, which no page
// predicts.
function typedMinor(typed: string, places: number): number | null {
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(typed.replace(/[\s  ]/g, ''))
  const frac = m?.[2] ?? ''
  if (!m || frac.length > places) {
    return null
  }
  const whole = BigInt(m[1]) * 10n ** BigInt(places) + BigInt(frac.padEnd(places, '0') || '0')
  return whole > 0n && whole <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(whole) : null
}

// The one text a form gave a field, or null where it gave none or several.
const one = (v: string | string[] | undefined): string | null => (typeof v === 'string' ? v : null)

// The payload each predicted write's command would log, from the project
// shown and its form's fields, by `actor` on `day`; null where its
// command would refuse the fields, or for a write no page predicts.
function payload(action: string, s: Detail, by: { day: string; fields: Record<string, string | string[]> }): Record<string, unknown> | null {
  switch (action) {
    case 'archive':
      return { project: s.id, archived: by.day }
    case 'budget': {
      const typed = one(by.fields.amount)
      const amount = typed === null ? null : typedMinor(typed, places(base))
      return amount === null ? null : { project: s.id, amount, currency: s.currency }
    }
    case 'complete': {
      const n = one(by.fields.n)
      return n === null ? null : { project: s.id, n: Number(n), completed: by.day }
    }
    default:
      return null
  }
}

const ops: Record<string, string> = { archive: 'project:project:archive', budget: 'project:project:budget', complete: 'project:milestone:complete' }

// What a write of a project's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day` from its form's fields, read as
// `event` reads it and applied to the project shown by `evolve`, the same
// evolve replay equality holds equal to the folds. An archive dates it
// archived on the day, keeping the first day of one archived already; a
// budget sets the amount its form names, read as its command reads it,
// in the project's currency, as its command logs it; a completion dates
// the milestone its form names complete on the day, keeping the first
// day of one complete already, and the page's progress, its milestones
// done of all, the next one open and its state, follow from them as
// `project.progress` counts them. An amount its command refuses, a
// milestone the project does not have and a write on a project archived
// already, which evolve refuses, it predicts none of, so their answer
// shows once it settles; as it does an added milestone, numbered by the
// server, a body's save and a comment. The server's guard still decides
// whether the write may be made.
export function intended(action: string, s: Detail, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Detail | null {
  const p = payload(action, s, by)
  if (!p) {
    return null
  }
  const shown: Evolved = {
    id: s.id,
    title: s.title,
    circle: s.circle ?? '',
    summary: s.summary,
    started: s.started,
    due: s.due,
    currency: s.currency,
    budget: s.budget,
    archived: s.archived,
    icon: s.icon,
    milestones: s.milestones.map((m) => ({ circle: s.circle ?? '', project: s.id, n: m.n, title: m.title, due: m.due, completed: m.completed })),
  }
  let next: Evolved
  try {
    const e = event({ n: 0, op: ops[action]!, actor: by.actor, date: by.day, payload: p, v: versions }, s.currency)
    next = evolve(shown, e!, s.currency)
  } catch {
    return null
  }
  const milestones = s.milestones.map((m) => ({ ...m, completed: next.milestones.find((x) => x.n === m.n)?.completed ?? m.completed }))
  const completed = milestones.filter((m) => m.completed !== null).length
  const progress =
    action === 'complete'
      ? {
          milestones,
          completed,
          next: milestones.filter((m) => m.completed === null).sort((a, b) => a.n - b.n)[0]?.title ?? null,
          state: milestones.length > 0 && completed === milestones.length ? ('done' as const) : ('active' as const),
        }
      : {}
  return { ...s, archived: next.archived, budget: next.budget, currency: next.currency, ...progress }
}
