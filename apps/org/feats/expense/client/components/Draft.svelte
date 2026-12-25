<script lang="ts">
  import { Button, decimalOf, Field, Form, icons, Panel, places, sign, type Viewer } from '@cella/org-ui'
  import type { Expense } from '../../shared/models/expense.ts'

  // A draft edited in place, by its claimant alone while it is a draft:
  // the claim's fields as the New form asks them, each filled with what
  // the draft holds, sent whole as the draft is to hold them, its key
  // action the panel's footer. The page shows the edit at once, by
  // expense's own evolve, and a refusal returns it saying why. A submitted
  // claim draws none. Its categories, its VAT's name and each levy its
  // jurisdiction stacks are those a new claim's form offers, each levy
  // filled with the tax the draft bears of it.
  let { data, viewer }: { data: Expense; id: string; viewer?: Viewer | null } = $props()

  const form = $props.id()
  const own = $derived(viewer?.actor === data.member)
  const options = $derived((data.offered?.categories ?? []).map((c) => ({ value: c.code, label: `${c.label}, ${c.code}` })))
  const borne = (levy: string) => typed(data.levies?.find((l) => l.levy === levy)?.cents ?? null)
  const typed = (amount: number | null) => (amount === null ? '' : decimalOf(amount, places(data.currency)))
</script>

{#if own && data.status === 'draft'}
  <Panel title="Draft" icon={icons.PencilSimple}>
    <Form id={form} action="update" submit="Change draft" reset={false} bare>
      <Field label="What for" name="label" value={data.label} required wide />
      <Field label="Spent on" name="day" type="date" value={data.day} required />
      <Field label="Category" name="category" {options} value={data.category} />
      <Field label="Amount before VAT, {sign(data.currency)}" name="net" value={typed(data.net)} required />
      <Field label="Deductible {data.offered?.vat ?? 'VAT'}, {sign(data.currency)}" name="vat" value={typed(data.vat)} placeholder="0" />
      {#each data.offered?.levies ?? [] as levy (levy.levy)}
        <Field label="{levy.name}, {sign(data.currency)}" name={levy.levy} value={borne(levy.levy)} placeholder="0" />
      {/each}
      <Field label="Receipt" name="receipt" value={data.receipt ?? ''} placeholder="a reference, such as the scan's name" />
    </Form>
    {#snippet actions()}
      <Button type="submit" {form} lead={icons.PencilSimple}>Change draft</Button>
    {/snippet}
  </Panel>
{/if}
