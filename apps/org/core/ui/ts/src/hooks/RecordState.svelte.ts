import { IntentState } from './IntentState.svelte.ts'
import { Chain } from '../models/chain.ts'
import { failed, lost, took, type Answer } from '../post.ts'

// What a record's page predicts of a write on it (`Page`'s `intends`):
// the record as the write `action` would leave it, made by `by.actor` on
// `by.day` from its form's fields, `by.fields`, or null where it predicts
// no such write.
export type Intends<T> = (action: string, data: T, by: { actor: string; day: string; fields: Fields }) => T | null

// A form's fields as it submits them, by the names its slice's command
// reads them by: a field given once its text, one given several times,
// as a grid's rows, its texts in order. A file is no field's text, so a
// page predicts nothing from one.
export type Fields = Record<string, string | string[]>

// One part of the record a page shows now, as the page last read it: the
// owner's item, or an extension's data on it, by its own address, with
// the prediction of the slice's page, if it makes one. A record's page
// reads its owner's part first, then each extension's. `day` is the
// scope's day the page read it on, as the notary dates a verdict
// (`cella.verdict_date()`), which a write it predicts is dated by.
export interface Read {
  at: string
  item: unknown
  intends?: Intends<any>
  day?: string
}

// Today as this browser counts it, for a read that gives no day.
const today = (): string => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

// How a record's chain reads a write's answer, as `WriteState` does.
const answers = {
  stood: took,
  reason: (a: Answer) => ('done' in a ? a.done?.reason : undefined) || 'the change was not made',
  unsure: (a: Answer) => 'done' in a && a.done?.state === 'unknown',
  refused: (reason: string) => failed(409, reason),
  lost,
}

// A record's writes as its page predicts them: its intent, the chain of
// its predicted writes, and why the record is the one read last again,
// by the write that did not stand.
interface Held {
  intent: IntentState<unknown>
  chain: Chain<Answer>
  why: { action: string; reason: string } | null
}

// The record a page shows as its forms' writes intend it (immediate
// intent): one intent per record, by its address, made the first time a
// form's write to it is predicted, from the record as read. While a write
// is under way the page draws the record intended; once its writes have
// ended, what they left, while the record is still the read they were
// made on; otherwise the record as read, so the settled entry replaces
// the prediction as the write's answer reads the record again. Its
// predicted writes are a chain (`Chain`): one is sent only once every
// write made before it stood;
// one that did not takes the writes after it with it, and the record,
// the one read last again, says why by that write's form.
// Each part of the record, the owner's and each extension's, holds an
// intent and a chain of its own; a write is predicted by the one part
// whose page predicts it, as a write's name is one slice's on the record.
export class RecordState {
  #read: () => Read[] | undefined
  #held: Record<string, Held> = $state({})
  // The part as read when its last predicted write was made, by its
  // address: plain, never a proxy, so a read is told by its identity.
  #from = new Map<string, unknown>()

  constructor(read: () => Read[] | undefined) {
    this.#read = read
  }

  // The record at `at` as the page draws it: the one a write under way
  // intends; once its writes have ended, the value they left (stood, the
  // one intended; not, the one read before them) while `item` is still
  // the read they were made on, so the record never shows that older read
  // between the write's answer and the read it brings; else `item`, as
  // read.
  shown<T>(at: string, item: T): T {
    const held = this.#held[at]
    if (!held) {
      return item
    }
    return held.intent.writing || item === this.#from.get(at) ? (held.intent.value as T) : item
  }

  // Whether a write to the part at `at` is under way, or, with no `at`,
  // to any part of the record as last read: by the read, so a page's
  // render asks by the parts it draws instead, since a client-side jump
  // moves the read to the next record before the page draws it.
  writing(at?: string): boolean {
    return at === undefined ? !!this.#read()?.some((p) => this.#held[p.at]?.intent.writing) : !!this.#held[at]?.intent.writing
  }

  // The part's held intent and chain, made the first time a write to it
  // is predicted, from the part as read.
  #hold(part: Read): Held {
    const at = part.at
    this.#held[at] ??= {
      intent: new IntentState(part.item),
      chain: new Chain(answers, (why) => {
        this.#held[at].why = why
      }),
      why: null,
    }
    return this.#held[at]
  }

  // The write `action` on the record shown, as the page of the part it is
  // on predicts it: the part's intent and the part it would leave,
  // predicted from the one shown, so a write made while another flies
  // builds on it; its post guarded by the part's chain (`posting`); and
  // `finish`, which its answer is handed to. Null where no part's page
  // predicts such a write or no record is read yet. Idle, the intent takes
  // the part read now as confirmed, which another writer may have moved
  // since, unless it is the read the last write was made on: the value
  // that write left stays confirmed until a new read comes. The write is
  // `actor`'s, from its form's `fields`, on the scope's day the part was
  // read on, the browser's where the read gives none.
  intends(
    action: string,
    actor: string,
    fields: Fields = {},
  ): { intent: IntentState<unknown>; value: unknown; posting: (post: () => Promise<Answer>) => () => Promise<Answer>; finish: (answer: Answer) => Promise<void> } | null {
    for (const part of this.#read() ?? []) {
      const value = part.intends?.(action, this.shown(part.at, part.item), { actor, day: part.day || today(), fields }) ?? null
      if (value === null) {
        continue
      }
      const held = this.#hold(part)
      // A write made idle starts from the part read now: a new read is
      // confirmed, but not the read the last writes were made on, since
      // the value they left, kept as confirmed, is newer; and it is the
      // read the page draws the intent over once these writes end. A write
      // made while others fly leaves both, so a read that came meanwhile
      // is drawn once they end, as any new read is.
      if (!held.intent.writing) {
        if (part.item !== this.#from.get(part.at)) {
          held.intent.intent.confirm(part.item)
        }
        this.#from.set(part.at, part.item)
      }
      return { intent: held.intent, value, ...held.chain.next(action) }
    }
    return null
  }

  // A write `action` no part predicts, made while a part's chain holds,
  // a write on it not yet ended or one lost on the way: it joins each such
  // chain, so it is sent only once every write before it stood, as a form
  // the prediction draws is answered by the write that drew it, and is
  // not sent where one did not. Null where no chain holds, and the write
  // is posted as any other; a reason the record kept for an earlier
  // `action` that did not stand is dropped then, since it is made again.
  after(action: string): { posting: (post: () => Promise<Answer>) => () => Promise<Answer>; finish: (answer: Answer) => Promise<void> } | null {
    const parts = (this.#read() ?? []).flatMap((p) => (this.#held[p.at] ? [this.#held[p.at]] : []))
    const chains = parts.filter((h) => h.chain.holding).map((h) => h.chain.next(action))
    if (chains.length === 0) {
      for (const held of parts) {
        if (held.why?.action === action) {
          held.why = null
        }
      }
      return null
    }
    return {
      posting: (post) => chains.reduce((p, c) => c.posting(p), post),
      finish: async (answer) => {
        await Promise.all(chains.map((c) => c.finish(answer)))
      },
    }
  }

  // Why the record shown is the one read last again, if `action`'s write
  // is the one that did not stand, once no write on its part is under way.
  refused(action: string): string | null {
    for (const part of this.#read() ?? []) {
      const held = this.#held[part.at]
      if (held && held.why?.action === action && !held.intent.writing) {
        return held.why.reason
      }
    }
    return null
  }
}
