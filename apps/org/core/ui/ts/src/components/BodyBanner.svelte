<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // A record's body, its live state for the hydration boundary and the
  // e2e scenarios that wait on it: `edit` or `read` (`writable`), its
  // hash once it has one, and `opening`, `saving`, `saved`, `offline`,
  // `read-only`, `erased` or a problem (`state`). `Body` draws it in `read` while
  // the server's own reader stands, and `Live` once the session has
  // joined; `children` is the `Note` each means.
  let {
    writable,
    hash = '',
    state,
    children,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & { writable: boolean; hash?: string; state: string; children: Snippet } = $props()
</script>

<div data-body={writable ? 'edit' : 'read'} data-hash={hash} data-state={state} {...rest}>
  {@render children()}
</div>
