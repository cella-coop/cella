import { untrack } from 'svelte'

// What a collection's Filter offers and its View panel groups by, read
// apart from its rows, once either opens (`ask`): the values of each
// field the page's read does not answer in full, over the rows the view's
// other conditions keep. `values` are the page's own with them merged
// over, those last read while the next are on their way, so an open
// popover keeps what it lists. Each read of the page, `base`, makes them
// stale; once asked for, every next read asks again, so what an open
// Filter or panel lists follows the rows.
export class OffersState {
  // The last offers read, raw, so the read they are of stays itself.
  #got = $state.raw<{ of: object; values: Record<string, string[]> } | null>(null)
  #asking: object | null = null
  #wanted = false
  readonly #base: () => Record<string, string[]>
  readonly #ask: () => (() => PromiseLike<Record<string, string[]>>) | undefined

  constructor(base: () => Record<string, string[]>, ask: () => (() => PromiseLike<Record<string, string[]>>) | undefined) {
    this.#base = base
    this.#ask = ask
  }

  get values(): Record<string, string[]> {
    const got = this.#got
    return got ? { ...this.#base(), ...got.values } : this.#base()
  }

  // Whether the offers have been read, of this read or one before; a page
  // with no one to ask has none to wait for.
  get ready() {
    return this.#got !== null || this.#ask() === undefined
  }

  // Reads the offers of the page's read, unless they are read or on their
  // way; `again` only where they were asked for before, as a Filter or a
  // panel already open hears the page read again.
  open(again = false) {
    untrack(() => void this.#read(again))
  }

  async #read(again: boolean) {
    const base = this.#base()
    const ask = this.#ask()
    if (!ask || (again && !this.#wanted) || this.#got?.of === base || this.#asking === base) {
      return
    }
    this.#wanted = true
    this.#asking = base
    try {
      const values = await ask()
      if (this.#asking === base) {
        this.#got = { of: base, values }
      }
    } catch {
      // A read that failed leaves the last offers; the next opening asks again.
    } finally {
      if (this.#asking === base) {
        this.#asking = null
      }
    }
  }
}
