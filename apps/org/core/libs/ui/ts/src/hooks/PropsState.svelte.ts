import { IntentState } from './IntentState.svelte.ts'

// A field of the page the browser is on, so an intent made on one record
// is never drawn on the next the drawer opens.
const here = (field: string) => `${typeof location === 'undefined' ? '' : location.pathname} ${field}`

// The drawer's properties: which empty ones the reader asked for under
// Add property, the one whose popover opens as it is added, and each
// edited property's intent, by its page and field, which its row draws
// while its write is under way.
export class PropsState {
  added: string[] = $state([])
  fresh: string | null = $state(null)
  intents: Record<string, IntentState<string>> = $state({})

  add(label: string) {
    this.added = [...this.added, label]
    this.fresh = label
  }

  // A field's intent on this page, made the first time a write is made to
  // it, from the value it held then; idle, it takes the value the page
  // reads now as confirmed, which another writer may have moved since.
  intent = (field: string, confirmed: string): IntentState<string> => {
    const held = (this.intents[here(field)] ??= new IntentState(confirmed))
    if (!held.writing) {
      held.intent.confirm(confirmed)
    }
    return held
  }

  // A field's intent on this page, if a write was ever made to it.
  held = (field: string): IntentState<string> | undefined => this.intents[here(field)]
}
