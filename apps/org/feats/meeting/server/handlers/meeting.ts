import { atomic, call, personal, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words, type Declared } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import type { Add, Added, Minute, Minuted, Move, Moved, Remove, Removed, Schedule, Scheduled, Settle, Settled } from '../../shared/models/meeting.ts'
import { known, onItsDay, rules } from '../../shared/models/rules.ts'
import type { By, Meetings, Open } from '../ports/index.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// A call of `op`, its items' writes, atomic as its label declares
// (architecture/record-changes.md, "Plural calls").
const calling = <T>(op: Command, writes: Write<T>[], deps: Deps, o: Asked): Promise<Called<T>> => call(deps, op, atomic(actions[op], o.atomic), writes)

// Each handler reaches the database only through the Meetings port,
// which `open` opens on the write's transaction; the api hands it the pg
// driver. Each write is a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers"): what the feat's triggers and the hold's
// guard would refuse is refused before evolve, in their words, and what
// evolve leaves is judged by meeting's rules; the guards and triggers
// still judge the write as the notary settles it, the authority.

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
const happened = (op: Command, payload: Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })!

// The presenter stands as a commitment the notary makes as it settles;
// evolve reads only that it is there.
const pending = { $commit: '' }

// Decides by meeting's rules over the meeting evolve leaves, so a write
// they refuse is refused before anything is written, in the rule's words.
const decided = (op: Command, s: Evolved, by: By): Evolved => {
  const state = {
    named: s.id,
    id: s.id,
    status: s.status,
    settled: s.settled === null ? null : day(s.settled),
    day: day(s.at.slice(0, 10)),
    today: day(by.today),
  }
  const refused = decide(rules, op, state)
  if (refused) {
    throw refusing(refused, state)
  }
  return s
}

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
export const refusing = (rule: Declared, state: Parameters<typeof words>[1]): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// A meeting as its reader loads it, before the write's transaction: one
// not there, or one they cannot read, refused in the same words, so a
// refusal never tells that a meeting exists. The write still loads the
// meeting again inside its transaction, as it changes it.
export const loading = (meeting: string, open: Open) => async (db: Db): Promise<void> => {
  if (!(await open(db).read(meeting))) {
    throw refusing(known, { named: meeting })
  }
}

// An agenda's item as its reader loads it, as `loading` loads a meeting.
const itemLoading = (meeting: string, item: number, open: Open) => async (db: Db): Promise<void> => {
  if (!(await open(db).item(meeting, item))) {
    throw refusal(`${meeting} has no item ${item}`)
  }
}

// Loads the meeting the command names, refused in the guards' words
// where there is none.
const loaded = async (port: Meetings, meeting: string) => {
  const { meeting: s, by } = await port.load(meeting)
  if (!s) {
    throw refusing(known, { named: meeting })
  }
  return { s, by }
}

// An agenda's change once its meeting is settled, refused in the words
// of the feat's trigger, `meeting.open_agenda`.
const unfixed = (s: Evolved) => {
  if (s.status !== 'scheduled') {
    throw refusal(`${s.id} was ${s.status} on ${s.settled}: its agenda is fixed`)
  }
}

// An item the agenda has not, refused as the feat words it.
const has = (s: Evolved, item: number) => {
  if (!s.agenda.some((i) => i.id === item)) {
    throw refusal(`${s.id} has no item ${item}`)
  }
}

// Evolves the meeting by the command's event, judges it by the rules,
// and appends what changed, refused where the append changed no row: a
// meeting another write settled since, or an item another removed.
const evolving = async (port: Meetings, op: Command, s: Evolved, by: By, payload: Record<string, unknown>, presenters?: Record<number, string>) => {
  const next = decided(op, evolve(s, happened(op, { meeting: s.id, ...payload }, by)), by)
  if (!(await port.append(next, s, presenters))) {
    throw refusal(`${s.id} moved on since it was read`)
  }
  return next
}

