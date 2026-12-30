import { SvelteMap } from 'svelte/reactivity'
import type { Answer } from '../post.ts'
import type { Draft } from './drafts.svelte.ts'
import type { DragState } from './DragState.svelte.ts'
import { IntentState } from './IntentState.svelte.ts'
import type { WriteState } from './WriteState.svelte.ts'

// A board's moves, each card's write into another column as immediate
// intent answers it, a drop's or its menu's Move to alike: the card is
// drawn at once in the column it entered, pending past 100 ms and moving
// past 400 ms, through its own intent and the kit's write path,
// `WriteState`'s `intend`, as a property's write is; once it stands the
// rows read again draw it settled, and refused or failed it returns to
// the column it left and says why. Between a move's answer and the read
// it brings the card stays where its moves left it, never drawn back in
// the column the page read it in before them, as a record's part stays
// (`RecordState`'s `shown`), so a card under it never jumps. A card posts one move at a time, a
// newer one superseding one still waiting. A move whose write decides
// itself where the card lands (`decides`) is drawn moving in the column
// it left, since the browser cannot know where it lands. The live region
// the drag speaks by says how each move ended.
export class MoveState {
  #cards = new SvelteMap<string, IntentState<string>>()
  // Each card's column as the page read it when its moves began, until a
  // read past it comes: plain, since letting it go changes nothing drawn.
  #from = new Map<string, string>()
  readonly #writes: WriteState
  readonly #drag: DragState
  // Where its moves are kept, the board's page and collection.
  readonly #where: () => string

  constructor(writes: WriteState, drag: DragState, where: () => string = () => globalThis.location?.pathname ?? '') {
    this.#writes = writes
    this.#drag = drag
    this.#where = where
  }

  // The intent of the card `id` on the field `by`, once a move of it
  // there has been made.
  held(id: string, by: string): IntentState<string> | undefined {
    return this.#cards.get(key(id, by))
  }

  // The column the card is drawn in on a board grouped by `by`: the one
  // its move entered while the move is under way; once its moves have
  // ended, the one they left it in (stood, the one entered; not, the one
  // it left) while the page still reads `read` as the column it read as
  // they began; else the one the page read, `read`. The first read past
  // that one lets the moves go, so a later move by another, back into
  // that column, is drawn as read.
  column(id: string, by: string, read: string): string {
    const k = key(id, by)
    const held = this.#cards.get(k)
    if (!held || held.writing) {
      return held ? held.value : read
    }
    if (this.#from.has(k) && this.#from.get(k) === read) {
      return held.value
    }
    this.#from.delete(k)
    return read
  }

  // Moves the card `id` on the field `by` from the column `from` into
  // `to` by the collection's `write`, sent with the column it entered as
  // `to`, its outcome said by the live region of the drag `group` it was
  // dropped in, if any; ends with the write's answer, which the intent
  // has drawn. The move is kept as it leaves (`WriteState`'s `keep`),
  // judged by the column it left, so one a closed tab left in flight is
  // posted again on this page under its first key; `kept`, a move so
  // kept, is that replay.
  async move(id: string, write: string, by: string, from: string, to: string, decides = false, group?: string, kept?: { id: string; draft: Draft }): Promise<Answer> {
    let held = this.held(id, by)
    if (!held) {
      held = new IntentState(from)
      this.#cards.set(key(id, by), held)
    } else if (!held.writing) {
      held.intent.confirm(from)
    }
    // The column the page read the card in as its moves began, which a
    // move made while another flies leaves.
    if (!held.writing) {
      this.#from.set(key(id, by), from)
    }
    const card = held
    // Pinned to the page it was made on, however long it waits.
    const route = this.#writes.route.pin()
    let current = true
    const run = async (post: () => Promise<Answer>) => {
      const done = await this.#writes.intend(card, decides ? from : to, post)
      current = done.current
      return done.answer
    }
    let answer: Answer
    if (kept) {
      answer = await this.#writes.replay(kept, () => run(() => this.#writes.resend(kept.draft, route, id)))
    } else {
      const keeping = this.#writes.keep(write, [['to', to]], { path: this.#where(), judge: 'card', was: from, card: { id, by, to }, label: `Move to ${to}` })
      answer = await run(() => this.#writes.send(write, [['to', to]], id, undefined, route, keeping.key))
      keeping.settle(answer)
    }
    if (current) {
      this.#drag.say(card.reason === null ? (decides ? 'Moved.' : `Moved to ${to}.`) : `Not moved to ${to}: ${card.reason}.`, group)
    }
    return answer
  }

  // The drops a closed tab left in flight on this board, posted again as
  // the board shows their cards, under the key each first went with,
  // drawn moving as any drop is; called once as the board mounts. Each
  // time the cards it shows change, as a filter, a page or a lane's Show
  // more brings more, it takes only the kept drops of the cards among
  // them (`shown`, each with the column it reads on a field), so one
  // whose card it does not show yet stays free for any tab, and is
  // replayed once its card arrives. One whose card moved since it was
  // made is dropped, and a notice says so; `decides` says whether a write
  // into a column decides itself where the card lands.
  resume(shown: () => { id: string; column: (by: string) => string }[], decides: (write: string, to: string) => boolean) {
    $effect(() => {
      const cards = new Map(shown().map((c) => [c.id, c]))
      void (async () => {
        for (const kept of await this.#writes.left(this.#where(), 'card', (d) => !!d.card && cards.has(d.card.id))) {
          const { id, by, to } = kept.draft.card!
          const now = cards.get(id)!.column(by)
          if (now !== kept.draft.was) {
            this.#writes.drop(kept, 'the card moved since')
            continue
          }
          await this.move(id, kept.draft.write, by, now, to, decides(kept.draft.write, to), undefined, kept)
        }
      })()
    })
  }
}

// A card's move on one field: a record may move on several, as a task's
// state and its owner.
const key = (id: string, by: string) => `${by}\u0000${id}`
