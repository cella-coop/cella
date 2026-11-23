import type { Cookies } from '@sveltejs/kit'
import { reads } from './calls.ts'
import { reading, using } from './db.ts'
import { holds } from './leases.ts'
import { page, present, unwatch, watch } from './presence.ts'
import { read, type Session } from './session.ts'
import { owner } from './write.ts'

// Whether `actor` reads the record, as its page's own read judges it
// (`reads`): what presence on its page is shown to and announced by.
export const readable = (actor: string, name: string, id: string) => using(actor, (db) => reads.run(db, { name, id }))

const encoder = new TextEncoder()
const event = (name: string, data: unknown) => encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)

// What a record's page hears: who else is on it, by address, and how
// many writes about the record settled since its stream opened.
export interface Heard {
  people: string[]
  changes: number
}

// A record's page, as server-sent events, for a reader of it, which the
// caller judged: `heard` at once, and again whenever someone comes or
// goes or a write settles about it. Each time after the
// first it judges the reader again, their session, their room's lease
// and their read of the record: one who no longer reads it hears no one
// and `ended`, and the stream closes, as one ended for its session
// holding too many streams does. It answers at least every 20 seconds,
// so a reader signed out or no longer reading is judged within them and
// proxies never close a quiet stream; the page's session leaves it when
// its last stream on it closes (`unwatch`).
export function watching(s: Session, name: string, id: string, request: Request, cookies: Cookies): Response {
  const browser = request.headers.get('x-cella-browser')
  const still = async () => {
    const kept = await reading(null, (db) => read(db, cookies))
    return kept?.actor === s.actor && holds(kept.actor, browser, kept.lease) && (await readable(s.actor, name, id))
  }
  const key = page(name, id)
  const w = watch(key, id, owner(s))
  let left = false
  const leave = () => {
    if (!left) {
      left = true
      unwatch(w)
    }
  }
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      const beat = setInterval(() => w.wake(), 20_000)
      request.signal.addEventListener('abort', leave, { once: true })
      try {
        let first = true
        while (!request.signal.aborted) {
          if (w.ended || (!first && !(await still()))) {
            c.enqueue(event('heard', { people: [], changes: w.changes } satisfies Heard))
            c.enqueue(event('ended', {}))
            break
          }
          first = false
          c.enqueue(event('heard', { people: present(key, s.actor), changes: w.changes } satisfies Heard))
          await w.wait(request.signal)
        }
      } catch {
        // the browser closed the stream as it was written to
      } finally {
        clearInterval(beat)
        leave()
        try {
          c.close()
        } catch {
          // closed already
        }
      }
    },
    cancel: leave,
  })
  return new Response(body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' } })
}
