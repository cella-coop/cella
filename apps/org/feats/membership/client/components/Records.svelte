<script lang="ts">
  import { Field, Form } from '@cella/org-ui'
  import { attachments } from '@cella/org-blob/bindings'
  import type { Membership } from '../../shared/models/member.ts'

  // A member's records on file, core's attachments on their member
  // record, each opening its bytes; on their own page another filed, while
  // they have not left. Drawn only for a member their viewer reads.
  let { data }: { data: Membership; id: string } = $props()
  // Core's attachments block, the plug blob offers.
  const Attachments = attachments.offer
</script>

{#if data.member}
  <Attachments
    title="Records"
    attachments={data.attachments ?? []}
    empty="No records yet: an identity paper, a signed subscription or a certificate is filed here."
  />
  {#if data.own && data.member.status !== 'exited'}
    <Form action="file" submit="File" tone="quiet" inline>
      <Field label="A record" name="record" type="file" required />
    </Form>
  {/if}
{/if}
