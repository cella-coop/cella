import type { Detail } from './project.ts'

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

// An entry of the log, as evolve reads it.
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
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
// founding carried, each event evolved on the project it names. `base`
// is the coop's base currency, `cella.base()`.
export function replay(entries: Iterable<Entry>, base: string): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const e = event(entry, base)
    if (e) {
      state.set(e.project, evolve(state.get(e.project) ?? null, e, base))
    }
  }
  return state
}

// What a write of a project's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the project shown by `evolve`, the same evolve replay
// equality holds equal to the folds: an archive dates it archived on the
// day, keeping the first day of one archived already. Its progress, its
// milestones as the page lists them and its body and threads stay the
// page's, which an archive leaves as they are. The page offers one such
// write whose result evolve decides from the record alone, Archive; a
// budget's amount and the milestone a completion names are its form's
// fields, which a page's prediction is not handed, so a budget and a
// completion show their result once they settle, as an added milestone,
// numbered by the server, and a body's save and a comment, are predicted
// by none. The server's guard still decides whether the write may be
// made.
const predicted = new Set(['archive'])

export function intended(action: string, s: Detail, by: { actor: string; day: string }): Detail | null {
  const e = predicted.has(action) ? event({ n: 0, op: `project:project:${action}`, actor: by.actor, date: by.day, payload: { project: s.id, archived: by.day } }, s.currency) : null
  if (!e) {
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
  const { archived } = evolve(shown, e, s.currency)
  return { ...s, archived }
}
