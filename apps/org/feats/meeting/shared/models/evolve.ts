import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Detail, Status } from './meeting.ts'
import { status } from './status.ts'

// A meeting's state evolved from its domain events (architecture/getting-there.md,
// "Replay equality"): a meeting scheduled, then held or cancelled on a
// day, its minutes begun on another, and its agenda, each item added at
// a position, moved and removed while the meeting is scheduled, as its
// folds write them. Evolve refuses what the feat's triggers refuse as
// the folds run, and an event on a meeting or an item not there, which
// the fold would pass over. Its body, which a body's save folds apart,
// and how its circle meets, `meeting.setting`, which no command writes,
// its evolve leaves out. The folds stay the authority: its test holds a
// log folded by them and replayed by this evolve equal, meeting by
// meeting and item by item, as every e2e scenario folded holds its log
// (`_e2e/fold.ts`).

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

// A personal value as the log keeps it: its commitment, in hex.
export interface Commitment {
  $commit: string
}

// A personal value as the log committed to it, by the entry that did;
// its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// An item of the agenda as evolve makes it: as `meeting.item` holds it,
// its presenter as its commitment, in its meeting's circle.
export interface Agendum {
  id: number
  circle: string
  pos: number
  title: string
  presenter: Committed
  minutes: number | null
}

// A meeting as evolve makes it from the log: as `meeting.meeting` holds
// it but its body, `at` the scope's wall-clock time, `YYYY-MM-DDTHH:MM`,
// its agenda, in the order of its positions, and the items removed from
// it, `struck`, each with its presenter's commitment, which the log
// keeps once the row is gone and an erasure still takes.
export interface Evolved {
  id: string
  circle: string
  title: string
  at: string
  place: string
  link: string | null
  scheduled: string | null
  status: Status
  settled: string | null
  minuted: string | null
  agenda: Agendum[]
  struck: { id: number; presenter: Committed }[]
}

// Meeting's domain events, each an entry of one of its commands read as
// its folds read it: the day is the entry's date, an item's position
// the number its entry gives as its text, and its title the one its
// member signed. An erasure of
// an item's profile data takes its presenter's commitment, as its fold
// takes it (`cella.fold_erasures`).
export type Event =
  | { type: 'scheduled'; n: number; meeting: string; circle: string; title: string; at: string; place: string; link: string | null; day: string }
  | { type: 'added'; n: number; meeting: string; item: number; pos: number; title: string; presenter: Commitment; minutes: number | null }
  | { type: 'moved'; n: number; meeting: string; item: number; pos: number }
  | { type: 'removed'; n: number; meeting: string; item: number }
  | { type: 'held'; n: number; meeting: string; day: string }
  | { type: 'cancelled'; n: number; meeting: string; day: string }
  | { type: 'minuted'; n: number; meeting: string; day: string }
  | { type: 'erased'; n: number; meeting: string; item: number }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { scheduled: 1, added: 1, moved: 1, removed: 1, held: 1, cancelled: 1, minuted: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`meeting: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const committed = (value: unknown, n: number, item: number): Committed => {
  const hex = (value as Partial<Commitment> | null)?.$commit
  if (!value || typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`meeting: entry ${n} keeps the presenter of item ${item} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))
const minutes = (v: unknown) => (v === null || v === undefined ? null : Number(v))

// The agenda in the order it reads: by position, then by number.
const ordered = (agenda: Agendum[]) => [...agenda].sort((a, b) => a.pos - b.pos || a.id - b.id)

