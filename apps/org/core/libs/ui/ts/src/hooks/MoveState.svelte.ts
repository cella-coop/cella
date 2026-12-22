import { SvelteMap } from 'svelte/reactivity'
import type { Answer } from '../post.ts'
import type { DragState } from './DragState.svelte.ts'
import { IntentState } from './IntentState.svelte.ts'
import type { WriteState } from './WriteState.svelte.ts'

// A board's moves, each card's write into another column as immediate
// intent answers it, a drop's or its menu's Move to alike: the card is
// drawn at once in the column it entered, pending past 100 ms and moving
// past 400 ms, through its own intent and the kit's write path,
// `WriteState`'s `intend`, as a property's write is; once it stands the
// rows read again draw it settled, and refused or failed it returns to
// the column it left and says why. A card posts one move at a time, a
// newer one superseding one still waiting. A move whose write decides
// itself where the card lands (`decides`) is drawn moving in the column
// it left, since the browser cannot know where it lands. The live region
// the drag speaks by says how each move ended.
export class MoveState {
  #cards = new SvelteMap<string, IntentState<string>>()
  readonly #writes: WriteState
  readonly #drag: DragState

  constructor(writes: WriteState, drag: DragState) {
    this.#writes = writes
    this.#drag = drag
  }

  // The intent of the card `id` on the field `by`, once a move of it
  // there has been made.
  held(id: string, by: string): IntentState<string> | undefined {
    return this.#cards.get(key(id, by))
  }

  // The column the card is drawn in on a board grouped by `by`: the one
  // its move entered while the move is under way, else the one the page
  // read, `read`.
  column(id: string, by: string, read: string): string {
    const held = this.held(id, by)
    return held?.writing ? held.value : read
  }

  // Moves the card `id` on the field `by` from the column `from` into
  // `to` by the collection's `write`, sent with the column it entered as
  // `to`, its outcome said by the live region of the drag `group` it was
  // dropped in, if any; ends with the write's answer, which the intent
  // has drawn.
  async move(id: string, write: string, by: string, from: string, to: string, decides = false, group?: string): Promise<Answer> {
    let held = this.held(id, by)
    if (!held) {
      held = new IntentState(from)
      this.#cards.set(key(id, by), held)
    } else if (!held.writing) {
      held.intent.confirm(from)
    }
    // Pinned to the page it was made on, however long it waits.
    const route = this.#writes.route.pin()
    const { answer, current } = await this.#writes.intend(held, decides ? from : to, () => this.#writes.send(write, [['to', to]], id, undefined, route))
    if (current) {
      this.#drag.say(held.reason === null ? (decides ? 'Moved.' : `Moved to ${to}.`) : `Not moved to ${to}: ${held.reason}.`, group)
    }
    return answer
  }
}

// A card's move on one field: a record may move on several, as a task's
// state and its owner.
const key = (id: string, by: string) => `${by}\u0000${id}`
