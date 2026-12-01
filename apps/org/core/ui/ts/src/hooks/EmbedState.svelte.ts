import { SvelteMap } from 'svelte/reactivity'
import type { Embedding, EmbedPlug, Resolved } from '../models/view.ts'

// How the web shell reads what the socket draws, as the reader: a Ref
// resolved through its collection's read of one item, and the records a
// kind's picker offers.
export interface Reads {
  resolve(kind: string, id: string): PromiseLike<Resolved>
  choices(kind: string): PromiseLike<{ ref: string; label: string }[]>
}

// Core's embed socket for a page's bodies: the plugs the feats offer, by
// kind; the Refs the server resolved with the page, by `<kind>/<id>`, so
// what it renders is whole; and in the browser, a Ref picked since, read
// once, when a block first asks, and a kind's picker's records, read when
// a picker asks and its last read is older than `fresh`, or than `retry`
// where it failed, so a picker opened later finds records made since.
const fresh = 10_000
const retry = 3_000

export class EmbedState implements Embedding {
  readonly #plugs: () => Record<string, EmbedPlug>
  readonly #given: () => Record<string, Resolved>
  readonly #reads: Reads
  readonly #read = new SvelteMap<string, Resolved>()
  readonly #choices = new SvelteMap<string, { ref: string; label: string }[]>()
  readonly #asked = new Set<string>()
  readonly #listed = new Map<string, { at: number; ok: boolean } | 'reading'>()

  constructor(plugs: () => Record<string, EmbedPlug>, given: () => Record<string, Resolved>, reads: Reads) {
    this.#plugs = plugs
    this.#given = given
    this.#reads = reads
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
    if (typeof window !== 'undefined' && !this.#asked.has(ref)) {
      this.#asked.add(ref)
      this.#reads.resolve(kind, id).then(
        (r) => this.#read.set(ref, r),
        () => this.#read.set(ref, { restricted: true }),
      )
    }
    return this.#read.get(ref)
  }

  choices(kind: string): { ref: string; label: string }[] {
    const last = this.#listed.get(kind)
    const stale = last === undefined || (last !== 'reading' && Date.now() - last.at > (last.ok ? fresh : retry))
    if (typeof window !== 'undefined' && stale) {
      this.#listed.set(kind, 'reading')
      this.#reads.choices(kind).then(
        (c) => {
          this.#listed.set(kind, { at: Date.now(), ok: true })
          this.#choices.set(kind, c)
        },
        () => {
          // Kept as they were, and asked again once `retry` has passed: a
          // fresh list wakes an open picker, which then reads again.
          this.#listed.set(kind, { at: Date.now(), ok: false })
          this.#choices.set(kind, this.#choices.get(kind) ?? [])
          setTimeout(() => this.#choices.set(kind, [...(this.#choices.get(kind) ?? [])]), retry + 1)
        },
      )
    }
    return this.#choices.get(kind) ?? []
  }
}
