<script lang="ts">
  import { Field, Form } from '@cella/org-ui'
  import type { Socket } from '../../shared/models/field.ts'

  // Defines another custom field on the page's kind of records, in its
  // circle, of a type its socket accepts: core's field form, which a feat
  // with a field socket mounts on its records' pages. Whoever holds
  // arrange-features over the circle may; the write says so to anyone
  // else.
  let { socket }: { socket: Socket } = $props()

  const options = $derived(socket.types.map((t) => ({ value: t, label: t })))
</script>

<Form action="define" submit="Add field" tone="quiet" inline>
  <Field label="Field" name="name" required />
  <Field label="Type" name="type" {options} value={options[0]?.value} />
</Form>
