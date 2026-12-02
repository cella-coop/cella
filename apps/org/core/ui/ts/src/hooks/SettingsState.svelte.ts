import { direct, posted, proposal, saving, type Decider, type Proposal, type Setting } from '../models/settings.ts'
import { BUSY } from '../models/intent.ts'
import { lost, took, type Answer } from '../post.ts'

// The flight a setting's save goes in: a setting posting alone flies
// alone, the rest of a write together.
const flightOf = (s: Setting): string => (s.post ? `${s.write}:${s.name}` : s.write!)

// Why a save after one lost on the way is not sent, as a lost one says.
const unknown = (): string => {
  const a = lost()
  return ('done' in a && a.done?.reason) || 'reload the page before saving again'
}
import type { Route, WriteState } from './WriteState.svelte.ts'
import type { BasketState } from './BasketState.svelte.ts'

// How a setting's last commit went, as the mark beside it says it: its
// write under way, saved, proposed as a motion, put among the changes to
// propose, or not saved and why.
export interface Mark {
  state: 'saving' | 'saved' | 'proposed' | 'gathered' | 'refused'
  reason?: string
}

// How long a setting says it was saved or proposed.
const brief = 2500

// A settings form while it is read and changed: what was typed in each
// field, by name, the rest showing the value in force, so a field saved
// follows the page's data; how each setting's last commit went; and the
// motion offered for a change no write of the reader's makes, in its
// dialog while it is open. A setting commits as its field does: the
// reader's own write saves it, one write in flight each, a change made
// meanwhile sent once it settles; a motion's change opens the dialog.
export class SettingsState {
  typed = $state<Record<string, string>>({})
  marks = $state<Record<string, Mark>>({})
  // The settings whose save is under way, which each draws pending only
  // past 100 ms, by the kit's `pending`.
  sending = $state<Record<string, true>>({})
  offered = $state<Proposal | null>(null)
  // The dialog offering the motion, whether its proposal is posting, and
  // why it was not proposed, as its refusal says.
  dialog: HTMLDialogElement | undefined = $state()
  proposing = $state(false)
  problem = $state<string | null>(null)
  readonly #settings: () => Setting[]
  readonly #decider: () => Decider | null
  readonly #writes: WriteState
  readonly #basket: BasketState | null
  readonly #where: () => string | undefined
  // The writes in flight, those committed again while in flight, and the
  // marks about to fade, by setting.
  readonly #flying = new Set<string>()
  readonly #again = new Set<string>()
  readonly #fading = new Map<string, ReturnType<typeof setTimeout>>()
  // The flights a save was lost on, which may yet commit.
  readonly #unsure = new Set<string>()

  // `basket`, the changes to propose a settings page gathers; where there
  // are none, as on a record's page, a motion's change opens its dialog.
  constructor(settings: () => Setting[], decider: () => Decider | null, writes: WriteState, basket: BasketState | null = null, where: () => string | undefined = () => undefined) {
    this.#settings = settings
    this.#decider = decider
    this.#writes = writes
    this.#basket = basket
    this.#where = where
  }

  get decider(): Decider | null {
    return this.#decider()
  }

  // The change to a setting waiting among the changes to propose, if any.
  waiting(s: Setting) {
    return this.#basket?.waiting(s.name) ?? null
  }

  // What a setting's field shows: what was typed, else the change waiting
  // to be proposed, else the value in force.
  value(s: Setting): string {
    return this.typed[s.name] ?? this.waiting(s)?.value ?? s.value
  }

  type(s: Setting, value: string) {
    this.typed[s.name] = value
    if (this.marks[s.name]?.state !== 'saving') {
      this.#mark(s.name, null)
    }
  }

  // Whether a setting's field differs from what it showed: the change
  // waiting to be proposed, else its value in force.
  changed(s: Setting): boolean {
    return s.name in this.typed && this.typed[s.name] !== (this.waiting(s)?.value ?? s.value)
  }

  // A setting's edit committed: saved by the reader's write, or, where
  // only a motion changes it, put among the changes to propose to the
  // circle that decides it, or, on a page that gathers none, offered as a
  // motion at once; nothing where it is unchanged.
  commit(s: Setting) {
    // Back to the value in force while a save of it flies is a change all
    // the same: it waits to be sent once that save answers.
    if (!this.changed(s) && !(direct(s) && this.#flying.has(flightOf(s)))) {
      return
    }
    if (direct(s)) {
      void this.#save(s)
      return
    }
    if (this.#basket) {
      this.#gather(s, this.#basket)
      return
    }
    this.#offer(s)
  }

  // Puts a setting's change in the basket of the circle that decides it,
  // or takes it out where it is back to the value in force; with no
  // motion to make it, it is not saved.
  #gather(s: Setting, basket: BasketState) {
    const value = this.typed[s.name]
    const decider = this.#decider()
    const p = proposal(s, value, decider)
    if (!p || !decider) {
      this.#mark(s.name, { state: 'refused', reason: s.refused ?? 'nothing you may write changes it' })
      return
    }
    const label = (v: string) => s.options?.find((o) => o.value === v)?.label ?? v
    basket.put(decider, {
      field: s.name,
      label: s.label,
      where: this.#where(),
      was: s.value,
      value,
      title: p.title,
      shape: s.choices ? 'arrangement' : 'value',
      ...(s.options ? { shown: { was: label(s.value), value: label(value) } } : {}),
    })
    delete this.typed[s.name]
    this.#mark(s.name, value === s.value ? null : { state: 'gathered' })
  }

