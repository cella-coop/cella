import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { statuses, type Status } from './attendance.ts'
import type { OnMeeting } from './roll.ts'

// Meeting-membership's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): each member's mark at a meeting, by
// the meeting and the member its entry names, read by
// meeting-membership's own payload keys, `meeting`, `member` and
// `status`, made on the entry's day by its actor, the last winning. The fold stays the
// authority: its test holds a log folded by it and replayed by this
// evolve equal, row for row, as every e2e scenario folded holds its log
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

// A member's mark at a meeting as evolve makes it: as
// `meeting_membership.attendance` holds it.
export interface Marked {
  meeting: string
  member: string
  status: Status
  marked: string | null
  by: string | null
}

// Meeting-membership's domain event: a member marked present, excused or
// absent at a meeting, by their own mark or the minutes' keeper's
// record, on the entry's day by its actor.
export type Event = { type: 'marked'; n: number; meeting: string; member: string; status: Status; date: string; actor: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { marked: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// A mark's key, its attendee: the meeting and the member.
export const attendee = (m: { meeting: string; member: string }) => `${m.meeting}/${m.member}`

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`meeting-membership: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const ops = ['meeting-membership:attendance:mark', 'meeting-membership:attendance:record']

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const { n, op, date, actor, payload: p } = entry
  return ops.includes(op) ? { type: 'marked', n, meeting: String(p.meeting), member: String(p.member), status: p.status as Status, date, actor } : null
}

// The state after an event, from the one before it, as its fold writes
// it: the member's mark at the meeting, made on the event's day by its
// actor, replacing any before it; a status none of present, excused or
// absent refused, as the table's check refuses it.
export function evolve(before: Map<string, Marked>, e: Event): Map<string, Marked> {
  if (!statuses.includes(e.status)) {
    throw new Error(`meeting-membership: entry ${e.n} marks ${e.member} ${e.status} at ${e.meeting}, none of ${statuses.join(', ')}`)
  }
  const s = new Map(before)
  s.set(attendee(e), { meeting: e.meeting, member: e.member, status: e.status, marked: e.date, by: e.actor })
  return s
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

// The marks the log's founding, its first entry, carries, by meeting and
// member; none for any other entry.
export function carried(entry: Entry): Map<string, Marked> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'meeting_membership.attendance')?.rows ?? []
  return new Map(rows.map((r) => {
    const x: Marked = { meeting: String(r.meeting), member: String(r.member), status: r.status as Status, marked: text(r.marked)?.slice(0, 10) ?? null, by: text(r.by) }
    return [attendee(x), x]
  }))
}

// The marks a log's settled entries make, in order: from the marks its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Marked> {
  let state = new Map<string, Marked>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

// Each form of the attendance block, by the op its command logs.
const marks: Record<string, string> = { attend: 'meeting-membership:attendance:mark', record: 'meeting-membership:attendance:record' }

// What a write of meeting-membership's attendance on a meeting's page
// would leave it, as the page shows at once while the write is under way
// (immediate intent): Mark myself, for the acting member the page read,
// and Record, for the member its form names, `by.fields.member`, each the
// entry its command would log for the status its form names, by `actor`
// on `day`, read as `event` reads it and evolved on the member's mark
// shown, the same evolve replay equality holds equal to the folds: the
// member marked so, the last mark winning, and the seated members present
// counted again for the quorum. The roll names no meeting, so the mark is
// evolved by a key of its own. Null for a member the roll does not hold,
// as a guest marking themselves the first time, whose row shows once it
// settles, for a status none of present, excused or absent, and for any
// other write. Whether the actor may mark them, and whether the meeting
// is still scheduled, is its rules' and its guards', which still decide.
export function intended(action: string, m: OnMeeting | null, by: { actor: string; day: string; fields: Record<string, string | string[]> }): OnMeeting | null {
  const op = marks[action]
  const member = action === 'attend' ? (m?.actor ?? '') : one(by.fields.member)
  const status = one(by.fields.status)
  const expected = m?.roll.find((e) => e.member === member)
  if (!m || !op || !expected || !(statuses as readonly string[]).includes(status)) {
    return null
  }
  const key = attendee({ meeting: '', member })
  const shown = new Map<string, Marked>(expected.status ? [[key, { meeting: '', member, status: expected.status, marked: null, by: null }]] : [])
  const e = event({ n: 0, op, actor: by.actor, date: by.day, payload: { meeting: '', member, status }, v: versions })!
  const next = evolve(shown, e).get(key)
  if (!next) {
    return null
  }
  const roll = m.roll.map((x) => (x.member === member ? { ...x, status: next.status } : x))
  return { ...m, roll, quorum: { ...m.quorum, present: roll.filter((x) => x.seated && x.status === 'present').length } }
}
