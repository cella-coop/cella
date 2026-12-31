<script lang="ts">
  import { Field, Form, sign } from '@cella/org-ui'
  import type { Expense, Offered } from '../../shared/models/expense.ts'

  // A new expense, the acting member's own, as a draft: what it was for,
  // its category, its amount before VAT, the deductible VAT and the tax of
  // each levy its jurisdiction stacks on it, as Quebec's QST on the GST,
  // each typed as its receipt prints it, and a reference to its receipt
  // until receipts are stored as files. Its categories are those its
  // jurisdiction charges an expense to, its first the default.
  let { about }: { rows: Expense[]; about: Offered } = $props()

  const options = $derived(about.categories.map((c) => ({ value: c.code, label: `${c.label}, ${c.code}` })))
</script>

<Form action="capture" submit="Add expense">
  <Field label="What for" name="label" required wide />
  <Field label="Spent on" name="day" type="date" value={about.today} required />
  <Field label="Category" name="category" {options} value={options[0].value} />
  <Field label="Amount before VAT, {sign()}" name="net" required />
  <Field label="Deductible {about.vat}, {sign()}" name="vat" placeholder="0" />
  {#each about.levies as levy (levy.levy)}
    <Field label="{levy.name}, {sign()}" name={levy.levy} placeholder="0" />
  {/each}
  <Field label="Receipt" name="receipt" placeholder="a reference, such as the scan's name" />
</Form>
