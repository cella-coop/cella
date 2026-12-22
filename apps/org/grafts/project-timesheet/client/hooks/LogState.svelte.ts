import { offering, sittingOn, type Sat } from '@cella/org-circle/models'
import type { Time } from '../../shared/models/booking.ts'

// The Time form's day, today until the member picks another, and the
// circles it offers for it: those they sat in that day, the project's
// first where they sat in it, read from the seats `time` answers with no
// request of its own.
export class LogState {
  day = $state('')
  readonly #time: () => Time

  constructor(time: () => Time) {
    this.#time = time
    this.day = time().today
  }

  circles = $derived.by((): Sat[] => offering(sittingOn(this.#time().seats, this.day || this.#time().today), this.#time().circle))
}
