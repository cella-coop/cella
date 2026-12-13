import { untrack } from 'svelte'

// Where someone points on a record's page and what they select there:
// the pointer as fractions of the page's column across and down, none
// once it left the column, and the selection's boxes, each across, down,
// wide and high as fractions of it.
export interface Point {
  at: [number, number] | null
  marks: [number, number, number, number][]
}

// Another reader's point, by their address.
export type Pointer = Point & { who: string }

// Where a reader's editor has its caret inside a record's body: the
// block it is in and two Loro cursors, opaque here, at its anchor and
// its focus, each as the editor's own state encodes them; equal when
// the caret is collapsed.
export interface Caret {
  block: string
  anchor: string
  focus: string
}

// Another reader's caret, by their address.
export type Cared = Caret & { who: string }

// What a record's page hears: who else is on it, by address, where they
// point, where their editor has its caret, and how many writes about
// the record settled since its stream opened.
export interface Heard {
  people: string[]
  changes: number
  pointing: Pointer[]
  carets: Cared[]
}

// A record, by its collection and id.
export interface At {
  name: string
  id: string
}

// How a record's page is present on it, which its route names: the record
// it shows, the address of its stream (server-sent events of `Heard`),
// how its browser says it is on the page and where it points there, how
// an editor open on it says where its caret is, and how the page reads
// the record again.
export interface Presence {
  at: () => At
  stream: (at: At) => string
  here: (at: At) => Promise<unknown>
  point: (at: At, point: Point) => Promise<unknown>
  caret: (at: At, caret: Caret | null) => Promise<unknown>
  again: () => unknown
}

// How often a page in view says it is still there, in seconds: the
// server drops one silent for 45 (`#lib/server/presence.ts`).
const beat = 20
// How often it says where it points, or where its editor's caret is, at
// most, in milliseconds: the server refuses a session more than 20
// times a second, across both.
const pace = 100
// How long, in milliseconds, after `beforeunload` a page is still held
// gated with no other evidence it stayed: a heard answer this long
// after counts on its own, and leaving un-gates by itself once this
// much time passes with no evidence at all, so a page that stayed
// quiet, with no input, no pageshow and nothing heard, still says
// where it is again rather than sitting gated until its next beat.
const stayed = 5000

// Who else is on a record's page, by address, and the record read again
// whenever a write by someone else settles about it. In the browser
// alone, while the page is in view: it opens the page's stream and says
// it is there, then again every `beat` seconds; put out of view, or moved
// to another record or away, it closes the stream, which is how the page
// leaves. A stream opened again, coming back into view or after the
// network dropped it, reads the record again once, as it may have changed
// meanwhile. While its stream is open it says where the page points and
// where its editor, if it has one open, has its caret, each the latest
// alone, at most every `pace` milliseconds. As the browser starts to
// leave the page (`beforeunload`) it says nothing more, neither a beat
// nor a point nor a caret, so no call is left under way as the browser
// cancels the page's loads, which WebKit reports as an error of the
// page's own; what it must never do is take a stream event in the old
// page's still-running loop as proof the page stayed, since that loop
// keeps going for tens to hundreds of milliseconds while the next
// page's response is still in flight. It says them again once it has
// evidence the page stayed: a pointer or key pressed in the window, the
// page shown again or the document turning visible, a heard answer
// that arrives once `stayed` milliseconds have passed since it started
// to leave, or `stayed` itself passing with no such sign at all. This
// is best-effort, not a guarantee: a navigation still uncommitted after
// `stayed`, or a key pressed during a slow one, can let a call run
// into the window WebKit would still cancel loads in.
export class PresenceState {
  readonly #p: () => Presence
  #heard = $state<Heard | null>(null)
  #point: ((point: Point) => void) | null = null
  #caret: ((caret: Caret | null) => void) | null = null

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

  // Where the others on the page point and what they select.
  get pointing(): Pointer[] {
    return this.#heard?.pointing ?? []
  }

  // Where the others' editors have their caret in the body.
  get carets(): Cared[] {
    return this.#heard?.carets ?? []
  }

  // Where this page points and what it selects, which the others hear.
  point(point: Point) {
    this.#point?.(point)
  }

