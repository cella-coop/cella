import type { Arg, Choice, Offered } from '../../shared/models/motion.ts'

// The New motion form's choices: the circle it is put in, its options,
// each with a key the form keeps across adding and removing, and the kind
// of action, whose arguments the form then asks for, and the option it
// belongs to. It names no procedure: the motion's requirements fix the
// one it is decided by.
export class NewMotionState {
  circle = $state('')
  author = $state('')
  kind = $state('')
  options: { key: number }[] = $state([])
  #next = 1
  readonly #offered: () => Offered

  constructor(offered: () => Offered) {
    this.#offered = offered
  }

  fields = $derived.by((): Arg[] => this.#offered().kinds.find((k) => k.kind === this.kind)?.fields ?? [])

  // The versions an option may pin, as document-motion offers them, none
  // where it is pruned.
  pins = $derived.by((): Choice[] => {
    const offered = this.#offered().pins
    return [{ value: '', label: 'No document' }, ...(Array.isArray(offered) ? (offered as Choice[]) : [])]
  })

  // The options an action may belong to, by number, and none, the
  // motion's own, while it offers one or none.
  belongs = $derived.by((): Choice[] => [
    ...(this.options.length < 2 ? [{ value: '', label: 'The motion itself' }] : []),
    ...this.options.map((_, i) => ({ value: String(i + 1), label: `Option ${i + 1}` })),
  ])

  add = () => {
    this.options.push({ key: this.#next++ })
  }

  remove = (key: number) => {
    this.options = this.options.filter((o) => o.key !== key)
  }

  // The choices an argument names in the form's `about`, or none, for a
  // text box; where a graft keys them by circle, the chosen circle's.
  choices = (f: Arg): Choice[] | undefined => {
    const named = f.options ? this.#offered()[f.options] : undefined
    const list = named && !Array.isArray(named) && typeof named === 'object' ? (named as Record<string, unknown>)[this.circle] ?? [] : named
    return Array.isArray(list) ? (list as Choice[]) : undefined
  }
}
