// demo-rooms: the room logic `cella demo serve`'s front (`demo-serve.mjs`)
// uses so a visitor's copy can hold more than one browser. A copy is a
// room from here on: a join code, 16 random bytes and nothing else (over
// 128 bits), names it, compared in constant time so a wrong guess costs
// no more than a near one, and never logged or kept past the room itself.
// A browser given the code joins the room, its own fresh cookie set,
// never the room's or the code; the front knows a room's browsers by an
// id of their own, never a cookie. One unseen past `EJECT_IDLE_MS` is
// ejected: forgotten from the room, and the member it leased, if any,
// freed for another. A room with at most one browser present is alone,
// which Reset now requires. It also holds a room's lifetime: the clamp
// that keeps a copy's own signal from buying it more than this front's
// `--lifetime` allows, and the age cap that ends one however busy, never
// signed into or not, past twice `--lifetime`. And it holds the front's
// doors: which template a room was copied from, Lanterne's or the
// unfounded one `/found` gives, read from its database's comment, and
// what a browser in a room of one does at the other's door.
//
// Every function here is pure: it reads and writes the maps it is given
// and nothing else, so it is tested without a server, a socket or
// Postgres.

import { randomBytes, timingSafeEqual } from 'node:crypto'

// Fifteen minutes: how long a browser may go unseen before its room
// forgets it and, with it, any member it leased.
export const EJECT_IDLE_MS = 15 * 60 * 1000

// A fresh join code: 16 random bytes, over 128 bits, as a URL-safe token
// a link can carry.
export function joinCode() {
  return randomBytes(16).toString('base64url')
}

// Whether `given` is `code`, compared in constant time once their
// lengths, which say nothing a guess could use, are found equal.
export function sameCode(code, given) {
  if (!code || !given) {
    return false
  }
  const a = Buffer.from(code)
  const b = Buffer.from(given)
  return a.length === b.length && timingSafeEqual(a, b)
}

// The browsers of a room (`Map<id, seen>`, `id` never a cookie) not idle
// past `ms` (`EJECT_IDLE_MS` unless a deployment is tested with its own),
// by when each was last seen.
export function present(browsers, now = Date.now(), ms = EJECT_IDLE_MS) {
  return [...browsers.entries()].filter(([, seen]) => now - seen <= ms).map(([id]) => id)
}

// Those idle past it, to be ejected.
export function stale(browsers, now = Date.now(), ms = EJECT_IDLE_MS) {
  return [...browsers.entries()].filter(([, seen]) => now - seen > ms).map(([id]) => id)
}

// Whether a room already holds `max` browsers or more, counting only
// those present (never one idle past `ms`, which a join would find gone
// anyway): a join past it is refused, so Share this copy cannot grow a
// room without bound.
export function roomFull(browsers, max, now = Date.now(), ms = EJECT_IDLE_MS) {
  return present(browsers, now, ms).length >= max
}

// Whether `id`, a browser of the room, may be counted present now: it is
// already, or it is back from being idle and the room has room for it,
// so a room never holds more than `max` present by browsers returning
// any more than by joining. One refused stays the room's, idle, and asks
// again.
export function admits(browsers, id, max, now = Date.now(), ms = EJECT_IDLE_MS) {
  return present(browsers, now, ms).includes(id) || !roomFull(browsers, max, now, ms)
}

// The browsers a room forgets now, so what it keeps of them is bounded:
// every one unseen past `keepMs`, the room's own idle span, and, past
// `max` kept, the longest unseen of the rest that are not present, never
// one that is.
export function forgotten(browsers, now, keepMs, max, ms = EJECT_IDLE_MS) {
  const gone = stale(browsers, now, keepMs)
  const kept = [...browsers.entries()].filter(([id]) => !gone.includes(id))
  const idle = kept.filter(([, seen]) => now - seen > ms).sort((a, b) => a[1] - b[1])
  const over = Math.max(0, kept.length - max)
  return [...gone, ...idle.slice(0, over).map(([id]) => id)]
}

// Whether `id` is alone in its room: present, and no other browser is.
export function alone(browsers, id, now = Date.now(), ms = EJECT_IDLE_MS) {
  const here = present(browsers, now, ms)
  return here.includes(id) && here.every((h) => h === id)
}

