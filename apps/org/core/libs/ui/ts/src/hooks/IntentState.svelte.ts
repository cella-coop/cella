import { Intent, busy, moving, type Phase, type Shown } from '../models/intent.ts'

// Whether the reader prefers reduced motion, so no pending state moves.
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// One element's writes as the reader sees them: the intended value at
// once, pending (`busy`, as `aria-busy` says it) only past 100 ms and
// `moving` only past 400 ms, and why the last write did not stand. Made
// with the value the page read; the kit's write path, `WriteState`'s
// `intend`, starts and settles each write.
export class IntentState<T> {
  shown: Shown<T>
  readonly intent: Intent<T>

  constructor(confirmed: T) {
    this.intent = new Intent(confirmed, (s) => (this.shown = s), still)
    this.shown = $state.raw(this.intent.shown)
  }

  get value(): T {
    return this.shown.value
  }

  get phase(): Phase {
    return this.shown.phase
  }

  // Whether a write is under way, however young.
  get writing(): boolean {
    return this.shown.phase !== 'idle'
  }

  get busy(): boolean {
    return busy(this.shown.phase)
  }

  get moving(): boolean {
    return moving(this.shown.phase)
  }

  get reason(): string | null {
    return this.shown.reason
  }
}
