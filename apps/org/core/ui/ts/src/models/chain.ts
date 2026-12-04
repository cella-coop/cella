// A record's predicted writes, in the order they were made (immediate
// intent): each is predicted from the record as the writes before it
// would leave it, so it may be sent only once every one of them stood.
// One that did not, refused, failed, lost on the way or superseded
// before it left, takes every write made after it with it: none of those
// is sent, each answered with its reason, and the record says why by the
// write that did not stand, whose form is the one the record shows again.
// Once every write of the chain has ended, the next one, predicted from
// the record as read, starts a chain of its own; but after a write lost
// on the way, whose outcome is unknown, none is sent until a reload.

// Where the chain stands after a write: whether it and every write
// before it stood, and if not, the first that did not, by its action, and
// why, and whether it was lost on the way.
export interface Link {
  stood: boolean
  action: string
  reason: string
  lost?: boolean
}

// How a chain reads a write's answer: whether it stood, why not, whether
// its outcome is unknown, lost on the way, and the
// answer given to a write not sent because one before it did not stand,
// or to one whose post threw.
export interface Answers<A> {
  stood(answer: A): boolean
  reason(answer: A): string
  unsure(answer: A): boolean
  refused(reason: string): A
  lost(error: unknown): A
}

const standing: Link = { stood: true, action: '', reason: '' }

export class Chain<A> {
  #last: Promise<Link> = Promise.resolve(standing)
  #latest = 0
  // The writes made that have not ended yet.
  #open = 0
  // Whether a write was lost on the way, after which none is sent.
  #barred = false
  readonly #answers: Answers<A>
  readonly #shown: (why: { action: string; reason: string } | null) => void

  // `shown` hears, as the chain's latest write ends, why the record is the
  // one read last again, or null where every write stood.
  constructor(answers: Answers<A>, shown: (why: { action: string; reason: string } | null) => void) {
    this.#answers = answers
    this.#shown = shown
  }

  // Whether a write sent now would wait on the chain: one made on it
  // has not ended, or one was lost on the way, after which none is sent.
  get holding(): boolean {
    return this.#open > 0 || this.#barred
  }

  // The next write on the record, `action`: its post guarded (`posting`),
  // sent only once every write before it stood, else answered with the
  // reason of the first that did not; and `finish`, which its answer is
  // handed to once it settles, sent or not.
  next(action: string): { posting: (post: () => Promise<A>) => () => Promise<A>; finish: (answer: A) => Promise<void> } {
    const n = ++this.#latest
    this.#open++
    const before = this.#last
    let end: (l: Link) => void = () => {}
    const done = new Promise<Link>((resolve) => (end = resolve))
    let ended = false
    // Writes end in the order they were made, each after the one before
    // it; the last to end, with none made after it, ends the chain, and
    // the next write starts one of its own unless this one was lost.
    const close = (l: Link) => {
      if (!ended) {
        ended = true
        end(l)
        if (--this.#open === 0 && !l.lost) {
          this.#last = Promise.resolve(standing)
        }
        if (l.lost) {
          this.#barred = true
        }
      }
    }
    this.#last = done
    const own = (a: A): Link => (this.#answers.stood(a) ? standing : { stood: false, action, reason: this.#answers.reason(a), lost: this.#answers.unsure(a) })
    const posting = (post: () => Promise<A>) => async (): Promise<A> => {
      const prior = await before
      if (!prior.stood) {
        close(prior)
        return this.#answers.refused(prior.reason)
      }
      try {
        const a = await post()
        close(own(a))
        return a
      } catch (e) {
        close(own(this.#answers.lost(e)))
        throw e
      }
    }
    const finish = async (answer: A) => {
      const prior = await before
      close(prior.stood ? own(answer) : prior)
      const l = await done
      if (n === this.#latest) {
        this.#shown(l.stood ? null : { action: l.action, reason: l.reason })
      }
    }
    return { posting, finish }
  }
}
