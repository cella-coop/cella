import { IntentState } from './IntentState.svelte.ts'
import { Chain } from '../models/chain.ts'
import { failed, lost, took, type Answer } from '../post.ts'
import type { WriteState } from './WriteState.svelte.ts'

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

// Reads the record again with `again`, trying again after a second, two
// and four where a read fails: whether a read landed. One that never does
// leaves the record held as the write intended, until a read lands.
const reread = async (again: () => Promise<unknown>): Promise<boolean> => {
  for (const wait of [0, 1000, 2000, 4000]) {
    if (wait) {
      await new Promise((done) => setTimeout(done, wait))
    }
    try {
      await again()
      return true
    } catch {
      // Read again after the next wait.
    }
  }
  return false
}

// A record's writes as its page predicts them: its intent, the chain of
// its predicted writes, why the record is the one read last again, by
// the write that did not stand, the writes made on it, counted, and
// whether the record has been read again since the last of them did not
// stand.
interface Held {
  intent: IntentState<unknown>
  chain: Chain<Answer>
  why: { action: string; reason: string } | null
  made: number
  reread: boolean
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
// the one read last again, says why by that write's form. A write that
// did not stand over the read it was made on, the read the record
// returns to, never draws that read: another may have written since, as
// the refusal may say, so the page keeps drawing what the write intended
// and reads the record again at once, drawing the record as read once
// that read lands, the log's last word, the same read where no one wrote.
// Each part of the record, the owner's and each extension's, holds an
// intent and a chain of its own; a write is predicted by the one part
// whose page predicts it, as a write's name is one slice's on the record.
export class RecordState {
  #read: () => Read[] | undefined
  #held: Record<string, Held> = $state({})
  // The part as read when its last predicted write was made, by its
  // address: plain, never a proxy, so a read is told by its identity.
  #from = new Map<string, unknown>()
  // The part as its last predicted write intended it, by its address.
  #left = new Map<string, unknown>()
  // Binds, as a write is made, how to read again the record read now.
  #again: () => () => Promise<unknown>

  // `again` binds how to read again the record read now, as a write that
  // did not stand asks: bound as the write is made, it reads that record
  // even where the page has moved to another.
  constructor(read: () => Read[] | undefined, again: () => () => Promise<unknown>) {
    this.#read = read
    this.#again = again
  }

  // The record at `at` as the page draws it: the one a write under way
  // intends; once its writes have ended, the value they left (stood, the
  // one intended; not, the one read before them) while `item` is still
  // the read they were made on, so the record never shows that older read
  // between the write's answer and the read it brings; but where the
  // value they left is that read itself, the last write not having stood,
  // what it intended until the record is read again, so a read another's
  // write has moved past is never drawn; else `item`, as read.
  shown<T>(at: string, item: T): T {
    const held = this.#held[at]
    if (!held) {
      return item
    }
    if (held.intent.writing) {
      return held.intent.value as T
    }
    if (item !== this.#from.get(at)) {
      return item
    }
    const stale = held.intent.reason !== null && held.intent.intent.confirmed === item && !held.reread
    return (stale ? this.#left.get(at) : held.intent.value) as T
  }

  // Whether the part at `at`, read now as `item`, is drawn as a write
  // predicts it rather than as read: while a write to it is under way,
  // and once its writes have ended, until the read they bring lands, so
  // a prediction is never read as what the log holds.
  unconfirmed(at: string, item: unknown): boolean {
    const held = this.#held[at]
    return !!held && (held.intent.writing || (item === this.#from.get(at) && this.shown(at, item) !== item))
  }

  // Whether the last writes on the part at `at` to end all stood, or
  // none was made: what the page says of them once their read lands.
  stood(at: string): boolean {
    return !this.#held[at]?.why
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
      made: 0,
      reread: false,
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
      // The latest write is what the page keeps drawing if it does not
      // stand, until the record read again after it lands.
      this.#left.set(part.at, value)
      const made = ++held.made
      held.reread = false
      // How to read again the record this write is made on, bound now, so
      // a page moved to another record meanwhile reads this one.
      const again = this.#again()
      const { posting, finish } = held.chain.next(action)
      return {
        intent: held.intent,
        value,
        posting,
        finish: async (answer) => {
          await finish(answer)
          if (!took(answer) && held.made === made) {
            void reread(again).then((read) => {
              if (read && held.made === made) {
                held.reread = true
              }
            })
          }
        },
      }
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

  // Whether the page draws every part of the record as read: no write to
  // it under way, and none ended while it still draws what that write
  // left over the read it was made on (`shown`). What the server judged of
  // the record as read, its verdicts, holds of the record shown only then.
  asRead(): boolean {
    return !(this.#read() ?? []).some((p) => {
      const held = this.#held[p.at]
      return !!held && (held.intent.writing || p.item === this.#from.get(p.at))
    })
  }

  // The record read now, by its owner's address, and its read's stamp.
  address(): string | undefined {
    return this.#read()?.[0]?.at
  }

  stamp(): string | undefined {
    const parts = this.#read()
    return parts ? stamped(parts) : undefined
  }

  // Posts again each write a closed tab kept on the record read now and
  // left in flight (`WriteState`'s `keep`), oldest first, under the key it
  // first went with, so the server makes it once: drawn as its page
  // predicts it, as a form's write is, or sent behind the record's
  // writes. Only one made over the read the page has now is sent; any
  // other, and every one after a write that did not stand, is dropped,
  // and a notice says which.
  async replay(writes: WriteState): Promise<void> {
    const at = this.address()
    if (!at) {
      return
    }
    const stamp = this.stamp()
    let broken = false
    for (const kept of await writes.left(at, 'record')) {
      if (broken || kept.draft.was !== stamp) {
        writes.drop(kept, broken ? 'a write made before it was not' : 'the record changed since it was made')
        continue
      }
      const { write, fields } = kept.draft
      const route = writes.route.pin()
      const answer = await writes.replay(kept, async () => {
        const posting = () => writes.resend(kept.draft, route)
        const predicted = this.intends(write, writes.actor, named(fields))
        if (predicted) {
          const { answer } = await writes.intend(predicted.intent, predicted.value, predicted.posting(posting))
          await predicted.finish(answer)
          return answer
        }
        const behind = this.after(write)
        const answer = await writes.shown(behind ? behind.posting(posting)() : posting())
        await behind?.finish(answer)
        return answer
      })
      broken = !took(answer)
    }
  }

  // Replays what was kept on each record the page reads, once a read of
  // it first lands (`replay`); made as the page mounts.
  replays(writes: WriteState) {
    const done = new Set<string>()
    $effect(() => {
      const at = this.address()
      if (at && !done.has(at)) {
        done.add(at)
        void this.replay(writes)
      }
    })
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

// A record read's stamp: what a write kept as it left was made over,
// told from another read by its text, hashed short (FNV-1a).
export function stamped(parts: { at: string; item: unknown }[]): string {
  const text = JSON.stringify(
    parts.map((p) => [p.at, p.item]),
    (_, v) => (typeof v === 'bigint' ? `${v}n` : v),
  )
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0
  }
  return `${text.length.toString(36)}.${h.toString(36)}`
}

// A kept write's fields, by name, as a page predicts from them.
const named = (pairs: [string, string][]): Fields => {
  const out: Fields = Object.create(null)
  for (const [k, v] of pairs) {
    const had = out[k]
    out[k] = had === undefined ? v : [had].flat().concat(v)
  }
  return out
}