// Ejects every browser idle past its span: forgotten from `browsers`,
// its lease, if any, released from `leases`. Returns who was ejected.
export function eject(browsers, leases, now = Date.now(), ms = EJECT_IDLE_MS) {
  const gone = stale(browsers, now, ms)
  for (const id of gone) {
    browsers.delete(id)
    release(leases, id)
  }
  return gone
}

// --- a room's member leases ---------------------------------------

// A lease (`Map<member, id>`): a fixture member is one browser's until
// that browser is forgotten, by an eject or the room's own end.

// Grants `member` to `id`, or refuses, naming who holds it, where
// another browser does already.
export function lease(leases, member, id) {
  const held = leases.get(member)
  if (held && held !== id) {
    return held
  }
  leases.set(member, id)
  return null
}

// Whether `member` is leased to a browser other than `except`.
export function leased(leases, member, except) {
  const held = leases.get(member)
  return !!held && held !== except
}

// Releases every member `id` holds.
export function release(leases, id) {
  for (const [member, held] of leases) {
    if (held === id) {
      leases.delete(member)
    }
  }
}

// --- a front's room registry ----------------------------------------

// Adds `room` to `registry` under its own id, never a browser's cookie:
// a room's last browser forgotten leaves it here still, so whatever
// reads `registry` (a cap, an eviction, a quota's tick, a shutdown)
// keeps reaching a room no browser is in, until `unregister` says it is
// truly gone.
export function register(registry, id, room) {
  registry.set(id, room)
}

// Removes it; called once a room's own end finishes, never when merely
// its last browser leaves.
export function unregister(registry, id) {
  registry.delete(id)
}

// The rooms a registry holds now, whether or not a browser is in one.
export function registered(registry) {
  return new Set(registry.values())
}

// --- a room's lifetime -------------------------------------------------

// The room's own lifetime end, read from its server's `x-cella-demo-ends`
// (seconds since 1970, set once a member first signs in): accepted only
// as a positive safe integer (one already past ends the room at once), and clamped to at most `lifetimeS`
// seconds from `now`, so a copy's server can end a room's lifetime
// earlier, reacting to its own signal, but never later than this front's
// own `--lifetime` allows. Anything else (absent, not a number, not a
// positive safe integer) is ignored, `null`.
export function demoEndsAt(until, now, lifetimeS) {
  const s = Number(until)
  if (!Number.isSafeInteger(s) || s <= 0) {
    return null
  }
  return Math.min(s * 1000, now + lifetimeS * 1000)
}

// Whether a room has passed its age cap, made plus twice `lifetimeS`,
// however busy: a room no one ever signs into, whose own lifetime never
// starts (`demoEndsAt` never called), cannot live forever on its idle
// span alone.
export function tooOld(made, now, lifetimeS) {
  return now - made > 2 * lifetimeS * 1000
}

// --- joining a room --------------------------------------------------

// Where a browser already in `current` posts `target`'s own code,
// idempotent: it keeps its membership, 'same', no fresh cookie minted
// and nothing charged against its address again. Switching from another
// room, 'switch': detached from it first, its lease and presence there
// released, as an idle eject's are. With no room yet, 'fresh'.
export function joining(current, target) {
  if (current === target) {
    return 'same'
  }
  return current ? 'switch' : 'fresh'
}

// --- a front's doors ---------------------------------------------------

// What a copy's database comment opens with, naming the template it was
// made from: `a copy of demo_template: `, or of the unfounded template.
export function markOf(template) {
  return `a copy of ${template}: `
}

// The template among `templates` a copy's comment says it was made from,
// or null where it names none of them: a room copied from one is never
// taken for a room of another, and a database marked by neither is never
// dropped as a copy.
export function copiedFrom(comment, templates) {
  return templates.find((t) => String(comment ?? '').startsWith(markOf(t))) ?? null
}

// Where a browser in `current`, a room or none, opens a door giving a
// room copied from `template`, `/found` giving the unfounded template's:
// one already in a room of that template enters it, 'enter'; one in a
// room of another is given a fresh room of this one, leaving its own,
// 'switch'; one in none, 'fresh'.
export function door(current, template) {
  if (!current) {
    return 'fresh'
  }
  return current.template === template ? 'enter' : 'switch'
}
