<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // A block's nested blocks: `Blocks`' `.children`, indented one step
  // under its `Block`, holding more `Block`s (the editor's) or more of
  // the reader's own list.
  let { children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: Snippet } = $props()
</script>

<div class="children" {...rest}>{@render children()}</div>
