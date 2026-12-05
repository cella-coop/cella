<script lang="ts">
  import { bytes, Button, Card, Chip, icons, Meta, Value } from '@cella/org-ui'
  import { classTone, kinds, type File } from '../../shared/models/file.ts'

  // A file previewed inside a body, by its Ref, through core's embed
  // socket: its name linking to its page, its kind, type and size, and
  // opening its bytes, or that they were erased.
  let { ref, item }: { ref: string; item: File } = $props()
</script>

{#snippet open()}
  <Button href="/files/{item.id}/content" lead={icons.ArrowSquareOut}>Open</Button>
{/snippet}

<Card title="File · {ref}" icon={icons.Paperclip} actions={item.hash ? open : undefined}>
  <Chip label={item.name} href="/files/{item.id}" />
  <Value value={kinds[item.class]} kind="badge" tone={classTone[item.class]} />
  <Meta text={item.hash ? [item.type, bytes(item.size)] : ['its bytes were erased; the record of it stays']} />
</Card>