// Schedules a meeting of a circle. Its id is the circle and the day, with
// a number after it for a second meeting that day: evolved from none on
// the verdict date, then inserted. A circle named by anything but the id
// of one there is, its name among them, is refused. Whether the actor's
// power reaches it is the grafts' guards' to judge on the op. The
// payload names the circle the meeting is written in, as its row holds
// it, which the guards read.
const scheduling = (input: Schedule, open: Open): Write<Scheduled> => ({
  op: 'meeting:meeting:schedule' satisfies Command,
  request: input,
  state: async (tx) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day) || !/^\d{2}:\d{2}$/.test(input.time)) {
      throw new Error(`“${input.day} ${input.time}” is not a day and a time`)
    }
    const op = 'meeting:meeting:schedule'
    const port = open(tx)
    const base = `${input.circle}-${input.day}`
    const { taken, known, by } = await port.claim(base, input.circle)
    if (!known) {
      throw refusal(`no circle ${input.circle}: a meeting names its circle by its id`, 'Choose a circle the coop has, by its id.')
    }
    const id = taken ? `${base}-${taken + 1}` : base
    const named = { meeting: id, circle: input.circle, title: input.title, at: `${input.day}T${input.time}`, place: input.place ?? '', link: input.link || null }
    const next = evolve(null, happened(op, named, by))
    await port.append(next, null)
    return { meeting: id, circle: next.circle, at: next.at }
  },
  // What the meeting is and where it meets, which its fold writes.
  payload: (v) => ({ ...v, title: input.title, place: input.place ?? '', link: input.link || null }),
})

