<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // A block's own content: `Blocks`' `.body`, inside a `Line`, holding
  // the kind's own presentational block (`Paragraph`, `Heading`, …). A
  // bulleted or numbered block's is `role="list"`, since each sits alone,
  // its own body standing for the list it is the one item of.
  let { children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: Snippet } = $props()
</script>

<div class="body" {...rest}>{@render children()}</div>
