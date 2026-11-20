import { randomBytes } from 'node:crypto'
import { browserIdle, copy, lifetime } from './device.ts'

// A room's member leases, a visiting demo alone: a fixture member is one
// browser's at a time, `id` the room's front hands it
// (`x-cella-browser`), never its cookie, so two browsers of the same
// room never sign in as the same member at once. A browser unseen
// `browserIdle` seconds is forgotten, freeing the member it held, so one
// that leaves without signing out does not keep it from everyone else.
// Kept in memory alone, one process's, which a room's server is; gated on
// `copy`, not `demo`, since a shared demo's single copy is no room and
// its front hands no id, where a grant with none would otherwise let any
// caller through unleased. Outside a room every call lets its caller
// through, since no room asks; inside one, a grant with no id is refused
// outright, never let through as if no one asked.
//
// Each grant is a lease of its own, named by a fresh random generation
// that the session opened under it keeps in its cookie (`session.ts`'s
// `lease`): a session authorizes only while its browser holds its member
// under that same generation, so revocation is per session, not per
// browser. A cookie kept past a sign-out and a sign-in again as the same
// member, or carried into the browser that holds the member now, names a
// generation that is no longer the member's, and opens nothing.
//
// This process alone decides when the room's lifetime starts: at the
// first member ever granted here, never at `/_demo/start`. The front
// learns of it from `ends()`, which every response carries once it holds
// (`hooks.server.ts`), and times the room's end from that, never guessing
// it on its own (`tools/demo-serve.mjs`).

// A grant: the browser a member is leased to, and the generation it was
// granted under; `''` once that browser signed out, which no session
// names.
interface Lease {
  id: string
  gen: string
}

// The room's state lives on the process, not the module: the dev server
// re-imports a server module on every hot reload, which emptied these
// and ended every session under the person working (the operator, 20
// Nov). In production the module loads once and nothing changes. The
// generation in each lease (above) rides along on the process too, so a
// hot reload loses no more of a session's authority than it ever held.
type Room = {
  held: Map<string, Lease> // member address -> its lease
  seen: Map<string, number> // browser id -> last seen
  last: Map<string, Lease> // member address -> its last lease
  away: Map<string, { member: string; at: number }> // browser id -> member
  // When the room's lifetime ends, in milliseconds since 1970; 0 before
  // the first sign-in, outside a room, or where `lifetime` names none.
  endsAt: number
  // When this room's server started, about when the front made the room:
  // the front ends a room at its making plus twice its lifetime, signed
  // in or not, so the lifetime this server names never runs past that.
  born: number
}
const process$ = globalThis as typeof globalThis & { cellaRoom?: Room }
const room: Room = (process$.cellaRoom ??= { held: new Map(), seen: new Map(), last: new Map(), away: new Map(), endsAt: 0, born: Date.now() })
const held = room.held
const seen = room.seen
// The lease each member was last granted, kept through an idle sweep and
// a release alike: only that lease's session is renewed (`renew`), so
// once another grant of the member was made, the session that held it
// before stays ended, even after the taker lets it go, and a kept
// session cookie never renews under another browser's id. A release
// keeps the browser and clears the generation, so the session signed
// out of is never renewed either.
const last = room.last
// The member another browser took from a browser while it was away, and
// when its session was found ended for it: what its sign-in says, the
// server's own record, never a link's say-so (`lost`).
const away = room.away
// How long a sign-in goes on saying so: ten minutes, long past the
// redirect that lands the browser on it.
const telling = 10 * 60 * 1000

function sweep(now: number) {
  for (const [id, record] of away) {
    if (now - record.at > telling) {
      away.delete(id)
    }
  }
  for (const [id, at] of seen) {
    if (now - at > browserIdle * 1000) {
      seen.delete(id)
      for (const [member, lease] of held) {
        if (lease.id === id) {
          held.delete(member)
        }
      }
    }
  }
}

// Leases `member` to browser `id` under `gen`, marking it seen, and
// starts the room's lifetime at its first grant ever, never again: it
// runs on even once everyone signs out.
function take(member: string, id: string, gen: string, now: number) {
  held.set(member, { id, gen })
  last.set(member, { id, gen })
  seen.set(id, now)
  away.delete(id)
  if (!room.endsAt && lifetime) {
    room.endsAt = Math.min(now + lifetime * 1000, room.born + 2 * lifetime * 1000)
  }
}

