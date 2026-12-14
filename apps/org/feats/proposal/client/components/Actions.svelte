<script lang="ts">
  import { Form, icons } from '@cella/org-ui'
  import type { Page } from '../../shared/models/proposal.ts'

  // A proposal's own writes, in its header, its authors' alone: Withdraw
  // first, a negative choice in a refusal's tone, then Publish last, the
  // positive one, while it is a draft. An adopted or withdrawn proposal
  // offers neither.
  let { data }: { data: Page; id: string } = $props()

  const live = $derived(data.authoring && (data.state === 'draft' || data.state === 'open'))
</script>

{#if live}
  <Form action="withdraw" submit="Withdraw" tone="danger" lead={icons.X} />
  {#if data.state === 'draft'}
    <Form action="publish" submit="Publish" tone="positive" lead={icons.ArrowUp} />
  {/if}
{/if}
