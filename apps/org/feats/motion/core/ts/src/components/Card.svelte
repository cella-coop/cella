<script lang="ts">
  import { Card, Chip, Meta, Value, date } from '@cella/org-ui'
  import { closedTone, type Summary } from '../models/motion.ts'

  // A motion drawn as a card where another slice shows it, inside a
  // document or a meeting's minutes: its title, author, method and where it
  // stands, linking to its page. The slice hands the motions it read.
  let { ref, data }: { ref: string; data: { motions: Summary[] } } = $props()
  const d = $derived(data.motions.find((x) => x.id === ref))
</script>

<Card title="Motion · {ref}">
  {#if d}
    <Chip label={d.title} href="/motions/{d.id}" />
    <Value value={d.closed ? `closed ${date(d.closed)}` : `open until ${date(d.deadline)}`} kind="badge" tone={closedTone(d.closed)} />
    <Meta text={[d.circleName, `put by ${d.authorName}`, d.method]} />
  {:else}
    <Value value="No such motion" />
  {/if}
</Card>
