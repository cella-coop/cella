import type { Choice } from '../../shared/models/ballot.ts'

type Option = Choice['options'][number]

// A ballot being marked on a choice's Vote panel: a ranking's order, as
// the reader drags it, starting from their latest ballot's; and the
// votes a quadratic ballot gives, with the voice credits they spend.
export class BallotState {
  readonly #choice: () => Choice | null
  order = $state<string[]>([])
  votes = $state<Record<string, string>>({})

  constructor(choice: () => Choice | null) {
    this.#choice = choice
    const c = choice()
    const mine = c?.mine ?? {}
    const unranked = 1000
    this.order = (c?.options ?? []).map((o) => o.option).sort((a, b) => (mine[a] ?? unranked) - (mine[b] ?? unranked))
    this.votes = Object.fromEntries((c?.options ?? []).map((o) => [o.option, String(mine[o.option] ?? '')]))
  }

  ranked = $derived.by((): Option[] => {
    const byName = new Map((this.#choice()?.options ?? []).map((o) => [o.option, o]))
    return this.order.map((o) => byName.get(o)).filter((o): o is Option => !!o)
  })

  spent = $derived(Object.values(this.votes).reduce((sum, v) => sum + (Number(v) || 0) ** 2, 0))

  move = (from: number, to: number): void => {
    const next = [...this.order]
    const [o] = next.splice(from, 1)
    next.splice(to, 0, o)
    this.order = next
  }
}
