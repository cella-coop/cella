<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // An atomic embed inserted with no record chosen yet, inside
  // `blocks.Embed`: its kind (`Kind`) above the control that picks one
  // (`children`).
  let { children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: Snippet } = $props()
</script>

<div class="pick" {...rest}>{@render children()}</div>
