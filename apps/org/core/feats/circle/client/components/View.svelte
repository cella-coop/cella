<script lang="ts">
  import { useShell, ViewAs } from '@cella/org-ui'
  import type { Detail } from '../../shared/models/circle.ts'

  // Puts the member in this circle, whose own records every collection
  // then reads, or back in the assembly where they are already in it;
  // the assembly's own page offers it only where they are elsewhere.
  let { data }: { data: Detail; id: string } = $props()
  const shell = useShell()
  const on = $derived(shell.lens?.id === data.id)
</script>

{#if !(on && data.assembly)}
  <ViewAs id={data.id} {on} />
{/if}
