<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // The kind of thing an embed's picker asks for, inside `Pick`: a
  // quiet word before the control that chooses which one.
  let { children, ...rest }: HTMLAttributes<HTMLSpanElement> & { children: Snippet } = $props()
</script>

<span class="kind" {...rest}>{@render children()}</span>
