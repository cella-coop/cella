import { randomBytes } from 'node:crypto'
import type { Json, Proof, Signer } from '@cella/org-sign'
import { CELLA_PATIENCE, CELLA_PENDING } from '$app/env/private'

// A write the member's device signs, relayed: the server never holds a
// member's key, so a write from a page runs here while the browser signs.
// Each time a handler signs (`Deps.sign`, before its transaction opens),
// the run stops and the page's post is answered with what to sign: the
// op, the request made plain, and the scope, actor and device the
// signature names. The browser signs it with the device it keeps and
// posts the proof back to the same action, naming the run; the run goes
// on to its outcome, the decision and its effects committed together, since
// a reaction asks for no signature of its own. A run is its
// owner's alone, and gives up when a proof does not come in time. A run
// is pending from its start to its outcome: a person has at most `EACH`
// pending, counted by actor across their devices and sessions, and the
// server at most `CELLA_PENDING` of everyone's, so a run past either is
// refused before it starts, never queued.

// What a device is asked to sign.
export interface Ask {
  run: string
  op: string
  request: Json
  scope: string
  actor: string
  device: string
}

type Step<R> = { ask: Ask } | { result: R } | { error: unknown }

// How long a run waits for each signature.
const PATIENCE = CELLA_PATIENCE * 1000

// How many runs one person may have pending.
const EACH = 3

const runs = new Map<string, Run<unknown>>()

export class Run<R> {
  readonly id = randomBytes(16).toString('hex')
  // The step the run stands at: the signature it waits on, or its
  // outcome; none while it works between them.
  #at: Step<R> | undefined
  // Each post waiting for the run's next step.
  #watching: ((s: Step<R>) => void)[] = []
  #proof: { resolve: (p: Proof) => void; reject: (e: Error) => void } | undefined
  #timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    readonly owner: string,
    readonly signs: { scope: string; actor: string; device: string },
  ) {}

  #push(s: Step<R>) {
    this.#at = s
    const watching = this.#watching
    this.#watching = []
    for (const w of watching) {
      w(s)
    }
  }

  // Signs by asking the device, and waits for its proof.
  sign: Signer = (op, request) =>
    new Promise<Proof>((resolve, reject) => {
      this.#proof = { resolve, reject }
      this.#timer = setTimeout(() => this.#give(new Error('no signature came from the device in time')), PATIENCE)
      this.#push({ ask: { run: this.id, op, request, ...this.signs } })
    })

  #give(p: Proof | Error) {
    clearTimeout(this.#timer)
    const proof = this.#proof
    if (!proof) {
      return
    }
    this.#proof = undefined
    this.#at = undefined
    if (p instanceof Error) {
      proof.reject(p)
    } else {
      proof.resolve(p)
    }
  }

  // Hands the run the proof its last ask waits for; a proof that comes
  // again, once one has, is none of its.
  give(p: Proof) {
    this.#give(p)
  }

  finish(s: { result: R } | { error: unknown }) {
    runs.delete(this.id)
    this.#push(s)
  }

  // Whether the run has come to its outcome.
  get over(): boolean {
    return !runs.has(this.id)
  }

  // The run's step now, a signature it waits on or its outcome, or, while
  // it works between them, the next it comes to. Any post may ask, as
  // often as it likes: none takes the step from another.
  now(): Promise<Step<R>> {
    const at = this.#at
    return at ? Promise.resolve(at) : new Promise((resolve) => this.#watching.push(resolve))
  }
}

// Why a run for `actor` may not start now, if it may not.
function full(actor: string): string | null {
  if ([...runs.values()].filter((r) => r.signs.actor === actor).length >= EACH) {
    return `you have ${EACH} writes waiting on your signature; sign them or wait for them to end, then try again`
  }
  if (runs.size >= CELLA_PENDING) {
    return 'the server has as many writes waiting on a signature as it takes; try again shortly'
  }
  return null
}

// Starts a run of `work`, signing as `signs` through the device; `owner`
// names who may answer it, such as the session that asked. A run past a
// cap does not start: it is why, as the page may say it.
export function relay<R>(owner: string, signs: Run<R>['signs'], work: (sign: Signer) => Promise<R>): Run<R> | string {
  const refused = full(signs.actor)
  if (refused) {
    return refused
  }
  const run = new Run<R>(owner, signs)
  runs.set(run.id, run as Run<unknown>)
  work(run.sign).then(
    (result) => run.finish({ result }),
    (error: unknown) => run.finish({ error }),
  )
  return run
}

// The run a proof answers, if `owner` holds it.
export function answered(id: string, owner: string): Run<unknown> | null {
  const run = runs.get(id)
  return run && run.owner === owner ? run : null
}

// A proof as the browser posts it, if it is one.
export function proof(text: string): Proof | null {
  try {
    const p = JSON.parse(text) as Record<string, unknown>
    return ['device', 'salt', 'nonce', 'sig'].every((k) => typeof p[k] === 'string') ? (p as unknown as Proof) : null
  } catch {
    return null
  }
}

// A command's idempotency key, kept beside the runs, in this process's
// memory alone: the person's, never the log's. A key names its person's
// first post of a command and the run that post started; a post
// repeating it starts none and is answered by that run. A key is kept a
// day from its post, and at most `KEYS` of everyone's at once, the
// oldest whose run is over forgotten first; a post that started no run
// keeps none.
interface Kept {
  body: string
  at: number
  run: Promise<Run<unknown> | null>
  started?: Run<unknown>
}

// How long a key is kept.
const DAY = 24 * 60 * 60 * 1000

// How many keys the server keeps at once.
const KEYS = 10_000

const kept = new Map<string, Kept>()

// Forgets each key past its day, and the oldest whose run is over while
// more than `KEYS` are kept; the map holds keys in the order they came.
function forget() {
  const now = Date.now()
  for (const [name, k] of kept) {
    if (now - k.at < DAY) {
      break
    }
    kept.delete(name)
  }
  for (const [name, k] of kept) {
    if (kept.size < KEYS) {
      break
    }
    if (k.started?.over) {
      kept.delete(name)
    }
  }
}

// What a post of `body` under `actor`'s `key` is to do: `first`, the
// key's first post, starts its run and hands it to `first`, or null where
// it started none, which lets the key go; `again`, a repeat of the same
// body, answers the run the first post started, once it has; `other`, the
// key came with another body, is refused.
export function keyed<R>(actor: string, key: string, body: string): { first: (run: Run<R> | null) => void } | { again: Promise<Run<R> | null> } | { other: true } {
  forget()
  const name = `${actor}\n${key}`
  const known = kept.get(name)
  if (known) {
    return known.body === body ? { again: known.run as Promise<Run<R> | null> } : { other: true }
  }
  let begun!: (run: Run<unknown> | null) => void
  const k: Kept = { body, at: Date.now(), run: new Promise((resolve) => (begun = resolve)) }
  kept.set(name, k)
  return {
    first: (run) => {
      if (run) {
        k.started = run as Run<unknown>
      } else if (kept.get(name) === k) {
        kept.delete(name)
      }
      begun(run as Run<unknown> | null)
    },
  }
}
