<script lang="ts">
  import { Field, Form } from '@cella/org-ui'
  import type { Proposal } from '../../shared/models/proposal.ts'

  // A new proposal, a draft whose drafter is its first author: its
  // title, the circle it belongs to, the assembly unless another is
  // chosen, and the circle that authors it jointly, if any. Its number
  // and its day are the server's; its text is written on its page.
  let { about }: { rows: Proposal[]; about: { circles?: { value: string; label: string }[] } } = $props()

  const circles = $derived(about.circles ?? [])
  const joint = $derived([{ value: '', label: 'Its authors alone' }, ...circles])
</script>

<Form action="draft" submit="Draft proposal">
  <Field label="Title" name="title" required wide />
  <Field label="Circle" name="circle" options={circles} placeholder="The assembly" />
  <Field label="Authored by" name="joint" options={joint} />
</Form>
