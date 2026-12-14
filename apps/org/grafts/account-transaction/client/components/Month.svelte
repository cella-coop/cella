<script lang="ts">
  import { base, Button, icons, Panel, Stats } from '@cella/org-ui'
  import type { Dated } from '../../shared/models/balance.ts'

  // What the period's books hold: how many entries are dated in it and
  // what they moved, summarising its Entries tab, which its footer opens.
  // The period's overview panel.
  let { data, id }: { data: Dated[]; id: string } = $props()

  // The journal is held to the base (`books_in_base`), so its entries sum
  // like with like.
  const moved = $derived(data.reduce((s, e) => s + e.amount, 0))
</script>

{#snippet open()}
  <Button href="/periods/{id}?tab=entries" lead={icons.ArrowRight}>Open the entries</Button>
{/snippet}

<Panel title="Entries" icon={icons.ArrowsLeftRight} actions={data.length ? open : undefined}>
  <Stats
    items={[
      { label: 'Entries', value: data.length, kind: 'number' },
      { label: 'Moved', currency: base, value: moved, kind: 'money' },
    ]}
  />
</Panel>
