import type { Component } from 'svelte'

// A lazy component's module as a page the browser draws after hydration
// holds it: the one fetched before, at once, or else the one its fetch
// brings, or the error it failed with; nothing meanwhile.
export class LazyState {
  #fetched = $state<{ module?: Component<any>; error?: unknown }>({})
  #kept: () => Component<any> | undefined

  constructor(load: () => Promise<Component<any>>, kept: () => Component<any> | undefined) {
    this.#kept = kept
    if (!kept()) {
      load().then(
        (module) => (this.#fetched = { module }),
        (error) => (this.#fetched = { error }),
      )
    }
  }

  // The module to draw, if it has come; a fetch that failed is thrown.
  get drawn(): Component<any> | undefined {
    if (this.#fetched.error) {
      throw this.#fetched.error
    }
    return this.#fetched.module ?? this.#kept()
  }
}
