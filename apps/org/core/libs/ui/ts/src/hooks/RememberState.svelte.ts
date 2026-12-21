import type { Person } from '../models/view.ts'
import { remember } from './kept.svelte.ts'

// A circle as the shell's selector reads it, whether the actor sits in
// it and whether it is the assembly, which this hook leaves out.
type Sat = { name: string; sits: boolean; assembly?: boolean }

// Signed in, remembers the actor's name and the circles they sit in on
// every device of theirs this browser keeps, the assembly left out, so a
// later sign-out shows them on the sign-in page without asking the
// server again (`remember`, `kept.svelte.ts`). Each write waits for the
// one before it, so an older read never lands over a newer one.
export class RememberState {
  #writing: Promise<void> = Promise.resolve()

  constructor(scope: () => string, actor: () => Person | null, circles: () => Sat[]) {
    $effect(() => {
      const who = actor()
      if (who) {
        const at = scope()
        const sits = circles()
          .filter((c) => c.sits && !c.assembly)
          .map((c) => c.name)
        // A write that fails leaves the sign-in page naming what it named
        // before, and the next one still runs.
        this.#writing = this.#writing.then(() => remember(at, who.address, who.name, sits)).catch(() => {})
      }
    })
  }

  // Settles once every write begun so far has ended, as a sign-out waits
  // for before it leaves.
  written(): Promise<void> {
    return this.#writing
  }
}
