<script lang="ts">
  import { usePlugins } from '@cella/org-ui'
  import { panels } from '../../shared/models/panels.ts'
  import type { Employment } from '../../shared/models/worker.ts'

  // The panels of a worker's Work tab, which plugins fill: each plug
  // drawn with the person and its owner's own part of the page, what the
  // owner serves on core's people, which the page hands every block
  // (`parts`). None for a person never employed.
  let { data, id, parts }: { data: Employment; id: string; parts?: (slice: string) => unknown } = $props()

  const plugs = usePlugins(panels)
</script>

{#if data.worker}
  {#each plugs as p (p)}
    {const Plugged = $derived(p.component)}
    <Plugged person={id} data={parts?.(p.owner ?? '')} />
  {/each}
{/if}
