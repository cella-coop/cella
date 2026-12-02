// A write's intent on the element it changes, as architecture's
// immediate intent says: the element shows the intended value the moment
// the write leaves, says it is pending only past `BUSY` and moves only
// past `MOTION`, never where the reader prefers reduced motion, and
// blocks nothing while it waits.

// How long a write may take before its element says it is pending: under
// it, a write looks instant, and a pending state that flashed would read
// as a fault.
export const BUSY = 100

// How long a write may take before its pending state moves: past it, a
// still element looks stuck.
export const MOTION = 400

// Where a write stands on its element: `idle` with none under way, then
// `quiet` while it is young, `busy` past `BUSY` and `moving` past
// `MOTION`.
export type Phase = 'idle' | 'quiet' | 'busy' | 'moving'

// What the element shows: the intended value while a write is under way,
// the confirmed one otherwise, its phase, and why the last write did not
// stand, if it did not.
export interface Shown<T> {
  value: T
  phase: Phase
  reason: string | null
}

// The timers a write's phases run on: the browser's, or a test's own.
export interface Clock {
  set(run: () => void, ms: number): unknown
  clear(timer: unknown): void
}

export const timers: Clock = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
}

// Whether the element is pending, as `aria-busy` says it, and whether its
// pending state moves.
export const busy = (p: Phase): boolean => p === 'busy' || p === 'moving'
export const moving = (p: Phase): boolean => p === 'moving'

// Phases one element's writes, one intent at a time: `start` shows the
// intended value at once and times its phases; `settle` ends it. A write
// started while another is under way supersedes it: the one before is
// stale from then, and its settling is ignored.
export class Intent<T> {
  #confirmed: T
  #shown: Shown<T>
  #write = 0
  #timers: unknown[] = []
  readonly #clock: Clock
  readonly #still: () => boolean
  readonly #change: (s: Shown<T>) => void
  // The write under way on the element, if one is: its post, settled or
  // not; `written` posts one at a time.
  flight: Promise<unknown> | null = null
  // Whether a write to it was lost on the way, and may yet commit: no
  // write to it is posted again until the page is loaded again.
  unsure = false

  // `still` says whether the reader prefers reduced motion, so a pending
  // state never moves; `change` hears every change of what is shown.
  constructor(confirmed: T, change: (s: Shown<T>) => void, still: () => boolean = () => false, clock: Clock = timers) {
    this.#confirmed = confirmed
    this.#shown = { value: confirmed, phase: 'idle', reason: null }
    this.#change = change
    this.#still = still
    this.#clock = clock
  }

  get shown(): Shown<T> {
    return this.#shown
  }

  get confirmed(): T {
    return this.#confirmed
  }

  // The value the page read, confirmed; shown at once unless a write is
  // under way, whose intent stands until it settles.
  confirm(value: T) {
    this.#confirmed = value
    if (this.#shown.phase === 'idle') {
      this.#show({ value, phase: 'idle', reason: this.#shown.reason })
    }
  }

  // Starts a write of `value`: shown at once, quiet, and its phases timed.
  // Returns the write's number, which `settle` and `current` name.
  start(value: T): number {
    const write = ++this.#write
    this.#stop()
    this.#show({ value, phase: 'quiet', reason: null })
    this.#timers = [
      this.#clock.set(() => this.#phase(write, 'busy'), BUSY),
      this.#clock.set(() => this.#phase(write, this.#still() ? 'busy' : 'moving'), MOTION),
    ]
    return write
  }

  // Whether `write` is still the element's latest.
  current(write: number): boolean {
    return write === this.#write
  }

  // Ends `write`: stood, its value is the confirmed one; refused or failed,
  // the element returns to the last confirmed value and says why. A write
  // superseded since is stale, and its settling changes nothing.
  settle(write: number, why: string | null): boolean {
    if (!this.current(write)) {
      return false
    }
    this.#stop()
    if (why === null) {
      this.#confirmed = this.#shown.value
    }
    this.#show({ value: this.#confirmed, phase: 'idle', reason: why })
    return true
  }

  #phase(write: number, phase: Phase) {
    if (this.current(write) && this.#shown.phase !== 'idle') {
      this.#show({ ...this.#shown, phase })
    }
  }

  #stop() {
    for (const t of this.#timers) {
      this.#clock.clear(t)
    }
    this.#timers = []
  }

  #show(s: Shown<T>) {
    this.#shown = s
    this.#change(s)
  }
}

// Posts one write of `value` to the element `intent` holds: shown at once,
// then its answer judged by `why` (null where it stood); a post that
// throws is answered by `lost`. An element posts one write at a time: one
// made while another is under way waits for it, and only the latest of
// those waiting is posted, so a write superseded before it left is
// aborted, posting nothing and answered by `skipped`, and no request is
// left to hold a slot of the server's until it times out. The answer to a
// write superseded while it flew is late: it changes nothing shown and
// `current` is false, so the caller shows no outcome of it; where it
// stood, it is what the element returns to should the newer write not.
// A write whose outcome is `unsure`, lost on the way or never answered,
// may still be running on the server: from then until the page is
// loaded again, no write to the element is posted, lest it commit first
// and be overwritten; each is answered as lost itself, the element
// returning to its last confirmed value and asking for a reload.
export async function written<T, A>(
  intent: Intent<T>,
  value: T,
  posting: () => Promise<A>,
  why: (answer: A) => string | null,
  lost: (error: unknown) => A,
  skipped: () => A,
  unsure: (answer: A) => boolean,
): Promise<{ answer: A; current: boolean }> {
  const write = intent.start(value)
  const held = () => {
    const answer = lost(undefined)
    intent.settle(write, why(answer))
    return { answer, current: true }
  }
  while (intent.flight) {
    await intent.flight
    if (!intent.current(write)) {
      return { answer: skipped(), current: false }
    }
  }
  if (intent.unsure) {
    return held()
  }
  const flight = posting()
    .catch(lost)
    .finally(() => {
      intent.flight = null
    })
  intent.flight = flight
  const answer = await flight
  if (unsure(answer)) {
    intent.unsure = true
  }
  const said = why(answer)
  const current = intent.settle(write, said)
  if (!current && said === null) {
    intent.confirm(value)
  }
  return { answer, current }
}

// A write's first post, sent once more where it got no answer: a command
// names the state it sets, never a delta, and its first post commits
// nothing until its proof comes, so a second send never writes twice. A
// second failure is the write's.
export const retried = <A>(send: () => Promise<A>): Promise<A> => send().catch(() => send())
