import { IntentState } from './IntentState.svelte.ts'

// The drawer's properties: which empty ones the reader asked for under
// Add property, the one whose popover opens as it is added, and each
// edited property's intent, by its field, which its row draws while its
// write is under way.
export class PropsState {
  added: string[] = $state([])
  fresh: string | null = $state(null)
  intents: Record<string, IntentState<string>> = $state({})

  add(label: string) {
    this.added = [...this.added, label]
    this.fresh = label
  }

  // A field's intent, made the first time a write is made to it, from the
  // value it held then.
  intent = (field: string, confirmed: string): IntentState<string> => (this.intents[field] ??= new IntentState(confirmed))
}
