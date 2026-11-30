import { error } from '@sveltejs/kit'
import { command, getRequestEvent } from '$app/server'
import { texts, type Schema } from '@cella/org-db'
import { arrive, caret as caretAt, marks, on, page, paced, point as pointAt, type Caret, type Point } from '#lib/server/presence.ts'
import { readable } from '#lib/server/watching.ts'
import { owner } from '#lib/server/write.ts'

// The reader's browser is on a record's page: said as the page opens and
// again every 20 seconds while it is in view, which keeps it among those
// the page's stream shows (`/<collection>/<id>/presence`). Refused, a
// 404, to one who does not read the record, so only readers are ever on
// it. Said at most 20 times a second by a session, on a budget apart
// from `point`'s and `caret`'s, a 429 past that before anything is read
// for it. It writes nothing: presence is never the log's.
export const here = command(texts(['name', 'id']), async ({ name, id }) => {
  const s = getRequestEvent().locals.session
  if (!s) {
    error(401, 'Sign in first')
  }
  if (!paced(`here ${owner(s)}`)) {
    error(429, 'Too many beats at once')
  }
  if (!(await readable(s.actor, name, id))) {
    error(404, `${name} has no ${id}`)
  }
  arrive(page(name, id), id, owner(s), s.actor)
})

const named = texts(['name', 'id'])
const fraction = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1
const fractions = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(fraction)

// A point's argument: the record, by its collection and id, the pointer
// as two fractions or none, and at most `marks` boxes of four.
const pointed: Schema<{ name: string; id: string } & Point> = {
  '~standard': {
    version: 1,
    vendor: 'cella',
    validate(value) {
      const { at, marks: boxes, ...rest } = ((typeof value === 'object' && value) || {}) as Record<string, unknown>
      const record = named['~standard'].validate(rest)
      if ('issues' in record) {
        return record
      }
      if (!(at === null || fractions(at, 2))) {
        return { issues: [{ message: 'a pointer is two fractions, or none', path: ['at'] }] }
      }
      if (!Array.isArray(boxes) || boxes.length > marks || !boxes.every((b) => fractions(b, 4))) {
        return { issues: [{ message: `a selection is at most ${marks} boxes of four fractions`, path: ['marks'] }] }
      }
      return { value: { ...record.value, at, marks: boxes } as { name: string; id: string } & Point }
    },
  },
}

// Where the reader's browser points on a record's page and what it
// selects there, shown to the others on it by the page's stream. Said at
// most 20 times a second by a session, a 429 past that before anything
// is read for it; refused, a 404, to one who does not read the record,
// judged only for a session not on its page, since `here` judged the
// others as they arrived and beat, so a moving pointer reads nothing;
// kept only while the session is on the page. It writes nothing:
// presence is never the log's.
export const point = command(pointed, async ({ name, id, at, marks }) => {
  const s = getRequestEvent().locals.session
  if (!s) {
    error(401, 'Sign in first')
  }
  if (!paced(owner(s))) {
    error(429, 'Too many pointer moves at once')
  }
  if (!on(page(name, id), owner(s)) && !(await readable(s.actor, name, id))) {
    error(404, `${name} has no ${id}`)
  }
  pointAt(page(name, id), owner(s), { at, marks })
})

const short = 64
const long = 256
const word = (v: unknown, most: number) => typeof v === 'string' && v.length > 0 && v.length <= most

// A caret's argument: the record, by its collection and id, and the
// editor's caret, by its block and two encoded Loro cursors, or none.
const careted: Schema<{ name: string; id: string } & { caret: Caret | null }> = {
  '~standard': {
    version: 1,
    vendor: 'cella',
    validate(value) {
      const { caret: c, ...rest } = ((typeof value === 'object' && value) || {}) as Record<string, unknown>
      const record = named['~standard'].validate(rest)
      if ('issues' in record) {
        return record
      }
      if (c !== null) {
        if (typeof c !== 'object' || c === null) {
          return { issues: [{ message: 'a caret is its block and two cursors, or none', path: ['caret'] }] }
        }
        const { block, anchor, focus } = c as Record<string, unknown>
        if (!word(block, short) || !word(anchor, long) || !word(focus, long)) {
          return { issues: [{ message: 'a caret is its block and two cursors, each a bounded text', path: ['caret'] }] }
        }
      }
      return { value: { ...record.value, caret: c as Caret | null } }
    },
  },
}

// Where the reader's browser's editor has its caret in a record's body,
// and what it selects there, shown to the others on it by the page's
// stream. Said at most 20 times a second by a session, with `point`, a
// 429 past that before anything is read for it; refused, a 404, to one
// who does not read the record, judged only for a session not on its
// page, since `here` judged the others as they arrived and beat, so a
// moving caret reads nothing; kept only while the session is on the
// page. It writes nothing: presence is never the log's.
export const caret = command(careted, async ({ name, id, caret: c }) => {
  const s = getRequestEvent().locals.session
  if (!s) {
    error(401, 'Sign in first')
  }
  if (!paced(owner(s))) {
    error(429, 'Too many caret moves at once')
  }
  if (!on(page(name, id), owner(s)) && !(await readable(s.actor, name, id))) {
    error(404, `${name} has no ${id}`)
  }
  caretAt(page(name, id), owner(s), c)
})
