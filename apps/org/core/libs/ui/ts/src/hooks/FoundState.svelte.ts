import { browser } from '$app/env'
import { fixture } from '@cella/org-sign'
import { keep } from './kept.svelte.ts'
import { took } from '../post.ts'
import type { WriteState } from './WriteState.svelte.ts'

// One action of a template, as its motion carries it.
export interface Act {
  kind: string
  args: Record<string, unknown>
}

// A template as the founding page shows it, or why the generator makes
// none of the parameters chosen.
export type Generated = { template: { name: string; hash: string; actions: Act[] } } | { refused: { reason: string; fix: string } }

// What the founding page offers: each form cella offers by its id and
// name with the kinds its law admits, the sizes and the books values.
export interface Offered {
  forms: { id: string; name: string; kinds: string[] }[]
  sizes: string[]
  books: string[]
}

// A founder as the page names them: their name, the address they sign
// with, and the label of the device they sign from.
export interface Founder {
  name: string
  address: string
  label: string
}

// The founding while the founders choose it: the template's parameters,
// its actions as the generator makes them, those struck and the wordings
// edited, each by its place from 1, and the founders; founding posts the
// founders' terms by the page's write, signed by the first founder's
// device, its TEST-ONLY key derived here from their address and label and
// kept as this browser's own, as the dev sign-in keeps one; founded, the
// new coop's Inbox, loaded afresh under the first founder's session.
// Until this browser runs the page's script, its button does nothing, so
// the page the server sends reads as busy and a click waits for it.
export class FoundState {
  form = $state('')
  kind = $state('')
  size = $state('')
  books = $state('')
  founders = $state<Founder[]>([
    { name: 'Inès Laurent', address: 'ines@new.example', label: 'laptop' },
    { name: 'Théo Garnier', address: 'theo@new.example', label: 'laptop' },
  ])
  generated = $state<Generated | null>(null)
  struck = $state<number[]>([])
  edited = $state<Record<number, string>>({})
  // The action whose wording is open for editing, by its place, or none.
  editing = $state<number | null>(null)
  busy = $state(!browser)
  problem = $state<string | null>(null)

  constructor(
    readonly scope: () => string,
    readonly offered: () => Offered,
    readonly load: (p: { form: string; kind: string; size: string; books: string }) => Promise<Generated>,
    readonly writes: WriteState,
  ) {
    const o = offered()
    this.form = o.forms[0]?.id ?? ''
    this.kind = o.forms[0]?.kinds[0] ?? ''
    this.size = o.sizes[0] ?? ''
    this.books = o.books[0] ?? ''
    if (browser) {
      void this.generate()
    }
  }

  get kinds(): string[] {
    return this.offered().forms.find((f) => f.id === this.form)?.kinds ?? []
  }

  get actions(): Act[] {
    return this.generated && 'template' in this.generated ? this.generated.template.actions : []
  }

  // Each parameter chosen generates the template again, and clears what
  // the founders struck or edited of the one before.
  async choose(key: 'form' | 'kind' | 'size' | 'books', value: string) {
    this[key] = value
    if (key === 'form' && !this.kinds.includes(this.kind)) {
      this.kind = this.kinds[0] ?? ''
    }
    await this.generate()
  }

  async generate() {
    this.struck = []
    this.edited = {}
    this.editing = null
    this.generated = await this.load({ form: this.form, kind: this.kind, size: this.size, books: this.books })
  }

  kept(n: number): boolean {
    return !this.struck.includes(n)
  }

  keep(n: number, on: boolean) {
    this.struck = on ? this.struck.filter((s) => s !== n) : [...this.struck, n]
  }

  // The wording action `n` carries, as the founders edited it or as the
  // template words it.
  wording(n: number): string {
    return this.edited[n] ?? String(this.actions[n - 1]?.args.wording ?? '')
  }

  edit(n: number, wording: string) {
    this.edited = { ...this.edited, [n]: wording }
  }

  add() {
    this.founders = [...this.founders, { name: '', address: '', label: 'laptop' }]
  }

  remove(i: number) {
    this.founders = this.founders.filter((_, j) => j !== i)
  }

  async found() {
    this.busy = true
    this.problem = null
    try {
      const founders = this.founders.map((f) => ({ name: f.name.trim(), address: f.address.trim(), label: f.label.trim() || 'laptop' }))
      const [first] = founders
      if (!first?.address) {
        this.problem = 'name the founders, each by the address they sign with'
        return
      }
      const original = (n: number) => String(this.actions[n - 1]?.args.wording ?? '')
      const chosen = {
        parameters: { form: this.form, kind: this.kind, size: this.size, books: this.books },
        founders,
        struck: this.struck,
        edited: Object.entries(this.edited)
          .map(([n, wording]) => ({ n: Number(n), wording }))
          .filter((e) => e.wording !== original(e.n)),
      }
      // DEV ONLY: the first founder's TEST-ONLY key, derived here.
      await keep({ ...(await fixture(first.address, first.label)), scope: this.scope(), label: first.label })
      const result = await this.writes.send('found', [['chosen', JSON.stringify(chosen)]])
      if (took(result)) {
        location.assign('/inbox')
        return
      }
      this.problem = ('done' in result ? result.done?.reason : undefined) ?? 'the coop could not be founded'
    } finally {
      this.busy = false
    }
  }
}