// The domain event an entry of the log is, or null for one that changes
// no meeting's row of these: a body's save.
export function event(entry: Entry): Event | null {
  const p = entry.payload
  const meeting = String(p.meeting)
  switch (entry.op) {
    case 'meeting:meeting:schedule':
      return {
        type: 'scheduled',
        n: entry.n,
        meeting,
        circle: String(p.circle),
        title: String(p.title),
        at: String(p.at).slice(0, 16),
        place: String(p.place ?? ''),
        link: text(p.link),
        day: entry.date,
      }
    case 'meeting:item:add':
      return {
        type: 'added',
        n: entry.n,
        meeting,
        item: Number(p.item),
        pos: Number(p.pos),
        title: String(p.title),
        presenter: p.presenter as Commitment,
        minutes: minutes(p.minutes),
      }
    case 'meeting:item:move':
      return { type: 'moved', n: entry.n, meeting, item: Number(p.item), pos: Number(p.pos) }
    case 'meeting:item:remove':
      return { type: 'removed', n: entry.n, meeting, item: Number(p.item) }
    case 'meeting:meeting:hold':
      return { type: 'held', n: entry.n, meeting, day: entry.date }
    case 'meeting:meeting:cancel':
      return { type: 'cancelled', n: entry.n, meeting, day: entry.date }
    case 'meeting:meeting:minute':
      return { type: 'minuted', n: entry.n, meeting, day: entry.date }
    default:
      return null
  }
}

// An agenda's change refused once its meeting is settled, in the words
// of the feat's trigger, `meeting.open_agenda`.
const open = (s: Evolved, e: Event) => {
  if (s.status !== 'scheduled') {
    throw new Error(`meeting: entry ${e.n} changes the agenda of ${s.id}, which was ${s.status} on ${s.settled}: its agenda is fixed`)
  }
}

// The item an event names, refused where the agenda has none.
const placed = (s: Evolved, e: Event & { item: number }) => {
  const i = s.agenda.find((a) => a.id === e.item)
  if (!i) {
    throw new Error(`meeting: entry ${e.n} has item ${e.item} of ${s.id} ${e.type}, which no add put on its agenda`)
  }
  return i
}

// A meeting settled by its lifecycle's step: a hold or a cancel of one
// settled already is refused, as `meeting.moves`, its lifecycle's
// trigger, refuses it, in its words.
const settling = (s: Evolved, e: Event & { day: string }, op: 'meeting:meeting:hold' | 'meeting:meeting:cancel'): Evolved => {
  if (s.status !== 'scheduled') {
    throw new Error(`meeting: entry ${e.n} has ${s.id} ${status.moves[op].to}, which was ${s.status} on ${s.settled}`)
  }
  return status.step(s, op, e.day)
}

// The meeting after an event, from the one before it: a schedule from
// none, of its circle, at its time, scheduled on its day; an item added
// at the position its entry gives, in its meeting's circle, its
// presenter as its commitment, moved to another and removed, keeping its
// presenter's commitment among those struck, each while
// the meeting is scheduled; a hold or a cancel settling a scheduled
// meeting on its day; minutes begun on its day, the first standing, for
// a meeting not cancelled; an erasure taking an item's presenter's
// commitment.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'scheduled') {
    if (s) {
      throw new Error(`meeting: entry ${e.n} schedules ${e.meeting}, which is already there`)
    }
    return {
      id: e.meeting,
      circle: e.circle,
      title: e.title,
      at: e.at,
      place: e.place,
      link: e.link,
      scheduled: e.day,
      status: 'scheduled',
      settled: null,
      minuted: null,
      agenda: [],
      struck: [],
    }
  }
  if (!s) {
    throw new Error(`meeting: entry ${e.n} has ${e.meeting} ${e.type}, which no schedule made`)
  }
  switch (e.type) {
    case 'added': {
      open(s, e)
      if (s.agenda.some((a) => a.id === e.item) || s.struck.some((a) => a.id === e.item)) {
        throw new Error(`meeting: entry ${e.n} adds item ${e.item} to ${s.id}, which its agenda holds already`)
      }
      const item: Agendum = { id: e.item, circle: s.circle, pos: e.pos, title: e.title, presenter: committed(e.presenter, e.n, e.item), minutes: e.minutes }
      return { ...s, agenda: ordered([...s.agenda, item]) }
    }
    case 'moved': {
      open(s, e)
      placed(s, e)
      return { ...s, agenda: ordered(s.agenda.map((a) => (a.id === e.item ? { ...a, pos: e.pos } : a))) }
    }
    case 'removed': {
      open(s, e)
      const { id, presenter } = placed(s, e)
      return { ...s, agenda: s.agenda.filter((a) => a.id !== e.item), struck: [...s.struck, { id, presenter }] }
    }
    case 'held':
      return settling(s, e, 'meeting:meeting:hold')
    case 'cancelled':
      return settling(s, e, 'meeting:meeting:cancel')
    case 'minuted':
      if (s.status === 'cancelled') {
        throw new Error(`meeting: entry ${e.n} begins the minutes of ${s.id}, which was cancelled: it has no minutes`)
      }
      return { ...s, minuted: s.minuted ?? e.day }
    case 'erased': {
      const take = <T extends { id: number; presenter: Committed }>(a: T): T => (a.id === e.item ? { ...a, presenter: { ...a.presenter, commitment: null } } : a)
      if (!s.struck.some((a) => a.id === e.item)) {
        placed(s, e)
      }
      return { ...s, agenda: s.agenda.map(take), struck: s.struck.map(take) }
    }
  }
}

