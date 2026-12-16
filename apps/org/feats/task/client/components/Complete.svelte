<script lang="ts">
  import { Form } from '@cella/org-ui'
  import { define } from '@cella/org-field/bindings'
  import type { Task } from '../../shared/models/task.ts'
  import { socket } from '../../shared/models/fields.ts'

  // Completing the task, beside its header; its status is the page's
  // property, changed in its popover, where done is the same completion.
  // Beside it, core field's form defining another custom field on its
  // circle's tasks, of a type its socket accepts.
  let { data }: { data: Task; id: string } = $props()
  // Core field's form, the plug field offers.
  const Define = define.offer
</script>

{#if data.status !== 'done'}
  <Form action="complete" submit="Complete" tone="primary" />
{/if}
<Define {socket} />
