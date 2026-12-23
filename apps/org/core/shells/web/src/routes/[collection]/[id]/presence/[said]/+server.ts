import { error } from '@sveltejs/kit'
import { arrive, caret, marks, on, page, paced, point, type Caret, type Point } from '#lib/server/presence.ts'
import { readable } from '#lib/server/watching.ts'
import { owner } from '#lib/server/write.ts'
import type { RequestHandler } from './$types'

type Session = NonNullable<App.Locals['session']>

const fraction = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1
const fractions = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(fraction)
const short = 64
const long = 256
const word = (v: unknown, most: number) => typeof v === 'string' && v.length > 0 && v.length <= most

// A point's body: the pointer as two fractions or none, and at most
// `marks` boxes of four; else what is wrong with it.
function pointed(body: Record<string, unknown>): Point | string {
  const { at, marks: boxes } = body
  if (!(at === null || fractions(at, 2))) {
    return 'a pointer is two fractions, or none'
  }
  if (!Array.isArray(boxes) || boxes.length > marks || !boxes.every((b) => fractions(b, 4))) {
    return `a selection is at most ${marks} boxes of four fractions`
  }
  return { at, marks: boxes } as Point
}

// A caret's body: the editor's caret, by its block and two encoded Loro
// cursors, or none; else what is wrong with it.
function careted(body: Record<string, unknown>): { caret: Caret | null } | string {
  const c = body.caret
  if (c === null) {
    return { caret: null }
  }
  if (typeof c !== 'object') {
    return 'a caret is its block and two cursors, or none'
  }
  const { block, anchor, focus } = c as Record<string, unknown>
  if (!word(block, short) || !word(anchor, long) || !word(focus, long)) {
    return 'a caret is its block and two cursors, each a bounded text'
  }
  return { caret: c as Caret }
}

// A reader of the record judged only for a session not on its page,
// since `here` judged the others as they arrived and beat, so a moving
// pointer or caret reads nothing.
async function onIt(s: Session, name: string, id: string) {
  if (!on(page(name, id), owner(s)) && !(await readable(s.actor, name, id))) {
    error(404, `${name} has no ${id}`)
  }
}

// What a record's page says of its presence, by a post to its stream's
// own address, an endpoint rather than a remote command, so the page
// can abort one as its browser leaves it: none is left for the browser
// to cut off as the document goes, which WebKit reports as an error of
// the page's own. Each writes nothing: presence is never the log's.
const said: Record<string, (s: Session, name: string, id: string, body: Record<string, unknown>) => Promise<void>> = {
  // The reader's browser is on the record's page: said as the page opens
  // and again every 20 seconds while it is in view, which keeps it among
  // those the page's stream shows. Refused, a 404, to one who does not
  // read the record, so only readers are ever on it. Said at most 20
  // times a second by a session, on a budget apart from `point`'s and
  // `caret`'s, a 429 past that before anything is read for it.
  here: async (s, name, id) => {
    if (!paced(`here ${owner(s)}`)) {
      error(429, 'Too many beats at once')
    }
    if (!(await readable(s.actor, name, id))) {
      error(404, `${name} has no ${id}`)
    }
    arrive(page(name, id), id, owner(s), s.actor)
  },
  // Where the reader's browser points on the record's page and what it
  // selects there, shown to the others on it by the page's stream. Said
  // at most 20 times a second by a session, a 429 past that before
  // anything is read for it; refused, a 404, to one who does not read
  // the record (`onIt`); kept only while the session is on the page.
  point: async (s, name, id, body) => {
    const p = pointed(body)
    if (typeof p === 'string') {
      error(400, p)
    }
    if (!paced(owner(s))) {
      error(429, 'Too many pointer moves at once')
    }
    await onIt(s, name, id)
    point(page(name, id), owner(s), p)
  },
  // Where the reader's browser's editor has its caret in the record's
  // body, and what it selects there, shown to the others on it by the
  // page's stream, judged and paced exactly as `point` is, with it.
  caret: async (s, name, id, body) => {
    const c = careted(body)
    if (typeof c === 'string') {
      error(400, c)
    }
    if (!paced(owner(s))) {
      error(429, 'Too many caret moves at once')
    }
    await onIt(s, name, id)
    caret(page(name, id), owner(s), c.caret)
  },
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
  const say = Object.hasOwn(said, params.said) ? said[params.said] : undefined
  if (!say) {
    error(404, `a page says here, point or caret, not ${params.said}`)
  }
  const s = locals.session
  if (!s) {
    error(401, 'Sign in first')
  }
  const body = (await request.json().catch(() => null)) as unknown
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    error(400, 'a presence post is a JSON object')
  }
  await say(s, params.collection, params.id, body as Record<string, unknown>)
  return new Response(null, { status: 204 })
}