// Marks `id` seen now, so it is not found idle; call on every request a
// signed-in browser makes. Does nothing outside a room or with no id.
export function touch(id: string | null | undefined) {
  if (!copy || !id) {
    return
  }
  const now = Date.now()
  seen.set(id, now)
  sweep(now)
}

// Grants `member` to browser `id` under a fresh generation, which the
// session it opens keeps, or refuses (null) where another browser holds
// it; outside a room, every grant is let through, under no generation
// (`''`). Inside one, a sign-in naming no browser id, which only a
// request bypassing the room's own front could, is refused outright,
// never let through as a browser nobody else could ever be told apart
// from. A browser signing in again as the member it holds gets a fresh
// generation too, ending the session it held the member under before.
export function grant(member: string, id: string | null | undefined): string | null {
  if (!copy) {
    return ''
  }
  if (!id) {
    return null
  }
  const now = Date.now()
  sweep(now)
  const holder = held.get(member)
  if (holder && holder.id !== id) {
    return null
  }
  const gen = randomBytes(16).toString('hex')
  take(member, id, gen, now)
  return gen
}

// When the room's lifetime ends, in seconds since 1970; 0 before the
// first sign-in, outside a room, or where `lifetime` names none. What
// the banner counts down to, once it holds.
export function ends(): number {
  return room.endsAt ? Math.floor(room.endsAt / 1000) : 0
}

// Whether `member` is leased to a browser other than `id`.
export function taken(member: string, id: string | null | undefined): boolean {
  if (!copy) {
    return false
  }
  sweep(Date.now())
  const holder = held.get(member)
  return !!holder && holder.id !== id
}

// Whether `id` currently holds `member`'s lease under `gen`: outside a
// room there is none to hold, so every browser does; inside one, only
// the browser and generation `held` names, which a sign-in sets
// (`grant`) and an eject, a sign-out or the front's own join (switching
// rooms) clears (`release`). Call it on every authenticated request, not
// only a sign-in, by way of `renew`: once a lease moves on, the session
// that opened it authorizes nothing more, whoever still holds its
// cookie, even back in a browser that holds the member again.
export function holds(member: string, id: string | null | undefined, gen: string): boolean {
  if (!copy) {
    return true
  }
  if (!id || !gen) {
    return false
  }
  sweep(Date.now())
  const lease = held.get(member)
  return lease?.id === id && lease.gen === gen
}

// Keeps `id`'s lease on `member` for the session that opened it under
// `gen`: whether `id` still holds it so, or holds it again because it
// lapsed by idleness alone and no other grant of it was made since
// (`last`), so a visitor back from a pause carries on where they were.
// False where another grant was made since, to another browser or to
// this one again, whether or not it holds still, or, inside a room,
// where no id names this browser: never two browsers acting as one
// member, never one the room cannot tell apart, and never a kept session
// cookie under a browser id or a generation that did not open it. Where
// another browser took it, this one's sign-in says so (`lost`). A
// session signed out of is renewed nothing, its generation cleared
// (`release`), and a switch of rooms changes the browser's id.
export function renew(member: string, id: string | null | undefined, gen: string): boolean {
  if (holds(member, id, gen)) {
    return true
  }
  const prior = last.get(member)
  if (id && gen && prior?.id === id && prior.gen === gen && !held.has(member)) {
    take(member, id, gen, Date.now())
    return true
  }
  if (copy && id && prior && prior.id !== id) {
    away.set(id, { member, at: Date.now() })
  }
  return false
}

// The member another browser took from `id` while it was away, as
// `renew` found it, or `''`: what its sign-in names, until it signs in
// again or ten minutes pass (`telling`). Only this browser's own record,
// so no link can make the sign-in say it of anyone.
export function lost(id: string | null | undefined): string {
  if (!copy || !id) {
    return ''
  }
  sweep(Date.now())
  return away.get(id)?.member ?? ''
}

// Releases every member `id` holds, as signing out does, and clears the
// generation of every lease it was last granted, so the session it
// signed out of is never renewed by a cookie kept past it.
export function release(id: string | null | undefined) {
  if (!id) {
    return
  }
  seen.delete(id)
  away.delete(id)
  for (const [member, lease] of held) {
    if (lease.id === id) {
      held.delete(member)
    }
  }
  for (const [member, lease] of last) {
    if (lease.id === id) {
      last.set(member, { id, gen: '' })
    }
  }
}