// The meetings the log's founding, its first entry, carries, as evolve
// holds them, each as `meeting.meeting` held it but its body, with the
// items `meeting.item` held of it, each presenter the commitment the
// founding keeps; none for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const items = rows('meeting.item').map((r) => ({
    meeting: String(r.meeting),
    item: {
      id: Number(r.id),
      circle: String(r.circle),
      pos: Number(r.pos),
      title: String(r.title),
      presenter: committed(r.presenter, entry.n, Number(r.id)),
      minutes: minutes(r.minutes),
    },
  }))
  return rows('meeting.meeting').map((r) => ({
    id: String(r.id),
    circle: String(r.circle),
    title: String(r.title),
    at: String(r.at).slice(0, 16),
    place: String(r.place ?? ''),
    link: text(r.link),
    scheduled: text(r.scheduled),
    status: r.status as Status,
    settled: text(r.settled),
    minuted: text(r.minuted),
    agenda: ordered(items.filter((i) => i.meeting === String(r.id)).map((i) => i.item)),
    struck: [],
  }))
}

// The subjects whose profile data entry `entry` erased, each `$erasure`
// its payload keeps naming one, as `cella.fold_erasures` reads them: an
// item's is its number as text.
export function erased(entry: Entry): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('profile')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The meetings a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the meeting it names. An
// entry's erasures follow its event, as its folds are followed by them,
// each taking the presenter of the item it names.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.meeting, evolve(state.get(e.meeting) ?? null, e))
    }
    for (const subject of erased(entry)) {
      for (const s of state.values()) {
        const item = [...s.agenda, ...s.struck].find((a) => String(a.id) === subject)
        if (item) {
          state.set(s.id, evolve(s, { type: 'erased', n: entry.n, meeting: s.id, item: item.id }))
        }
      }
    }
  }
  return state
}

const settles: Record<string, string> = { hold: 'meeting:meeting:hold', cancel: 'meeting:meeting:cancel' }

// What a write of a meeting's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the meeting shown by `evolve`, the same evolve replay
// equality holds equal to the folds. A hold or a cancel settles it held
// or cancelled on the day, and its page draws it so, its activity with
// it; neither touches its agenda, which the meeting keeps as read. A
// write on a meeting settled already, which evolve refuses, it predicts
// none of, so its answer shows once it settles; as it does an item
// added to the agenda, numbered by the server, a body's save and a
// comment. Whether a hold before the meeting's day may be made is its
// guard's, which still decides.
export function intended(action: string, m: Detail, by: { actor: string; day: string }): Detail | null {
  const op = settles[action]
  if (!op) {
    return null
  }
  const shown: Evolved = { ...m, agenda: [], struck: [] }
  try {
    const e = event({ n: 0, op, actor: by.actor, date: by.day, payload: { meeting: m.id }, v: versions })
    const next = evolve(shown, e!)
    return { ...m, status: next.status, settled: next.settled }
  } catch {
    return null
  }
}
