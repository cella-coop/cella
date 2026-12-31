<script lang="ts">
  import { Field, Form, sign } from '@cella/org-ui'
  import type { Expense, Offered } from '@cella/org-expense/models'

  // A new expense, the acting member's own, as a draft, with its receipt
  // if they have it to hand: a photo or a scan, kept as a file. Its taxes
  // are typed as expense's own form types them, levy by levy, and its
  // categories are those its jurisdiction charges an expense to.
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
  <Field label="Receipt" name="file" type="file" accept="image/*,application/pdf" />
</Form>
