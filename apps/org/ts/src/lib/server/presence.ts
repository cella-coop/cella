// Who is on which record's page, and the pages to tell when a write about
// their record settles: this process's alone, in memory, never the log's
// nor the database's. A scope is served by one process, a demo's copy by
// one of its own, so no other process needs to hear of it. Presence is
// ephemeral and personal: no command, no fold, no entry; it is gone when
// the person leaves, and it is shown only to readers of the record, as
// `#lib/remote/presence.remote.ts` judges them.
//
// A session is on a record's page while its browser says so: on arriving,
// then every `beat` seconds while the page is in view. It is dropped once
// silent for `silent` seconds, on saying it left, or when the last of its
// pages' streams of the record closes, as a closed tab's does.

// How often a browser says it is still there, and how long one may stay
// silent before it is dropped: two beats and some.
export const beat = 20
const silent = 45
// How often the silent are looked for.
const sweeping = 5_000
// How many records one session is on at once: the oldest gives way. And
// how many streams it holds open at once, two tabs of each: past that,
// the one it opened longest ago is ended.
const most = 8
const streams = most * 2

// A session on a record's page: who, and when it last said so.
type Here = { actor: string; at: number }

// One record's page as the sessions on it share it: its id, which a write
// names it by, and who is on it, by session.
type Room = { id: string; here: Map<string, Here> }

// One open stream of a record's page: the session whose page it is,
// how many writes by others about the record it has heard of, and how to
// wake it to answer again.
export class Watch {
  readonly key: string
  readonly id: string
  readonly session: string
  // When it opened, so the oldest of a session's streams is ended first.
  readonly opened = performance.now()
  changes = 0
  // Ended by the server, its session holding too many streams.
  ended = false
  #woken = false
  #wake: (() => void) | null = null

  constructor(key: string, id: string, session: string) {
    this.key = key
    this.id = id
    this.session = session
  }

  // Wakes it to answer again: someone came or went, or the record changed.
  wake() {
    this.#woken = true
    this.#wake?.()
  }

  // Until it is woken, or its request ends.
  async wait(signal: AbortSignal): Promise<void> {
    if (!this.#woken && !signal.aborted) {
      await new Promise<void>((resolve) => {
        const done = () => {
          signal.removeEventListener('abort', done)
          this.#wake = null
          resolve()
        }
        this.#wake = done
        signal.addEventListener('abort', done, { once: true })
      })
    }
    this.#woken = false
  }
}

// The state lives on the process, not the module, as the room's leases
// do (`leases.ts`): the dev server re-imports a server module on every
// hot reload, which would empty it under everyone on a page.
type Hub = {
  rooms: Map<string, Room>
  watches: Map<string, Set<Watch>>
  sweep: ReturnType<typeof setInterval> | null
}
const process$ = globalThis as typeof globalThis & { cellaPresence?: Hub }
const hub: Hub = (process$.cellaPresence ??= { rooms: new Map(), watches: new Map(), sweep: null })

// A record's page, by its collection and id.
export const page = (name: string, id: string) => `${name}/${id}`

// Wakes every open stream of the record `id`.
function tell(id: string) {
  for (const w of hub.watches.get(id) ?? []) {
    w.wake()
  }
}

// Drops whoever stayed silent too long, and stops looking once no one is
// anywhere.
function sweep() {
  const now = Date.now()
  for (const [key, room] of hub.rooms) {
    let gone = false
    for (const [session, h] of room.here) {
      if (now - h.at > silent * 1000) {
        room.here.delete(session)
        gone = true
      }
    }
    if (!room.here.size) {
      hub.rooms.delete(key)
    }
    if (gone) {
      tell(room.id)
    }
  }
  if (!hub.rooms.size && hub.sweep) {
    clearInterval(hub.sweep)
    hub.sweep = null
  }
}

// `session`, signed in as `actor`, is on the record's page now, a reader
// of it as the caller judged: the arrival tells the others, a beat only
// keeps it. A session on too many pages at once leaves the one it beat
// on longest ago.
export function arrive(key: string, id: string, session: string, actor: string) {
  const room = hub.rooms.get(key) ?? { id, here: new Map() }
  hub.rooms.set(key, room)
  const fresh = !room.here.has(session)
  room.here.set(session, { actor, at: Date.now() })
  if (fresh) {
    const mine = [...hub.rooms].filter(([, r]) => r.here.has(session))
    if (mine.length > most) {
      const [oldest] = mine.sort(([, a], [, b]) => a.here.get(session)!.at - b.here.get(session)!.at)
      leave(oldest![0], session)
    }
    tell(id)
  }
  hub.sweep ??= setInterval(sweep, sweeping)
  hub.sweep.unref?.()
}

// `session` left the record's page.
export function leave(key: string, session: string) {
  const room = hub.rooms.get(key)
  if (!room?.here.delete(session)) {
    return
  }
  if (!room.here.size) {
    hub.rooms.delete(key)
  }
  tell(room.id)
}

// Whether `session` has the record's page open: a stream of it still
// open, so a beat that lands after its page closed shows no one.
const open = (key: string, id: string, session: string) => [...(hub.watches.get(id) ?? [])].some((w) => w.key === key && w.session === session)

// Who else is on the record's page: each person once, however many of
// their devices are, but never `actor`, who is reading it; a session
// counts while it beats and its page's stream is open.
export function present(key: string, actor: string): string[] {
  const room = hub.rooms.get(key)
  if (!room) {
    return []
  }
  const now = Date.now()
  const out = new Set<string>()
  for (const [session, h] of room.here) {
    if (h.actor !== actor && now - h.at <= silent * 1000 && open(key, room.id, session)) {
      out.add(h.actor)
    }
  }
  return [...out].sort()
}

// Whether any page has a stream open, so a settled write need not ask the
// log what it was about while no one listens.
export const watched = () => hub.watches.size > 0

// A stream opened on the record's page, which tells the others, as a
// session that beat before its stream opened shows from now on. A
// session at its most streams ends the one it opened longest ago.
export function watch(key: string, id: string, session: string): Watch {
  const mine = [...hub.watches.values()].flatMap((all) => [...all].filter((o) => o.session === session && !o.ended)).sort((a, b) => a.opened - b.opened)
  for (const o of mine.slice(0, Math.max(0, mine.length - streams + 1))) {
    o.ended = true
    o.wake()
  }
  const w = new Watch(key, id, session)
  const all = hub.watches.get(id) ?? new Set()
  all.add(w)
  hub.watches.set(id, all)
  tell(id)
  return w
}

// A stream closed: where it was the session's last on the page, as when
// its tab closes or the page moves away, the session has left it.
export function unwatch(w: Watch) {
  const all = hub.watches.get(w.id)
  all?.delete(w)
  if (all && !all.size) {
    hub.watches.delete(w.id)
  }
  if (![...(all ?? [])].some((o) => o.key === w.key && o.session === w.session)) {
    leave(w.key, w.session)
  }
}

// Writes settled about the records `ids`: every open page of one of them
// hears of it and reads it again, the writer's own other tabs among
// them; the page that wrote reads its own once more besides its answer.
export function changed(ids: string[]) {
  for (const id of ids) {
    for (const w of hub.watches.get(id) ?? []) {
      w.changes++
      w.wake()
    }
  }
}
