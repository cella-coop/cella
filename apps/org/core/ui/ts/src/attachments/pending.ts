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
