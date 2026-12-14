<script lang="ts">
  import { Card, Chip, Meta, Value, date } from '@cella/org-ui'
  import { closedTone, type Motion } from '../../shared/models/motion.ts'

  // A motion drawn as a card inside a body, by its Ref, through core's
  // embed socket: its title, circle, author, method and where it stands,
  // linking to its page, from what its reader reads of it.
  let { ref, item }: { ref: string; item: Motion } = $props()
</script>

<Card title="Motion · {ref}">
  <Chip label={item.title} href="/motions/{item.id}" />
  <Value value={item.closed ? `closed ${date(item.closed)}` : `open until ${date(item.deadline)}`} kind="badge" tone={closedTone(item.closed)} />
  <Meta text={[item.circleName, `put by ${item.authorName}`, item.method]} />
</Card>
