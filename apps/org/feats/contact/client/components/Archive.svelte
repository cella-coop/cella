<script lang="ts">
  import { Form } from '@cella/org-ui'
  import type { Contact } from '../../shared/models/contact.ts'

  // Archiving hides the contact from lists; it stays for the books.
  let { data }: { data: Contact; id: string } = $props()
</script>

{#if !data.archived}
  <Form action="archive" submit="Archive" tone="quiet" />
{/if}
