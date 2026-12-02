// A fetch made once and its answer kept: every caller, at once or later,
// shares the one promise; a fetch that failed is forgotten, so the next
// caller asks again. What `lazy` fetches a component's module through.
export const once = <T>(load: () => Promise<T>): (() => Promise<T>) => {
  let loading: Promise<T> | undefined
  return () =>
    (loading ??= load().catch((e) => {
      loading = undefined
      throw e
    }))
}
