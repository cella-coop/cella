<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // A block's own row: `Blocks`' `.block`, holding its `.line` (`Line`)
  // and, once it nests, its `.children` (`Children`). The editor's
  // `Block` and the reader's `ReadList` both draw one per block, their
  // drag, selection and kind attributes passed through as any atomic
  // block's id is.
  let { children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: Snippet } = $props()
</script>

<div class="block" {...rest}>{@render children()}</div>
