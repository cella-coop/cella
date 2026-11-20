import type { Shift } from './query.ts'

// What a record's menu offers of its collection's writes, read from the
// moves its board makes (`shifts`), so a menu runs the very write a drag
// runs and no feat writes a menu of its own. A shift that lands in one
// state, or that decides itself which of its states the record lands in
// (`decides`, as a motion's close), is a write named by its verb
// (Approve, Close); one the record may take into any of several is a
// move, each state it may enter under Move to, the one it is in ticked.
// A shift whose `from` leaves out where the record stands offers nothing,
// nor one that would land it where it is. Only the writes a drag makes
// are offered, which take no input; any other is the record's page's.

// A write offered by its verb, and the state a drag would post as `to`.
export interface Verb {
  write: string
  to: string
}

// A state a move may take the record to, by the write that does, the one
// it stands in marked.
export interface Step {
  value: string
  write: string
  here: boolean
}

// The moves of one field, as Move to lists them.
export interface Moves {
  by: string
  steps: Step[]
}

export interface Offers {
  verbs: Verb[]
  moves: Moves[]
}

// What a record standing at `at(field)` is offered by `shifts`, each
// field's states in `order(field)`, its board's lanes.
export function offers(shifts: Shift[], at: (by: string) => string, order: (by: string) => string[]): Offers {
  const verbs: Verb[] = []
  const moves = new Map<string, Map<string, string>>()
  for (const s of shifts) {
    const from = at(s.by)
    if (s.from && !s.from.includes(from)) {
      continue
    }
    const to = s.to.filter((t) => t !== from)
    if (!to.length) {
      continue
    }
    if (s.decides || s.to.length === 1) {
      if (!verbs.some((v) => v.write === s.action)) {
        verbs.push({ write: s.action, to: to[0]! })
      }
      continue
    }
    const of = moves.get(s.by) ?? new Map<string, string>()
    for (const t of s.to) {
      if (!of.has(t)) {
        of.set(t, s.action)
      }
    }
    moves.set(s.by, of)
  }
  return {
    verbs,
    moves: [...moves].map(([by, of]) => {
      const lanes = order(by)
      const ranked = [...of.keys()].sort((a, b) => rank(lanes, a) - rank(lanes, b))
      return { by, steps: ranked.map((value) => ({ value, write: of.get(value)!, here: value === at(by) })) }
    }),
  }
}

const rank = (lanes: string[], v: string) => {
  const i = lanes.indexOf(v)
  return i < 0 ? lanes.length : i
}

// The circle a record names as its owner, which the writes on it are
// judged over, `''` for none, as the server keys its refusals.
export const owner = (row: unknown): string => {
  const c = (Object(row) as { circle?: unknown }).circle
  return typeof c === 'string' ? c : ''
}
