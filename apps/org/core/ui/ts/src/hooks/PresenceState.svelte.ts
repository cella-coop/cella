import { untrack } from 'svelte'

// What a record's page hears: who else is on it, by address, and how
// many writes about the record settled since its stream opened.
export interface Heard {
  people: string[]
  changes: number
}

// A record, by its collection and id.
export interface At {
  name: string
  id: string
}

// How a record's page is present on it, which its route names: the record
// it shows, the address of its stream (server-sent events of `Heard`),
// how its browser says it is on the page, and how the page reads the
// record again.
export interface Presence {
  at: () => At
  stream: (at: At) => string
  here: (at: At) => Promise<unknown>
  again: () => unknown
}

// How often a page in view says it is still there, in seconds: the
// server drops one silent for 45 (`#lib/server/presence.ts`).
const beat = 20

// Who else is on a record's page, by address, and the record read again
// whenever a write by someone else settles about it. In the browser
// alone, while the page is in view: it opens the page's stream and says
// it is there, then again every `beat` seconds; put out of view, or moved
// to another record or away, it closes the stream, which is how the page
// leaves. A stream opened again, coming back into view or after the
// network dropped it, reads the record again once, as it may have changed
// meanwhile.
export class PresenceState {
  readonly #p: () => Presence
  #heard = $state<Heard | null>(null)

  constructor(source: () => Presence) {
    this.#p = source
    $effect(() => {
      const { name, id } = this.#p().at()
      return untrack(() => this.#follow({ name, id }))
    })
  }

  // Who else is on the page, by address.
  get people(): string[] {
    return this.#heard?.people ?? []
  }

  #follow(at: At) {
    const p = this.#p()
    this.#heard = null
    let source: EventSource | null = null
    let timer: ReturnType<typeof setInterval> | undefined
    // The changes heard last on the stream open now, none before its
    // first answer; and whether a stream opened before on this record.
    let seen: number | null = null
    let before = false
    const quiet = () => {}
    const close = () => {
      clearInterval(timer)
      source?.close()
      source = null
    }
    const open = () => {
      close()
      seen = null
      source = new EventSource(p.stream(at))
      source.addEventListener('heard', (e) => {
        const heard = JSON.parse((e as MessageEvent<string>).data) as Heard
        if (seen === null ? before : heard.changes > seen) {
          p.again()
        }
        seen = heard.changes
        before = true
        this.#heard = heard
      })
      source.addEventListener('ended', close)
      // Refused, as to one who no longer reads the record or is signed
      // out, the browser gives the stream up: so does the page, and it
      // stops saying it is there. A dropped network it retries.
      source.addEventListener('error', (e) => {
        if ((e.target as EventSource).readyState === EventSource.CLOSED) {
          close()
        }
      })
      source.addEventListener('open', () => {
        seen = null
      })
      p.here(at).catch(quiet)
      timer = setInterval(() => p.here(at).catch(quiet), beat * 1000)
    }
    const turned = () => {
      if (document.visibilityState === 'visible') {
        open()
      } else {
        close()
        this.#heard = null
      }
    }
    if (document.visibilityState === 'visible') {
      open()
    }
    document.addEventListener('visibilitychange', turned)
    return () => {
      document.removeEventListener('visibilitychange', turned)
      close()
    }
  }
}
