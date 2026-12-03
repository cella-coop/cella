import { IntentState } from './IntentState.svelte.ts'
import { failed, took, type Answer } from '../post.ts'

// What a record's page predicts of a write on it (`Page`'s `intends`):
// the record as the write `action` would leave it, made by `by.actor` on
// `by.day`, or null where it predicts no such write.
export type Intends<T> = (action: string, data: T, by: { actor: string; day: string }) => T | null

// The record a page shows now, as the page last read it: its address,
// the item and its page's prediction, if it makes one.
export interface Read {
  at: string
  item: unknown
  intends?: Intends<any>
}

// Today as this browser counts it, as a log entry's date reads.
const today = (): string => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

// The record a page shows as its forms' writes intend it (immediate
// intent): one intent per record, by its address, made the first time a
// form's write to it is predicted, from the record as read. While a write
// is under way the page draws the record intended; otherwise the record
// as read, so the settled entry replaces the prediction as the write's
// answer reads the record again. A refused or failed write returns the
// record to the one read last and says why, by the write it was. A write
// predicted from one that then did not stand is never posted: it is
// answered with that write's reason, which the earlier write's form
// shows, since the record it stood on is gone.
export class RecordState {
  #read: () => Read | undefined
  // Each record's intent; the write whose reason it shows; and how many
  // of its writes did not stand, the last of them by action and reason.
  #held: Record<string, { intent: IntentState<unknown>; action: string; broken: number; last: { action: string; reason: string } | null }> = $state({})

  constructor(read: () => Read | undefined) {
    this.#read = read
  }

  // The record at `at` as the page draws it: the one a write under way
  // intends, else `item`, as read.
  shown<T>(at: string, item: T): T {
    const held = this.#held[at]
    return held?.intent.writing ? (held.intent.value as T) : item
  }

  // Whether a write to the record at `at` is under way.
  writing(at: string): boolean {
    return !!this.#held[at]?.intent.writing
  }

  // The write `action` on the record shown, as its page predicts it: the
  // record's intent, the record it would leave, and its post guarded
  // (`posting`): sent only while every write before it on the record
  // stood, else answered with the reason of the one that did not. It is
  // predicted from the record shown, so a write made while another flies
  // builds on it; null where
  // the page predicts no such write or no record is read yet. Idle, the
  // intent takes the record read now as confirmed, which another writer
  // may have moved since. The write is `actor`'s, on the browser's day.
  intends(
    action: string,
    actor: string,
  ): { intent: IntentState<unknown>; value: unknown; posting: (post: () => Promise<Answer>) => () => Promise<Answer> } | null {
    const read = this.#read()
    if (!read?.intends) {
      return null
    }
    const value = read.intends(action, this.shown(read.at, read.item), { actor, day: today() })
    if (value === null) {
      return null
    }
    this.#held[read.at] ??= { intent: new IntentState(read.item), action, broken: 0, last: null }
    const held = this.#held[read.at]
    held.action = action
    if (!held.intent.writing) {
      held.intent.intent.confirm(read.item)
    }
    const since = held.broken
    const broke = (reason: string) => {
      held.broken += 1
      held.last = { action, reason }
    }
    const posting = (post: () => Promise<Answer>) => () => {
      if (held.broken !== since && held.last) {
        held.action = held.last.action
        return Promise.resolve(failed(409, held.last.reason))
      }
      return post().then(
        (a) => {
          if (!took(a)) {
            broke(('done' in a ? a.done?.reason : undefined) || 'the change was not made')
          }
          return a
        },
        (e: unknown) => {
          broke('it may have been written all the same: reload the page to see what stands before sending it again')
          throw e
        },
      )
    }
    return { intent: held.intent, value, posting }
  }

  // Why the last write on the record shown, if it was `action`'s, did not
  // stand, once it settled.
  refused(action: string): string | null {
    const read = this.#read()
    const held = read && this.#held[read.at]
    return held && held.action === action && !held.intent.writing ? held.intent.reason : null
  }
}
