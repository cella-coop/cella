import { onMount } from 'svelte'
import { none, type Outcome } from '../models/outcome.ts'
import { written } from '../models/intent.ts'
import { lost, post, skipped, took, unsent, type Answer } from '../post.ts'
import { fresh, keptWrites, peek, reconcile, stash, unstash, watch, writeDraftId, type Draft } from './drafts.svelte.ts'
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
  // The write's item, and its collection where it is not the page's; and
  // the idempotency key a kept write goes with, which its replay repeats.
  send(write: string, fields: [string, string][], id?: string, collection?: string, key?: string): Updating<Answer>
  prove(run: string, proof: string): Updating<Answer>
  touched: unknown[]
  // The queries the page reads that its `send` brings back where asked,
  // as a kept write's replay asks.
  sent?: unknown[]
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

// Whether a write's outcome is known: it stood, it was refused or
// failed, or it was taken back before it left; not one that got no
// answer, which may have been written all the same.
const known = (a: Answer): boolean => took(a) || unsent(a) || ('done' in a && !!a.done && a.done.state !== 'unknown')

// The lock a tab holds while it is open, by its name.
const locked = (tab: string) => `cella:tab:${tab}`

// The lock a tab takes a kept write under, by the write's draft id, and
// holds while it is open.
const taking = (id: string) => `cella:take:${id}`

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
  // How many of the page's writes are under way, sent or waiting: while
  // any is, the page asks before it is left.
  #under = $state(0)
  // This tab's own name, a lock by which it holds while it is open, so
  // no other tab replays a write this one kept while it may still answer
  // it.
  readonly #tab = fresh()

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
    // While a write is under way the page asks before it is left, by the
    // browser's own prompt; a move inside the shell asks nothing, since
    // the write goes on, pinned to the record it was made on. This tab
    // holds its lock while it is open, and a create another tab kept on
    // this page and left in flight is posted again.
    onMount(() => {
      void navigator.locks?.request(locked(this.#tab), () => new Promise<void>(() => {}))
      const leaving = (e: BeforeUnloadEvent) => {
        if (this.underWay && !this.#lost) {
          e.preventDefault()
          e.returnValue = ''
        }
      }
      addEventListener('beforeunload', leaving)
      void this.#replayCreates()
      return () => removeEventListener('beforeunload', leaving)
    })
  }

  // Whether any of the page's writes is under way, sent or waiting.
  get underWay(): boolean {
    return this.#under > 0
  }

  // Counts `run` as under way until it ends.
  async #counted<T>(run: () => Promise<T>): Promise<T> {
    this.#under++
    try {
      return await run()
    } finally {
      this.#under--
    }
  }

  // Keeps the write `write` of `fields` in this browser's drafts as it
  // leaves, under the idempotency key it goes with, `key`, fresh unless
  // given, so a write a closed tab left in flight is posted again as its
  // page mounts (`left`), the server making it once; `settle` drops it once its
  // outcome is known: it stood, it was refused or failed, or it was
  // taken back before it left. One with no answer stays kept. With no
  // one signed in, nothing is kept.
  keep(write: string, fields: [string, string][], how: Pick<Draft, 'path' | 'judge' | 'was' | 'card' | 'label'>, key: string = fresh()): { key: string; settle: (a: Answer) => void } {
    if (!this.actor) {
      return { key, settle: () => {} }
    }
    const id = writeDraftId(this.actor, this.copy, key)
    const { was, ...more } = how
    const token = stash(id, write, fields, was, { ...more, key, tab: this.#tab })
    return {
      key,
      settle: (a) => {
        if (known(a)) {
          unstash(id, token)
        }
      },
    }
  }

  // The writes kept on the page `path` whose replay is judged by
  // `judge`, and that `which` holds this page's to replay, oldest first:
  // kept by who is signed in on this copy, by no tab still open, this one
  // among them. Each is taken by this tab as it is handed out, so no
  // other replays it meanwhile, nor this tab twice; one `which` leaves
  // out is never taken, and stays free for any tab. A browser without
  // locks replays none: it can tell no open tab from a closed one, nor
  // take a write for one tab alone, so it leaves each kept until the day
  // it lasts runs out.
  async left(path: string, judge: NonNullable<Draft['judge']>, which: (d: Draft) => boolean = () => true): Promise<{ id: string; draft: Draft }[]> {
    if (!this.actor || typeof navigator === 'undefined' || !navigator.locks) {
      return []
    }
    const kept = keptWrites(this.actor, this.copy).filter((k) => k.draft.path === path && k.draft.judge === judge && k.draft.tab !== this.#tab && which(k.draft))
    const taken = await Promise.all(kept.map((k) => this.#take(k, navigator.locks)))
    return taken.filter((k) => k !== null)
  }

  // Takes the kept write `k` for this tab, or answers null where it is
  // not this tab's to replay. Its read and its taking run under the
  // write's own lock, which the browser grants one tab at a time and
  // which this tab, once it takes the write, holds while it is open:
  // another tab, or another call of this one, finds the lock held and
  // leaves the write be, however late this tab's storage reaches it. One
  // whose tab is still open, or taken since it was read, its token
  // changed, is left out too.
  async #take(k: { id: string; draft: Draft }, locks: LockManager): Promise<{ id: string; draft: Draft } | null> {
    const claim = (held: string[]) => {
      if (held.includes(locked(k.draft.tab ?? '')) || peek(k.id)?.token !== k.draft.token) {
        return null
      }
      const { write, fields, was, key, path, judge, card, label } = k.draft
      return { id: k.id, draft: { ...k.draft, tab: this.#tab, token: stash(k.id, write, fields, was, { key, path, judge, card, label, tab: this.#tab }) } }
    }
    return new Promise((done) => {
      locks
        .request(taking(k.id), { ifAvailable: true }, async (lock) => {
          if (!lock) {
            return done(null)
          }
          const took = claim(((await locks.query()).held ?? []).flatMap((l) => (l.name ? [l.name] : [])))
          done(took)
          if (took) {
            await new Promise<void>(() => {})
          }
        })
        .catch(() => done(null))
    })
  }

  // Posts a kept write again by `send`, drawn as its element draws it;
  // dropped once its outcome is known, left kept where none came.
  async replay(kept: { id: string; draft: Draft }, send: () => Promise<Answer>): Promise<Answer> {
    const answer = await send().catch(lost)
    if (known(answer)) {
      unstash(kept.id, kept.draft.token)
    }
    return answer
  }

  // A kept write's post again, on the item `id` where it names one, under
  // the key it first went with, as `send` posts it; but its first post
  // asks for the page's queries back too, since the server may answer it
  // at once by the outcome the first post's run reached, with no proof to
  // bring them.
  async resend(draft: Draft, r: Route = this.route.pin(), id?: string): Promise<Answer> {
    let first = true
    const answer = await this.post(async () => {
      const a = await r.send(draft.write, draft.fields, id, undefined, draft.key).updates(...(r.sent ?? []))
      first = first && !('sign' in a)
      return a
    }, r)
    if (first && !took(answer)) {
      await r.again()
    }
    return answer
  }

  // Drops a kept write the page no longer reads as it was made over,
  // never sending it, and says which, and why, by a quiet notice.
  drop(kept: { id: string; draft: Draft }, why: string) {
    unstash(kept.id, kept.draft.token)
    this.done = { op: none, state: 'failed', reason: `${kept.draft.label || 'a write'} was not sent again: ${why}`, then: [] }
  }

  // A create kept on the page open now, by its key alone, posted again
  // through the page's route as the page first mounts.
  async #replayCreates() {
    if (!this.#route) {
      return
    }
    const r = this.route.pin()
    for (const kept of await this.left(location.pathname, 'key')) {
      await this.replay(kept, () => this.shown(this.resend(kept.draft, r)))
    }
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
  // never sent (`post`). It is under way until it ends.
  async post(start: () => Promise<Answer>, r: Route = this.route.pin(), withdrawn?: () => boolean): Promise<Answer> {
    return this.#counted(async () => {
      const answer = await post(start, (run, proof) => r.prove(run, proof).updates(...r.touched), withdrawn)
      if (took(answer) || ('done' in answer && answer.done && ['refused', 'pending'].includes(answer.done.state))) {
        await r.after()
      }
      return answer
    })
  }

  // A write the page's script posts, as a drop does, under the
  // idempotency key `key` where it was kept (`keep`); one the server
  // answers before any signature changed nothing, but the page reads
  // again so what it moved goes back.
  async send(write: string, fields: [string, string][], id?: string, collection?: string, r: Route = this.route.pin(), key?: string): Promise<Answer> {
    let first = true
    const answer = await this.post(async () => {
      const a = await r.send(write, fields, id, collection, key).updates()
      first = first && !('sign' in a)
      return a
    }, r)
    if (first && !took(answer)) {
      await r.again()
    }
    return answer
  }

  // A write's answer, shown: one that never came is unknown. It is under
  // way until its answer comes, waiting behind others or sent.
  async shown(posting: Promise<Answer>): Promise<Answer> {
    return this.#counted(async () => {
      const answer = await posting.catch(lost)
      if ('done' in answer && answer.done) {
        this.done = answer.done
      }
      return answer
    })
  }

  // A write of `value` to the element `intent` holds, posted by `posting`
  // (a `send` or a `post` of this page): the element shows the value at
  // once and is pending only past 100 ms; once the answer comes it stands,
  // or the element returns to the value last confirmed and says why. The
  // element posts one write at a time (`written`): a newer write made
  // while one is under way waits, superseding any waiting before it, which
  // is never posted; the answer to a write superseded in flight is
  // ignored, its outcome never shown. It is under way while it waits, too.
  async intend<T>(intent: IntentState<T>, value: T, posting: () => Promise<Answer>): Promise<{ answer: Answer; current: boolean }> {
    return this.#counted(async () => {
      const unsure = (a: Answer) => 'done' in a && a.done?.state === 'unknown'
      const { answer, current } = await written(intent.intent, value, posting, (a) => (took(a) ? null : reason(a)), lost, skipped, unsure)
      if (current && 'done' in answer && answer.done) {
        this.done = answer.done
      }
      return { answer, current }
    })
  }

  dismiss() {
    this.done = null
  }
}
