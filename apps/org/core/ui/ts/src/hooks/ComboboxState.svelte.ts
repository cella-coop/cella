import { edge, moved, type Option } from '../models/select.ts'

// A combobox's own state, new for each: whether its suggestions are open
// and the one the keyboard is on, its active descendant. The field's
// value is the component's own, never the state's, so what is typed
// past every suggestion still posts.
export class ComboboxState {
  open = $state(false)
  active = $state(-1)

  // The browser's own toggle, on its auto popover: opening and closing,
  // by a press, an outside click or Escape, alike.
  toggled(open: boolean) {
    this.open = open
    if (!open) {
      this.active = -1
    }
  }

  // An arrow key: starts on the first or last suggestion where none is
  // yet highlighted, else moves among them, past none disabled.
  move(options: Option[], by: number) {
    this.active = this.active < 0 ? edge(options, by > 0 ? 'first' : 'last') : moved(options, this.active, by)
  }

  // Typing: what was highlighted may no longer be among the suggestions
  // it reaches, so nothing is until an arrow moves again.
  retype() {
    this.active = -1
  }
}
