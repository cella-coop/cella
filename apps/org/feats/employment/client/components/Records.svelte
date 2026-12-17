<script lang="ts">
  import { Field, Form } from '@cella/org-ui'
  import { attachments } from '@cella/org-blob/bindings'
  import type { Employment } from '../../shared/models/worker.ts'

  // A worker's employment records, core's attachments on their record,
  // each opening its bytes, and another attached; whoever hires attaches
  // them. Drawn only for a worker their viewer reads.
  let { data }: { data: Employment; id: string } = $props()
  // Core's attachments block, the plug blob offers.
  const Attachments = attachments.offer
</script>

{#if data.worker}
  <Attachments
    title="Employment records"
    attachments={data.attachments ?? []}
    empty="No employment records yet: the contract, its amendments and the papers of the hire are attached here."
  />
  <Form creates action="attach" submit="Attach" tone="quiet" inline>
    <Field label="A record" name="record" type="file" required />
  </Form>
{/if}
