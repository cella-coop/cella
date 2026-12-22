import { onMount } from 'svelte'
import type { Outcome } from '../models/outcome.ts'
import { written } from '../models/intent.ts'
import { lost, post, skipped, took, type Answer } from '../post.ts'
import { reconcile, watch } from './drafts.svelte.ts'
import type { IntentState } from './IntentState.svelte.ts'

// A remote command's call, whose answer may carry the queries it asks
// refreshed (`updates`), as SvelteKit's are.
type Updating<T> = Promise<T> & { updates(...queries: unknown[]): Promise<T> }

// A `write` form's instance as SvelteKit's remote `form` makes it, as
// much of it as a form uses: its action, and its submit handed to the
// form's own handler, with the answer it gave.
export interface Submitting {
  submit(): Updating<boolean>
  readonly result: unknown
  readonly element: HTMLFormElement
}

export interface WriteForm {
  readonly action: string
  enhance(handle: (f: Submitting) => Promise<void>): object
}

// How a page's writes reach the server, which the route that mounts the
// page names: its `write` form for each write, an instance a form, its
// `send` command for a write its script posts, the shell's `prove`, the
// queries the page reads that a write may change, and how the page reads
// again, its shell's counts and theme after a write that took or reached a verdict
// (`after`) and all of it after a write the server refused before any
// signature (`again`), so what a drop moved goes back.
export interface Route {
  form(write: string, n: string): WriteForm
  // The write's item, and its collection where it is not the page's.
  send(write: string, fields: [string, string][], id?: string, collection?: string): Updating<Answer>
  prove(run: string, proof: string): Updating<Answer>
  touched: unknown[]
  after(): Promise<void>
  again(): Promise<void>
  // This route held to the record and page it is on now, so a write made
  // here that waits goes here, wherever the page has moved since.
  pin(): Route
}

// A page's writes while it is open, and the last outcome, which the shell
// shows: each write signed as `post` signs it, its proof posted back with
// the page's queries asked for, so the outcome comes back with them in
// one flight; the shell's own counts are read again after a write that
// took or reached a verdict, as the route says.
// Why a write did not stand, as its outcome says.
const reason = (a: Answer): string => ('done' in a ? a.done?.reason : undefined) || 'the change was not made'

export class WriteState {
  done = $state<Outcome | null>(null)
  #route: (() => Route) | null = null
  // Who this browser is signed in as, and the demo copy it is on, if any:
  // its join code, fresh on every copy and on every reset of one, empty
  // outside a demo. The root layout names both, by a getter over the one
  // query every page awaits, so a kept draft can be namespaced by them
  // without a slice's own hook asking the server again.
  #actor: () => string = () => ''
  #copy: () => string = () => ''
  // Set the moment another tab answers to someone else, before this tab
  // reloads: from then on this tab is no one, so a body's own leaving
  // (pagehide, visibilitychange) finds its identity changed and posts
  // nothing under the cookie the other tab now holds.
  #lost = false

  // The route the page is on names how its writes are posted.
  serve(route: () => Route) {
    this.#route = route
  }

  // Named by the root layout, once per page: who is signed in, and which
  // demo copy, so every kept draft is namespaced by both and never
  // replays for the wrong person or into a copy a reset has moved past.
  // Reconciles every draft this origin keeps against it at once, and
  // again whenever it changes without a page reload (a session that
  // expired, a device revoked, a direct `/sign-out`, not only the two
  // forms that also clear on the spot): nothing that answered to an
  // earlier identity survives to be replayed under this one. Where
  // another tab of this browser reconciles to a different identity
  // than this one's own, this tab reloads itself rather than try to
  // make every open body and property notice in place: simpler, and
  // the one way that is sure nothing of theirs keeps running under a
  // name this browser no longer answers to here.
  identify(actor: () => string, copy: () => string) {
    this.#actor = actor
    this.#copy = copy
    $effect(() => {
      reconcile(actor(), copy())
    })
    onMount(() =>
      watch((identity) => {
        if (identity !== `${actor()}|${copy()}`) {
          this.#lost = true
          location.reload()
        }
      }),
    )
  }

  get actor(): string {
    return this.#lost ? '' : this.#actor()
  }

  get copy(): string {
    return this.#lost ? '' : this.#copy()
  }

  get route(): Route {
    if (!this.#route) {
      throw new Error('no route names how this page writes')
    }
    return this.#route()
  }

  // Signs and posts a write whose first post is `start`, through the route
  // the page is on as it leaves, pinned to that record, so a retry or a
  // proof never follows the page elsewhere; or `r`, the one it was on when
  // the write was made. One `withdrawn` takes back before it leaves is
  // never sent (`post`).
  async post(start: () => Promise<Answer>, r: Route = this.route.pin(), withdrawn?: () => boolean): Promise<Answer> {
    const answer = await post(start, (run, proof) => r.prove(run, proof).updates(...r.touched), withdrawn)
    if (took(answer) || ('done' in answer && answer.done && ['refused', 'pending'].includes(answer.done.state))) {
      await r.after()
    }
    return answer
  }

  // A write the page's script posts, as a drop does; one the server
  // answers before any signature changed nothing, but the page reads
  // again so what it moved goes back.
  async send(write: string, fields: [string, string][], id?: string, collection?: string, r: Route = this.route.pin()): Promise<Answer> {
    let first = true
    const answer = await this.post(async () => {
      const a = await r.send(write, fields, id, collection).updates()
      first = first && !('sign' in a)
      return a
    }, r)
    if (first && !took(answer)) {
      await r.again()
    }
    return answer
  }

  // A write's answer, shown: one that never came is unknown.
  async shown(posting: Promise<Answer>): Promise<Answer> {
    const answer = await posting.catch(lost)
    if ('done' in answer && answer.done) {
      this.done = answer.done
    }
    return answer
  }

  // A write of `value` to the element `intent` holds, posted by `posting`
  // (a `send` or a `post` of this page): the element shows the value at
  // once and is pending only past 100 ms; once the answer comes it stands,
  // or the element returns to the value last confirmed and says why. The
  // element posts one write at a time (`written`): a newer write made
  // while one is under way waits, superseding any waiting before it, which
  // is never posted; the answer to a write superseded in flight is
  // ignored, its outcome never shown.
  async intend<T>(intent: IntentState<T>, value: T, posting: () => Promise<Answer>): Promise<{ answer: Answer; current: boolean }> {
    const unsure = (a: Answer) => 'done' in a && a.done?.state === 'unknown'
    const { answer, current } = await written(intent.intent, value, posting, (a) => (took(a) ? null : reason(a)), lost, skipped, unsure)
    if (current && 'done' in answer && answer.done) {
      this.done = answer.done
    }
    return { answer, current }
  }

  dismiss() {
    this.done = null
  }
}
