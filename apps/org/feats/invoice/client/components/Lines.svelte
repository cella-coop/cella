<script lang="ts">
  import { date, exact, icons, money, Note, Panel, Table, type Column, type Total } from '@cella/org-ui'
  import type { Detail, Lined } from '../../shared/models/invoice.ts'

  // What the invoice bills, line by line, and its totals ruled off under
  // them, in the document's currency: the overview's first panel. An
  // invoice taxed at its destination names its tax sales tax, and says
  // the rate, the jurisdiction and the service it was read from, and the
  // day it was read for.
  let { data }: { data: Detail; id: string } = $props()

  const tax = $derived(data.rated ? 'Sales tax' : 'VAT')
  const lines: Column<Lined>[] = $derived([
    { key: 'description', label: 'Description', kind: 'title', value: (l) => l.description },
    { key: 'quantity', label: 'Quantity', kind: 'number', value: (l) => exact(l.quantity) },
    { key: 'unit_price', label: 'Unit price', kind: 'money', currency: () => data.currency, value: (l) => l.unit_price },
    { key: 'vat_rate', label: tax, kind: 'number', value: (l) => `${exact(l.vat_rate)} %` },
    { key: 'amount', label: 'Amount', kind: 'money', currency: () => data.currency, value: (l) => l.amount },
  ])
  const totals: Total[] = $derived([
    { label: 'Net', value: data.net },
    ...(data.vat === null ? [] : [{ label: tax, value: data.vat }]),
    { label: 'Total', value: data.total, total: true },
  ])
  const rated = $derived(
    data.rated &&
      `Sales tax at ${exact(data.rated.rate)} % for ${data.rated.jurisdiction}${data.rated.code ? ` (${data.rated.code})` : ''}, as ${data.rated.service.toUpperCase()} gave it for ${date(data.rated.day)}.`,
  )
</script>

<Panel title="Lines" icon={icons.Receipt} count={data.lines.length} meta={money(data.total, data.currency)}>
  <Table dense currency={data.currency} columns={lines} rows={data.lines} {totals} />
  {#if rated}
    <Note text={rated} subtle />
  {/if}
</Panel>
