import type { Jump } from '../models/view.ts'

// What the command menu searches, read by the shell's query of every
// collection's index.
export type Search = () => Promise<Jump[]>

// The command menu: what is typed, the items it searches and the one the
// keyboard is on. The collections and the items the shell already knows,
// the people by name, are searched at once; every collection's index is
// read once, as the pointer or the focus reaches the trigger or on the
// first open, never in the background, since a read renews a demo's
// lease; while it is read the menu says it is searching rather than that
// nothing matches.
export class CommandState {
  query = $state('')
  items: Jump[] = $state.raw([])
  loading = $state(false)
  active = $state(0)
  dialog: HTMLDialogElement | undefined = $state()

  readonly #collections: () => Jump[]
  readonly #known: () => Jump[]
  readonly #source: () => Search
  #loaded = false

  constructor(collections: () => Jump[], source: () => Search, known: () => Jump[] = () => []) {
    this.#collections = collections
    this.#source = source
    this.#known = known
  }

  shown = $derived.by(() => {
    const q = this.query.trim().toLowerCase()
    const collections = this.#collections()
    if (!q) {
      return collections
    }
    // An item the index reads wins over the same one known before it.
    const read = new Set(this.items.map((i) => i.href))
    const all = [...collections, ...this.#known().filter((i) => !read.has(i.href)), ...this.items]
    return all.filter((i) => `${i.title} ${i.sub ?? ''} ${i.kind}`.toLowerCase().includes(q)).slice(0, 40)
  })

  // Reads every collection's index, once; a failed read is tried again
  // on the next.
  async load() {
    if (this.#loaded) {
      return
    }
    this.#loaded = true
    this.loading = true
    try {
      this.items = await this.#source()()
    } catch {
      this.#loaded = false
    } finally {
      this.loading = false
    }
  }

  open() {
    this.query = ''
    this.active = 0
    this.dialog?.showModal()
    this.load()
  }

  close() {
    this.dialog?.close()
  }

  toggle() {
    if (this.dialog?.open) {
      this.close()
    } else {
      this.open()
    }
  }

  move(by: number) {
    this.active = Math.max(0, Math.min(this.active + by, this.shown.length - 1))
  }

  typed() {
    this.active = 0
  }
}
