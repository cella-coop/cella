<script lang="ts">
  import { Field, Form } from '@cella/org-ui'
  import type { Offered, Project } from '../../shared/models/project.ts'

  // A new project, started on the verdict date; its id is its title's
  // slug, and its circle the one chosen, by its id, the assembly where
  // none is. Its budget, milestones and contact are set on its page.
  let { about }: { rows: Project[]; about: Offered } = $props()

  const circles = $derived(about.circles.map((c) => ({ value: c.id, label: c.name })))
</script>

<Form action="create" submit="Start project">
  <Field label="Title" name="title" required wide />
  <Field label="Circle" name="circle" options={circles} placeholder="The assembly" />
  <Field label="Due" name="due" type="date" />
  <Field label="Summary" name="summary" rows={3} wide />
</Form>
