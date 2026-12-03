// A record's predicted writes, in the order they were made (immediate
// intent): each is predicted from the record as the writes before it
// would leave it, so it may be sent only once every one of them stood.
// One that did not, refused, failed, lost on the way or superseded
// before it left, takes every write made after it with it: none of those
// is sent, each answered with its reason, and the record says why by the
// write that did not stand, whose form is the one the record shows again.

// Where the chain stands after a write: whether it and every write
// before it stood, and if not, the first that did not, by its action, and
// why.
export interface Link {
  stood: boolean
  action: string
  reason: string
}

// How a chain reads a write's answer: whether it stood, why not, and the
// answer given to a write not sent because one before it did not stand,
// or to one whose post threw.
export interface Answers<A> {
  stood(answer: A): boolean
  reason(answer: A): string
  refused(reason: string): A
  lost(error: unknown): A
}

const standing: Link = { stood: true, action: '', reason: '' }

export class Chain<A> {
  #last: Promise<Link> = Promise.resolve(standing)
  #latest = 0
  readonly #answers: Answers<A>
  readonly #shown: (why: { action: string; reason: string } | null) => void

  // `shown` hears, as the chain's latest write ends, why the record is the
  // one read last again, or null where every write stood.
  constructor(answers: Answers<A>, shown: (why: { action: string; reason: string } | null) => void) {
    this.#answers = answers
    this.#shown = shown
  }

  // The next write on the record, `action`: its post guarded (`posting`),
  // sent only once every write before it stood, else answered with the
  // reason of the first that did not; and `finish`, which its answer is
  // handed to once it settles, sent or not.
  next(action: string): { posting: (post: () => Promise<A>) => () => Promise<A>; finish: (answer: A) => Promise<void> } {
    const n = ++this.#latest
    const before = this.#last
    let end: (l: Link) => void = () => {}
    const done = new Promise<Link>((resolve) => (end = resolve))
    let ended = false
    const close = (l: Link) => {
      if (!ended) {
        ended = true
        end(l)
      }
    }
    this.#last = done
    const own = (a: A): Link => (this.#answers.stood(a) ? standing : { stood: false, action, reason: this.#answers.reason(a) })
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
