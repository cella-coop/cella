<script lang="ts">
  import { Form } from '@cella/org-ui'
  import type { Expense } from '../../shared/models/expense.ts'

  // The expense's next writes, as its board columns: its member submits a
  // draft; someone else approves or refuses it, within their mandate's
  // limit and month's budget; finance reimburses it once approved. The
  // guards refuse anyone else. Its approve, refusal and reimbursement are
  // verdicts, pending until the notary answers, never predicted.
  let { data }: { data: Expense; id: string } = $props()
</script>

{#if data.status === 'draft'}
  <Form action="submit" submit="Submit" tone="primary" />
{:else if data.status === 'submitted'}
  <Form verdict action="refuse" button submit="Refuse" tone="danger" />
  <Form verdict action="approve" button submit="Approve" tone="positive" />
{:else if data.status === 'approved'}
  <Form verdict action="reimburse" submit="Reimburse" tone="primary" />
{/if}
