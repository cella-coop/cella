import type { Component } from 'svelte'
import Lazy from './components/Lazy.svelte'

// A component a slice's client side names but only some routes draw: a
// record's block, a collection's create form, a settings page. Its module
// is fetched the first time a host draws it, never with the shell, so a
// route loads the slices it draws and no other; the fetch is made once
// and its answer kept, but a fetch that failed is forgotten, so the next
// host to draw it asks again. The host draws it as any component, with
// the same props, its loading awaited where it stands.
export const lazy = <P extends Record<string, any>>(load: () => Promise<{ default: Component<P> }>): Component<P> => {
  let loading: Promise<Component<P>> | undefined
  const get = () =>
    (loading ??= load().then(
      (m) => m.default,
      (e) => {
        loading = undefined
        throw e
      },
    ))
  return ((anchor: any, props: P) => Lazy(anchor, { load: get, props })) as unknown as Component<P>
}
