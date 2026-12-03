import { IntentState } from './IntentState.svelte.ts'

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
// record to the one read last and says why, by the write it was.
export class RecordState {
  #read: () => Read | undefined
  #held: Record<string, { intent: IntentState<unknown>; action: string }> = $state({})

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
  // record's intent and the record it would leave, predicted from the one
  // shown, so a write made while another flies builds on it; null where
  // the page predicts no such write or no record is read yet. Idle, the
  // intent takes the record read now as confirmed, which another writer
  // may have moved since. The write is `actor`'s, on the browser's day.
  intends(action: string, actor: string): { intent: IntentState<unknown>; value: unknown } | null {
    const read = this.#read()
    if (!read?.intends) {
      return null
    }
    const value = read.intends(action, this.shown(read.at, read.item), { actor, day: today() })
    if (value === null) {
      return null
    }
    this.#held[read.at] ??= { intent: new IntentState(read.item), action }
    const held = this.#held[read.at]
    held.action = action
    if (!held.intent.writing) {
      held.intent.intent.confirm(read.item)
    }
    return { intent: held.intent, value }
  }

  // Why the last write on the record shown, if it was `action`'s, did not
  // stand, once it settled.
  refused(action: string): string | null {
    const read = this.#read()
    const held = read && this.#held[read.at]
    return held && held.action === action && !held.intent.writing ? held.intent.reason : null
  }
}
