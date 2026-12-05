import { onMount } from 'svelte'
import type { Component } from 'svelte'

// A component fetched only once mounted, by the one dynamic import that
// reaches it, and only once the page has painted after it hydrated: the
// fetch, Loro's WebAssembly behind it among them, never shares the
// browser's time with the page's own hydration, nor holds back its first
// paint. Null until it resolves, so its caller draws the server's own
// fallback until then, with nothing shifting when it does. `when` lets
// the caller skip the fetch, as a generated document never needs its own
// editor.
export class LazyState<P extends Record<string, unknown>> {
  component: Component<P> | null = $state.raw(null)

  constructor(load: () => Promise<Component<P>>, when: () => boolean = () => true) {
    onMount(() => {
      if (!when()) {
        return
      }
      let current = true
      const start = () => {
        load().then(
          (c) => {
            if (current) {
              this.component = c
            }
          },
          // A fetch that failed leaves the server's fallback standing. One
          // the page cut off as it left, unmounting it or unloading the
          // document, is no fault, and a browser cuts its fetches as a
          // navigation away starts, before the page hears it is unloading:
          // so a failure is said in the console, never thrown, and said
          // only while the page is still here.
          (e) => {
            if (current && !unloading) {
              console.error('the editor could not be fetched', e)
            }
          },
        )
      }
      let unloading = false
      const leave = () => (unloading = true)
      const back = () => (unloading = false)
      addEventListener('pagehide', leave)
      addEventListener('pageshow', back)
      // The next frame's callback runs before that frame paints; the task
      // it queues, after. A hidden page paints no frame, so it fetches as
      // soon as it is mounted, as it did before it was ever shown.
      let timer: ReturnType<typeof setTimeout> | undefined
      const frame = document.hidden ? 0 : requestAnimationFrame(() => (timer = setTimeout(start)))
      if (document.hidden) {
        timer = setTimeout(start)
      }
      return () => {
        current = false
        removeEventListener('pagehide', leave)
        removeEventListener('pageshow', back)
        cancelAnimationFrame(frame)
        clearTimeout(timer)
      }
    })
  }
}
