<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // An embed nothing draws, inside `blocks.Embed`: `Blocks`' own
  // `.unknown`, its kind and ref as `children`.
  let { children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: Snippet } = $props()
</script>

<div class="unknown" {...rest}>{@render children()}</div>
