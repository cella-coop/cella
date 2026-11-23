<script lang="ts">
  import { Card, Chip, Meta, Value, date } from '@cella/org-ui'
  import { status } from '@cella/org-meeting/models'
  import type { Summary } from '../../models/minutes.ts'

  // A meeting drawn inside a document, as its minutes open with it: its
  // title, circle, day and time and where it stands, linking to its page.
  let { ref, data }: { ref: string; data: { meetings: Summary[] } } = $props()
  const m = $derived(data.meetings.find((x) => x.id === ref))
</script>

<Card title="Meeting · {ref}">
  {#if m}
    <Chip label={m.title} href="/meetings/{m.id}" />
    <Value value={m.status} kind="status" states={status} />
    <Meta text={[m.circle, `${date(m.at)}, ${m.at.slice(11, 16)}`]} />
  {:else}
    <Value value="No such meeting" />
  {/if}
</Card>
