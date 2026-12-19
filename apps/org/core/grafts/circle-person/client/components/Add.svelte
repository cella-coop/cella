<script lang="ts">
  import { Field, Form } from '@cella/org-ui'

  // An agent brought in: its name, the address it signs with, which no
  // one holds yet, its operator, whoever answers for it, the viewer where
  // the field is left empty, and its owning circle, the assembly where it
  // is left empty.
  let {}: { rows: unknown[]; about: unknown } = $props()
</script>

<Form action="add" submit="Bring in">
  <Field label="Name" name="name" placeholder="Scribe" required />
  <Field label="Address" name="address" type="email" placeholder="scribe@lanterne.example" required />
  <Field label="Operator" name="operated" placeholder="you, or person:address, role:id or circle:id" wide />
  <Field label="Circle" name="circle" placeholder="the assembly" />
</Form>
