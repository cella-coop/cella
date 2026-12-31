<script lang="ts">
  import { Button, verb, Field, Form, sign } from '@cella/org-ui'
  import type { Issuing, Listed } from '../../shared/models/invoice.ts'
  import { useIssue } from '../hooks/useIssue.ts'

  // A new invoice: numbered next in its series by the server, dated on the
  // verdict, its amounts computed in SQL from its lines. Where the coop's
  // data taxes a sale at its destination, it asks where the sale is
  // delivered, and a line whose rate is left empty takes the sales tax
  // read there. Each levy stacked on the VAT takes a rate of its own,
  // its standard one unless another is typed.
  let { about }: { rows: Listed[]; about: Issuing } = $props()

  // The coop's VAT, its first levy, and each levy its jurisdiction stacks
  // on it, as Quebec's QST on the GST, a rate of its own on each line.
  const vat = $derived(about.levies[0])
  const stacked = $derived(about.levies.slice(1))

  const issue = useIssue()
  const series = $derived(about.series.map((s) => ({ value: s.name, label: `${s.name}, next ${String(s.next).padStart(4, '0')}` })))
</script>

<Form action="issue" submit="Issue invoice">
  <Field label="Series" name="series" options={series} />
  <Field label="Bill to" name="bill_to" list={about.billed} required />
  <Field label="Billing address" name="bill_address" rows={2} placeholder="8 place du Marché, 93100 Montreuil" required wide />
  <Field label="Label" name="label" required wide />
  <Field label="Due (30 days if empty)" name="due" type="date" />
  {#if about.destination}
    <Field label="Delivered to, street" name="destination_street" placeholder="1418 Linden Street" wide />
    <Field label="City" name="destination_city" placeholder="Oakland" />
    <Field label="ZIP code" name="destination_zip" placeholder="94607" />
  {/if}
  {#each issue.lines as line, i (line.key)}
    <Field label="Line {i + 1}" name="description" placeholder="Description" required wide />
    <Field label="Quantity" name="quantity" value="1" required />
    <Field label="Unit price, {sign()}" name="unit_price" placeholder="1200.00" required />
    {#if about.destination}
      <Field label="Sales tax % (empty: at delivery)" name="vat_rate" />
    {:else}
      <Field label="{vat?.name ?? 'VAT'} %" name="vat_rate" value={vat?.standard} required />
    {/if}
    {#each stacked as levy (levy.levy)}
      <Field label="{levy.name} %" name="{levy.levy}_rate" value={levy.standard} />
    {/each}
    {#if issue.lines.length > 1}
      <Button lead={verb('Remove line')} onclick={() => issue.remove(line.key)}>Remove line</Button>
    {/if}
  {/each}
  <Button lead={verb('Add a line')} onclick={() => issue.add()}>Add a line</Button>
</Form>