// Schedules meetings, a call of them, each standing alone.
export async function schedule(items: readonly Schedule[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Scheduled>> {
  return calling('meeting:meeting:schedule', items.map((i) => scheduling(i, open)), deps, o)
}

// Adds an item at the end of the agenda: its number reserved, placed
// after the agenda's last, evolved and inserted. A graft that ties the
// item to something of its own, as a motion it tables, runs this in its
// own write. The payload names the item's circle, its meeting's, which
// the guards read. An item for no meeting is refused, as the guards word
// it.
export const adding = (input: Add, open: Open): Write<Added> => ({
  op: 'meeting:item:add' satisfies Command,
  request: input,
  load: loading(input.meeting, open),
  state: async (tx) => {
    const port = open(tx)
    const { s, by } = await loaded(port, input.meeting)
    unfixed(s)
    const item = await port.reserve()
    const last = s.agenda.at(-1)
    const pos = last ? last.pos + 1 : 1
    const presenter = input.presenter ?? ''
    const minutes = input.minutes ?? null
    const next = await evolving(port, 'meeting:item:add', s, by, { item, pos: String(pos), title: input.title, presenter: pending, minutes }, { [item]: presenter })
    return { meeting: next.id, circle: next.circle, item, pos, title: input.title, presenter, minutes }
  },
  // The item as it was added, its position as its text, since a payload
  // holds no float; its presenter names a person, so the log keeps its
  // commitment and the vault the name.
  payload: (v) => ({ ...v, pos: String(v.pos), presenter: personal('meeting.item.presenter', String(v.item), v.presenter) }),
})

// Adds items to agendas, a call of them, each standing alone.
export async function add(items: readonly Add[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Added>> {
  return calling('meeting:item:add', items.map((i) => adding(i, open)), deps, o)
}

// Moves an item to an index of the agenda as it was loaded: its position
// becomes the midpoint of its new neighbours', so only its own row
// changes. The payload names the item's circle, its meeting's, which the
// guards read. Each item of a call loads the agenda the items before it
// left.
const moving = (input: Move, open: Open): Write<Moved> => ({
  op: 'meeting:item:move' satisfies Command,
  request: input,
  load: itemLoading(input.meeting, input.item, open),
  state: async (tx) => {
    const port = open(tx)
    const { s, by } = await loaded(port, input.meeting)
    has(s, input.item)
    unfixed(s)
    const others = s.agenda.filter((i) => i.id !== input.item).map((i) => i.pos)
    const to = Math.max(0, Math.min(input.to, others.length))
    const before = others[to - 1]
    const after = others[to]
    const pos = before !== undefined && after !== undefined ? (before + after) / 2 : before !== undefined ? before + 1 : after !== undefined ? after - 1 : 1
    const next = await evolving(port, 'meeting:item:move', s, by, { item: input.item, pos: String(pos) })
    return { meeting: next.id, circle: next.circle, item: input.item, pos }
  },
  // The position as its text, since a payload holds no float.
  payload: (v) => ({ ...v, pos: String(v.pos) }),
})

// Moves items, a call of moves, each standing alone.
export async function move(items: readonly Move[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Moved>> {
  return calling('meeting:item:move', items.map((i) => moving(i, open)), deps, o)
}

// Removes an item from the agenda. The payload names the item's circle,
// its meeting's, which the guards read.
const removing = (input: Remove, open: Open): Write<Removed> => ({
  op: 'meeting:item:remove' satisfies Command,
  request: input,
  load: itemLoading(input.meeting, input.item, open),
  state: async (tx) => {
    const port = open(tx)
    const { s, by } = await loaded(port, input.meeting)
    has(s, input.item)
    unfixed(s)
    const next = await evolving(port, 'meeting:item:remove', s, by, { item: input.item })
    return { meeting: next.id, circle: next.circle, item: input.item }
  },
  payload: (v) => ({ ...v }),
})

// Removes items, a call of removals, each standing alone.
export async function remove(items: readonly Remove[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Removed>> {
  return calling('meeting:item:remove', items.map((i) => removing(i, open)), deps, o)
}

// Holds or cancels a scheduled meeting on the verdict date. Ordered: the
// first to settle stands, and the second is refused, in the words of the
// feat's trigger where it was settled before it was loaded, and as moved
// on where it was settled since. A hold before the meeting's day is
// refused in its guard's words. A call settles each meeting it names
// alone.
function settle(op: 'meeting:meeting:hold' | 'meeting:meeting:cancel', status: 'held' | 'cancelled') {
  const settling = (input: Settle, open: Open): Write<Settled> => ({
    op,
    request: input,
    load: loading(input.meeting, open),
    state: async (tx) => {
      const port = open(tx)
      const { s, by } = await loaded(port, input.meeting)
      if (s.status !== 'scheduled') {
        throw refusal(`${s.id} was ${s.status} on ${s.settled}`)
      }
      const meets = s.at.slice(0, 10)
      if (status === 'held' && meets > by.today) {
        throw refusing(onItsDay, { id: s.id, day: meets })
      }
      const next = await evolving(port, op, s, by, {})
      return { meeting: next.id, circle: next.circle, status, settled: next.settled! }
    },
    payload: (v) => ({ ...v }),
  })
  return (items: readonly Settle[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Settled>> =>
    calling(op, items.map((i) => settling(i, open)), deps, o)
}

export const hold = settle('meeting:meeting:hold', 'held')
export const cancel = settle('meeting:meeting:cancel', 'cancelled')

// Begins the minutes on the verdict date; begun again, the first day
// stands, and a cancelled meeting has none, as the feat's trigger words
// it. A graft that keeps the minutes somewhere, as a document, runs this
// in its own write.
export const minuting = (input: Minute, open: Open): Write<Minuted> => ({
  op: 'meeting:meeting:minute' satisfies Command,
  request: input,
  load: loading(input.meeting, open),
  state: async (tx) => {
    const port = open(tx)
    const { s, by } = await loaded(port, input.meeting)
    if (s.status === 'cancelled') {
      throw refusal(`${s.id} was cancelled: it has no minutes`)
    }
    const next = await evolving(port, 'meeting:meeting:minute', s, by, {})
    return { meeting: next.id, circle: next.circle, minuted: next.minuted! }
  },
  payload: (v) => ({ ...v }),
})

// Begins meetings' minutes, a call of them, each standing alone.
export async function minute(items: readonly Minute[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Minuted>> {
  return calling('meeting:meeting:minute', items.map((i) => minuting(i, open)), deps, o)
}
