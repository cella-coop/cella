import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Add, Added, Minute, Minuted, Move, Moved, Remove, Removed, Schedule, Scheduled, Settle, Settled } from '../../shared/models/meeting.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Schedules a meeting of a circle. Its id is the circle and the day, with
// a number after it for a second meeting that day. Whether the circle
// exists, and whether the actor's power reaches it, are the grafts' guards
// on the op. The payload names the circle the meeting is written in, as
// its row holds it, which the guards read.
export async function schedule(input: Schedule, deps: Deps, open: Open): Out<'meeting:meeting:schedule', Scheduled> {
  return write(deps, {
    op: 'meeting:meeting:schedule' satisfies Action,
    request: input,
    state: async (tx) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day) || !/^\d{2}:\d{2}$/.test(input.time)) {
        throw new Error(`“${input.day} ${input.time}” is not a day and a time`)
      }
      const meetings = open(tx)
      const base = `${input.circle}-${input.day}`
      const taken = await meetings.taken(base)
      const id = taken ? `${base}-${taken + 1}` : base
      const { circle, at } = await meetings.schedule(id, input.circle, input.title, input.day, input.time, input.place ?? '', input.link || null)
      return { meeting: id, circle, at }
    },
    // What the meeting is and where it meets, which its fold writes.
    payload: (v) => ({ ...v, title: input.title, place: input.place ?? '', link: input.link || null }),
  })
}

// Adds an item at the end of the agenda. A graft that ties the item to
// something of its own, as a motion it tables, runs this in its own
// write. The payload names the item's circle, its meeting's, as the
// feat's trigger writes it, which the guards read. An item for no
// meeting is refused, as the guards word it.
export const adding = (input: Add, open: Open): Write<Added> => ({
  op: 'meeting:item:add' satisfies Action,
  request: input,
  state: async (tx) => {
    const meetings = open(tx)
    if (!(await meetings.exists(input.meeting))) {
      throw refusal(`no meeting ${input.meeting}`)
    }
    const { id, circle, ...item } = await meetings.add(input.meeting, input.title, input.presenter ?? '', input.minutes ?? null)
    return { meeting: input.meeting, circle, item: Number(id), ...item }
  },
  // The item as it was added, its position as its text, since a payload
  // holds no float; its presenter names a person, so the log keeps its
  // commitment and the vault the name.
  payload: (v) => ({ ...v, pos: String(v.pos), presenter: personal('meeting.item.presenter', String(v.item), v.presenter) }),
})

export async function add(input: Add, deps: Deps, open: Open): Out<'meeting:item:add', Added> {
  return write(deps, adding(input, open))
}

// Moves an item to an index of the agenda: its position becomes the
// midpoint of its new neighbours', so only its own row changes. The
// payload names the item's circle, its meeting's, read from it, which
// the guards read.
export async function move(input: Move, deps: Deps, open: Open): Out<'meeting:item:move', Moved> {
  return write(deps, {
    op: 'meeting:item:move' satisfies Action,
    request: input,
    state: async (tx) => {
      const meetings = open(tx)
      const others = await meetings.positions(input.meeting, input.item)
      const to = Math.max(0, Math.min(input.to, others.length))
      const before = others[to - 1]
      const after = others[to]
      const pos = before !== undefined && after !== undefined ? (before + after) / 2 : before !== undefined ? before + 1 : after !== undefined ? after - 1 : 1
      const circle = await meetings.place(input.meeting, input.item, pos)
      if (!circle) {
        throw refusal(`${input.meeting} has no item ${input.item}`)
      }
      return { meeting: input.meeting, circle, item: input.item, pos }
    },
    // The position as its text, since a payload holds no float.
    payload: (v) => ({ ...v, pos: String(v.pos) }),
  })
}

// Removes an item from the agenda. The payload names the item's circle,
// its meeting's, read from it, which the guards read.
export async function remove(input: Remove, deps: Deps, open: Open): Out<'meeting:item:remove', Removed> {
  return write(deps, {
    op: 'meeting:item:remove' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await open(tx).remove(input.meeting, input.item)
      if (!circle) {
        throw refusal(`${input.meeting} has no item ${input.item}`)
      }
      return { meeting: input.meeting, circle, item: input.item }
    },
    payload: (v) => ({ ...v }),
  })
}

// Holds or cancels a scheduled meeting on the verdict date. Ordered: the
// first to settle stands, and the feat's trigger refuses the second.
function settle(op: 'meeting:meeting:hold' | 'meeting:meeting:cancel', status: 'held' | 'cancelled') {
  return (input: Settle, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Settled>> =>
    write(deps, {
      op,
      request: input,
      state: async (tx) => {
        const settled = await open(tx).settle(input.meeting, status)
        if (!settled) {
          throw refusal(`no meeting ${input.meeting}`)
        }
        return { meeting: input.meeting, circle: settled.circle, status, settled: settled.settled }
      },
      payload: (v) => ({ ...v }),
    })
}

export const hold = settle('meeting:meeting:hold', 'held')
export const cancel = settle('meeting:meeting:cancel', 'cancelled')

// Begins the minutes on the verdict date; begun again, the first day
// stands. A graft that keeps the minutes somewhere, as a document, runs
// this in its own write.
export const minuting = (input: Minute, open: Open): Write<Minuted> => ({
  op: 'meeting:meeting:minute' satisfies Action,
  request: input,
  state: async (tx) => {
    const minuted = await open(tx).minute(input.meeting)
    if (!minuted) {
      throw refusal(`no meeting ${input.meeting}`)
    }
    return { meeting: input.meeting, circle: minuted.circle, minuted: minuted.minuted }
  },
  payload: (v) => ({ ...v }),
})

export async function minute(input: Minute, deps: Deps, open: Open): Out<'meeting:meeting:minute', Minuted> {
  return write(deps, minuting(input, open))
}