  // Where this page's editor has its caret, or none: the others hear it.
  caret(caret: Caret | null) {
    this.#caret?.(caret)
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
    // Whether the browser started to leave the page, which says nothing
    // more until there is evidence the page stayed, and when it started
    // to leave, `leaving`'s own answer to a heard answer that arrives
    // too soon to trust.
    let leaving = false
    let leftAt = 0
    let unleaveTimer: ReturnType<typeof setTimeout> | undefined
    const quiet = () => {}
    // Where the page points as it said it last, and as it is to say next,
    // and the wait its pace asks before it says it again.
    let said = ''
    let saying = ''
    let pacing: ReturnType<typeof setTimeout> | undefined
    const say = () => {
      pacing = undefined
      if (!source || leaving || saying === said) {
        return
      }
      said = saying
      p.point(at, JSON.parse(said) as Point).catch(quiet)
      pacing = setTimeout(say, pace)
    }
    this.#point = (point) => {
      saying = JSON.stringify(point)
      if (!pacing) {
        say()
      }
    }
    // Where this page's editor said its caret is last, and is to say
    // next, the same way, over its own pace.
    let cared = ''
    let caring = ''
    let caretPacing: ReturnType<typeof setTimeout> | undefined
    const sayCaret = () => {
      caretPacing = undefined
      if (!source || leaving || caring === cared) {
        return
      }
      cared = caring
      p.caret(at, JSON.parse(cared) as Caret | null).catch(quiet)
      caretPacing = setTimeout(sayCaret, pace)
    }
    this.#caret = (caret) => {
      caring = JSON.stringify(caret)
      if (!caretPacing) {
        sayCaret()
      }
    }
    const close = () => {
      clearInterval(timer)
      clearTimeout(pacing)
      clearTimeout(caretPacing)
      clearTimeout(unleaveTimer)
      pacing = undefined
      caretPacing = undefined
      unleaveTimer = undefined
      window.removeEventListener('pointerdown', unleave, { capture: true })
      window.removeEventListener('keydown', unleave, { capture: true })
      window.removeEventListener('pageshow', unleave)
      source?.close()
      source = null
    }
    const open = () => {
      close()
      leaving = false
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
        if (leaving && performance.now() - leftAt >= stayed) {
          unleave()
        }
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
      // Once there, it says where it points and where its editor has its
      // caret, as a page come back into view does where it last did.
      said = ''
      cared = ''
      p.here(at).then(() => {
        say()
        sayCaret()
      }, quiet)
      timer = setInterval(() => leaving || p.here(at).catch(quiet), beat * 1000)
    }
    const turned = () => {
      if (document.visibilityState === 'visible') {
        open()
      } else {
        close()
        this.#heard = null
      }
    }
    const leave = () => {
      if (leaving) {
        return
      }
      leaving = true
      leftAt = performance.now()
      clearTimeout(pacing)
      clearTimeout(caretPacing)
      pacing = undefined
      caretPacing = undefined
      window.addEventListener('pointerdown', unleave, { capture: true })
      window.addEventListener('keydown', unleave, { capture: true })
      window.addEventListener('pageshow', unleave)
      // A quiet room, with no input, no pageshow and no heard answer at
      // all, still un-gates once `stayed` has passed: best-effort past
      // that mark, since a page that stayed with no such sign would
      // otherwise sit gated, and drop out of others' view, until its
      // next beat.
      unleaveTimer = setTimeout(unleave, stayed)
    }
    // Evidence the page stayed past its leaving: a pointer or key
    // (captured, so a handler that stops propagation can't hide it),
    // the page shown again, a heard answer old enough to trust (above),
    // or `stayed` itself having passed with no answer at all. Also what
    // `turned` reaches through `open` on a document that turns visible.
    const unleave = () => {
      if (!leaving) {
        return
      }
      leaving = false
      clearTimeout(unleaveTimer)
      unleaveTimer = undefined
      window.removeEventListener('pointerdown', unleave, { capture: true })
      window.removeEventListener('keydown', unleave, { capture: true })
      window.removeEventListener('pageshow', unleave)
      if (!pacing) {
        say()
      }
      if (!caretPacing) {
        sayCaret()
      }
    }
    if (document.visibilityState === 'visible') {
      open()
    }
    document.addEventListener('visibilitychange', turned)
    window.addEventListener('beforeunload', leave)
    return () => {
      document.removeEventListener('visibilitychange', turned)
      window.removeEventListener('beforeunload', leave)
      close()
      this.#point = null
      this.#caret = null
    }
  }
}