  // A typed edit taken back: the field shows the value in force again.
  revert(s: Setting) {
    delete this.typed[s.name]
    if (this.marks[s.name]?.state !== 'saving') {
      this.#mark(s.name, null)
    }
  }

  // Posts a setting's write with the fields it saves that changed, as
  // typed, unless the write is in flight, which sends it again once it
  // settles. A field whose value stood, or was refused or failed, is the
  // page's again, the value in force, a refusal saying why; one typed
  // since keeps what was typed. The save goes to the record the page was
  // on when it was made (`route`, `at`), however long it waits.
  async #save(s: Setting, route: Route = this.#writes.route.pin(), at: string = location.pathname) {
    const write = s.write!
    const flight = flightOf(s)
    // The settings this flight saves, by name, on the page as it is now.
    const mine = this.#settings()
      .filter((o) => o.write && flightOf(o) === flight)
      .map((o) => o.name)
    if (this.#flying.has(flight)) {
      this.#again.add(flight)
      return
    }
    const changed = saving(this.#settings(), s, (o) => this.value(o))
    const values = Object.fromEntries(changed.map((o) => [o.name, this.value(o)]))
    const sent = posted(this.#settings(), s, (o) => this.value(o))
    if (!changed.length) {
      return
    }
    // A save lost on the way may still commit: none of its write is sent
    // again until the page is loaded again, lest it be overwritten.
    if (this.#unsure.has(flight)) {
      for (const o of changed) {
        delete this.typed[o.name]
        this.#mark(o.name, { state: 'refused', reason: unknown() })
      }
      return
    }
    this.#flying.add(flight)
    for (const o of changed) {
      this.sending[o.name] = true
    }
    // The field shows what was typed at once, and says it is saving only
    // past 100 ms, so a quick save never flashes.
    const late = setTimeout(() => {
      for (const o of changed) {
        this.#mark(o.name, { state: 'saving' })
      }
    }, BUSY)
    let answer: Answer | null = null
    try {
      answer = await this.#writes.shown(this.#writes.send(write, Object.entries(sent), undefined, undefined, route))
    } finally {
      clearTimeout(late)
      this.#flying.delete(flight)
      for (const o of changed) {
        delete this.sending[o.name]
      }
      const stood = !!answer && took(answer)
      const reason = answer && 'done' in answer ? answer.done?.reason : undefined
      const unsure = !!answer && 'done' in answer && answer.done?.state === 'unknown'
      if (unsure) {
        this.#unsure.add(flight)
      }
      // A save lost on the way keeps saying so, whatever was typed since.
      for (const o of changed) {
        const same = this.typed[o.name] === values[o.name]
        if (same || unsure) {
          delete this.typed[o.name]
        }
        this.#mark(o.name, !same && !unsure ? null : stood ? { state: 'saved' } : { state: 'refused', reason: reason ?? 'it was not saved' })
      }
    }
    // Edits made while it flew are sent next, to the record they were made
    // on; where the page has moved on since, they are dropped, its fields
    // the page's again, never sent to the record now open. After a save
    // lost on the way, they are refused as it is.
    if (this.#again.delete(flight)) {
      if (location.pathname === at) {
        await this.#save(s, route, at)
      } else {
        for (const name of mine) {
          delete this.typed[name]
          delete this.marks[name]
        }
      }
    }
  }

  // Opens the dialog proposing the motion that makes a setting's change,
  // unless one is open; with none to propose, the change is not saved.
  #offer(s: Setting) {
    if (this.offered) {
      return
    }
    const p = proposal(s, this.typed[s.name], this.#decider())
    if (!p) {
      this.#mark(s.name, { state: 'refused', reason: s.refused ?? 'nothing you may write changes it' })
      return
    }
    this.offered = p
    this.problem = null
    this.dialog?.showModal()
  }

  #mark(name: string, mark: Mark | null) {
    clearTimeout(this.#fading.get(name))
    this.#fading.delete(name)
    if (!mark) {
      delete this.marks[name]
      return
    }
    this.marks[name] = mark
    if (mark.state === 'saved' || mark.state === 'proposed' || mark.state === 'gathered') {
      this.#fading.set(
        name,
        setTimeout(() => {
          this.#fading.delete(name)
          delete this.marks[name]
        }, brief),
      )
    }
  }

  // Starts posting the proposal, or says it is under way.
  propose(): boolean {
    if (this.proposing) {
      return false
    }
    this.proposing = true
    return true
  }

  // The proposal answered: proposed, the dialog closes and the field
  // shows the value in force again, the change now the motion's to make;
  // refused, the dialog says why and stays open.
  answered(proposed: boolean, reason?: string) {
    this.proposing = false
    if (!proposed) {
      this.problem = reason ?? 'the motion was not proposed'
      return
    }
    if (this.offered) {
      this.#mark(this.offered.field, { state: 'proposed' })
    }
    this.close()
  }

  // Closes the dialog, its field showing the value in force at once, not
  // after the dialog's close event.
  close() {
    this.#dismiss()
    this.dialog?.close()
  }

  // The dialog's close event, by Escape as by `close`. The browser may
  // fire it after the dialog opened again for the next change, which it
  // leaves be.
  closed() {
    if (!this.dialog?.open) {
      this.#dismiss()
    }
  }

  // The dialog closed, by Cancel, Escape, a click outside it or a
  // proposal made: the field shows the value in force again.
  #dismiss() {
    if (this.offered) {
      delete this.typed[this.offered.field]
    }
    this.offered = null
    this.problem = null
  }
}
