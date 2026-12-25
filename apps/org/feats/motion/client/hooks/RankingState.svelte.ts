import type { Detail } from '../../shared/models/motion.ts'

// A row of a ranked ballot as the Vote panel drags it: an option by its
// number, or none of these, `none`, and its line.
export interface Ranked {
  id: string
  text: string
}

// A ranked ballot being ordered on a motion's Vote panel: the options and
// none of these in the reader's order, as they drag it, starting from
// their latest ballot's, or else the options as offered with none of
// these last.
export class RankingState {
  readonly #motion: () => Detail
  order = $state<string[]>([])

  constructor(motion: () => Detail) {
    this.#motion = motion
    const d = motion()
    const mine = d.ranks ?? {}
    const offered = [...d.options.map((o) => String(o.n)), 'none']
    const unranked = offered.length + 1
    this.order = offered
      .map((k, i) => ({ k, at: mine[k] ?? unranked + i }))
      .sort((a, b) => a.at - b.at)
      .map((x) => x.k)
  }

  ranked = $derived.by((): Ranked[] => {
    const lines = new Map(this.#motion().options.map((o) => [String(o.n), `Option ${o.n}: ${o.text}`]))
    return this.order.map((k) => ({ id: k, text: k === 'none' ? 'None of these' : (lines.get(k) ?? `Option ${k}`) }))
  })

  move = (from: number, to: number): void => {
    const next = [...this.order]
    const [k] = next.splice(from, 1)
    next.splice(to, 0, k)
    this.order = next
  }
}
