import type { Component } from 'svelte'
import { LazyState } from './LazyState.svelte.ts'

// A lazy component's own fetch, new for each it draws after hydration.
export const useLazy = (load: () => Promise<Component<any>>, kept: () => Component<any> | undefined): LazyState =>
  new LazyState(load, kept)
