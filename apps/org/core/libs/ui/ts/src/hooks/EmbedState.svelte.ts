import { SvelteMap } from 'svelte/reactivity'
import type { Embedding, EmbedPlug, Resolved } from '../models/view.ts'
import { listing, retry, type Listed } from '../models/listing.ts'

// How the web shell reads what the socket draws, as the reader: a Ref
// resolved through its collection's read of one item, and the records a
// kind's picker offers, `again` where a read before them is stale, so the
// shell asks the server rather than its cache.
export interface Reads {
  resolve(kind: string, id: string): PromiseLike<Resolved>
  choices(kind: string, again: boolean): PromiseLike<{ ref: string; label: string }[]>
}

// Core's embed socket for a page's bodies: the plugs the feats offer, by
// kind; the Refs the server resolved with the page, by `<kind>/<id>`, so
// what it renders is whole; and in the browser, a Ref picked since, read
// once, when a block first asks, and a kind's picker's records, read when
// a picker first asks and again when one opens with them stale
// (`listing`), so a picker opened later finds records made since.
export class EmbedState implements Embedding {
  readonly #plugs: () => Record<string, EmbedPlug>
  readonly #given: () => Record<string, Resolved>
  readonly #reads: Reads
  readonly #now: () => number
  readonly #browser: boolean
  readonly #read = new SvelteMap<string, Resolved>()
  readonly #choices = new SvelteMap<string, { ref: string; label: string }[]>()
  readonly #asked = new Set<string>()
  readonly #listed = new Map<string, Listed>()

  // `now` and `browser` are its clock and whether it reads at all, which
  // the server, rendering, never does; a test sets both.
  constructor(
    plugs: () => Record<string, EmbedPlug>,
    given: () => Record<string, Resolved>,
    reads: Reads,
    now: () => number = Date.now,
    browser: boolean = typeof window !== 'undefined',
  ) {
    this.#plugs = plugs
    this.#given = given
    this.#reads = reads
    this.#now = now
    this.#browser = browser
  }

  get offered(): { kind: string; label: string }[] {
    return Object.entries(this.#plugs()).map(([kind, p]) => ({ kind, label: p.label }))
  }

  plug(kind: string): EmbedPlug | undefined {
    return this.#plugs()[kind]
  }

  resolve(kind: string, id: string): Resolved | undefined {
    const ref = `${kind}/${id}`
    const given = this.#given()[ref]
    if (given) {
      return given
    }
    if (this.#browser && !this.#asked.has(ref)) {
      this.#asked.add(ref)
      this.#reads.resolve(kind, id).then(
        (r) => this.#read.set(ref, r),
        () => this.#read.set(ref, { restricted: true }),
      )
    }
    return this.#read.get(ref)
  }

  choices(kind: string): { ref: string; label: string }[] {
    this.#list(kind)
    return this.#choices.get(kind) ?? []
  }

  // A picker opening: its records read again where stale, since time
  // passing alone wakes nothing that reads them.
  opened(kind: string): void {
    this.#list(kind)
  }

  #list(kind: string): void {
    const how = listing(this.#listed.get(kind), this.#now())
    if (!this.#browser || !how) {
      return
    }
    this.#listed.set(kind, 'reading')
    this.#reads.choices(kind, how === 'again').then(
      (c) => {
        this.#listed.set(kind, { at: this.#now(), ok: true })
        this.#choices.set(kind, c)
      },
      () => {
        // Kept as they were, and asked again once `retry` has passed: a
        // fresh list wakes an open picker, which then reads again.
        this.#listed.set(kind, { at: this.#now(), ok: false })
        this.#choices.set(kind, this.#choices.get(kind) ?? [])
        setTimeout(() => this.#choices.set(kind, [...(this.#choices.get(kind) ?? [])]), retry + 1)
      },
    )
  }
}
