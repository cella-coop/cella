import type { Attachment } from 'svelte/attachments'
import { BUSY, MOTION, timers, type Clock } from '../models/intent.ts'

// Whether the reader prefers reduced motion, so no pending state moves.
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// An element's pending state, as immediate intent paces it: while `on`, it
// is `aria-busy` only past 100 ms, so a quick write never flashes, and it
// moves (`data-moving`, which its style animates) only past 400 ms, never
// where the reader prefers reduced motion. It blocks nothing: the element
// keeps its focus and takes the next press, which its write path judges.
export const pending =
  (on: boolean, clock: Clock = timers): Attachment<Element> =>
  (el) => {
    if (!on) {
      return
    }
    const late = [
      clock.set(() => el.setAttribute('aria-busy', 'true'), BUSY),
      clock.set(() => {
        if (!still()) {
          el.setAttribute('data-moving', '')
        }
      }, MOTION),
    ]
    return () => {
      for (const t of late) {
        clock.clear(t)
      }
      el.removeAttribute('aria-busy')
      el.removeAttribute('data-moving')
    }
  }

// What a status element says of a record drawn as its write predicts
// (`unconfirmed`), to a screen reader: "Saving…" once it has stood so
// past 100 ms, as a pending write is shown, and "Saved" once it is read
// back, where its writes stood; where one did not, nothing, since its
// form's mark says why. A quick write, read back within 100 ms, says
// nothing.
export const saying =
  (unconfirmed: boolean, stood: boolean, clock: Clock = timers): Attachment<Element> =>
  (el) => {
    if (!unconfirmed) {
      if (el.textContent === 'Saving…') {
        el.textContent = stood ? 'Saved' : ''
      }
      return
    }
    const late = clock.set(() => (el.textContent = 'Saving…'), BUSY)
    return () => clock.clear(late)
  }
