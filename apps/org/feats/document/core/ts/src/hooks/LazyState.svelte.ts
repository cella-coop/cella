import { onMount } from 'svelte'
import type { Component } from 'svelte'

// A component fetched only once mounted, by the one dynamic import that
// reaches it: null until it resolves, so its caller draws the server's
// own fallback until then, with nothing shifting when it does. `when`
// lets the caller skip the fetch, as a generated document never needs
// its own editor.
export class LazyState<P extends Record<string, unknown>> {
  component: Component<P> | null = $state.raw(null)

  constructor(load: () => Promise<Component<P>>, when: () => boolean = () => true) {
    onMount(() => {
      if (!when()) {
        return
      }
      let current = true
      load().then((c) => {
        if (current) {
          this.component = c
        }
      })
      return () => {
        current = false
      }
    })
  }
}
