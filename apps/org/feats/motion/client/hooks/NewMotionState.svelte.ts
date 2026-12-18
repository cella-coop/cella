import type { Arg, Choice, Offered } from '../../shared/models/motion.ts'

// The New motion form's choices: the circle it is put in and the kind of
// action, whose arguments the form then asks for. It names no procedure:
// the motion's requirements fix the one it is decided by.
export class NewMotionState {
  circle = $state('')
  author = $state('')
  kind = $state('')
  readonly #offered: () => Offered

  constructor(offered: () => Offered) {
    this.#offered = offered
  }

  fields = $derived.by((): Arg[] => this.#offered().kinds.find((k) => k.kind === this.kind)?.fields ?? [])

  // The choices an argument names in the form's `about`, or none, for a
  // text box; where a graft keys them by circle, the chosen circle's.
  choices = (f: Arg): Choice[] | undefined => {
    const named = f.options ? this.#offered()[f.options] : undefined
    const list = named && !Array.isArray(named) && typeof named === 'object' ? (named as Record<string, unknown>)[this.circle] ?? [] : named
    return Array.isArray(list) ? (list as Choice[]) : undefined
  }
}
