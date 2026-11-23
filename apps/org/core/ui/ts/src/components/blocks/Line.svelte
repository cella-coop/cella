<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // A block's line: `Blocks`' `.line`, holding its grip, where there is
  // one, and its `Body`. The editor's own drag attributes (`data-drag-item`,
  // `data-drag-index`, `data-drop`, `data-dragging`) pass through as any
  // other attribute does; the reader draws one with none of them.
  let { children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: Snippet } = $props()
</script>

<div class="line" {...rest}>{@render children()}</div>
