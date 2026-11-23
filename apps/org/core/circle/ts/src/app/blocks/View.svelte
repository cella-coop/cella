<script lang="ts">
  import { Button, verb, useShell } from '@cella/org-ui'
  import type { Detail } from '../../models/circle.ts'

  // Puts the member in this circle, whose own records every collection
  // then reads, or back in the assembly where they are already in it;
  // the assembly's own page offers it only where they are elsewhere.
  let { data }: { data: Detail; id: string } = $props()
  const shell = useShell()
  const on = $derived(shell.lens?.id === data.id)
</script>

{#if !(on && data.assembly)}
  <form method="post" action="/lens">
    <input type="hidden" name="back" value="/" />
    <input type="hidden" name="lens" value={on ? '' : data.id} />
    <Button type="submit" lead={verb(on ? 'Stop viewing' : 'View')}>{on ? 'Stop viewing as this circle' : 'View as this circle'}</Button>
  </form>
{/if}
