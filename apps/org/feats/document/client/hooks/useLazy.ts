import type { Component } from 'svelte'
import { LazyState } from './LazyState.svelte.ts'

// A component fetched once the page has painted after it hydrated, each
// caller its own: the draft and its editor load apart.
export function useLazy<P extends Record<string, unknown>>(load: () => Promise<Component<P>>, when?: () => boolean): LazyState<P> {
  return new LazyState(load, when)
}
