<script lang="ts">
  import { Panel, icons } from '@cella/org-ui'
  import { Reader } from '@cella/org-body/app'
  import type { Canon } from '@cella/org-body/models'
  import type { Page } from '../../shared/models/proposal.ts'

  // Every revision in full, newest first, each its text as the database
  // canonicalised it as it was saved, with its day and what changed: the
  // proposal's history, which no later revision changes.
  let { data }: { data: Page; id: string } = $props()
</script>

{#each data.revisions as r (r.id)}
  <Panel
    title={r.id}
    icon={icons.ClockCounterClockwise}
    status={data.adopted === r.n ? { label: 'adopted', tone: 'positive' } : null}
    meta={[r.revised, r.note || null]}
  >
    <Reader canon={r.canonical as Canon} label="{data.title}, {r.id}" />
  </Panel>
{/each}
