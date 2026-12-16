<script lang="ts">
  import { exact, icons, money, Panel, Table, type Column, type Total } from '@cella/org-ui'
  import type { Detail, Lined } from '../../shared/models/invoice.ts'

  // What the invoice bills, line by line, and its totals ruled off under
  // them, in the document's currency: the overview's first panel.
  let { data }: { data: Detail; id: string } = $props()

  const lines: Column<Lined>[] = [
    { key: 'description', label: 'Description', kind: 'title', value: (l) => l.description },
    { key: 'quantity', label: 'Quantity', kind: 'number', value: (l) => exact(l.quantity) },
    { key: 'unit_price', label: 'Unit price', kind: 'money', currency: () => data.currency, value: (l) => l.unit_price },
    { key: 'vat_rate', label: 'VAT', kind: 'number', value: (l) => `${exact(l.vat_rate)} %` },
    { key: 'amount', label: 'Amount', kind: 'money', currency: () => data.currency, value: (l) => l.amount },
  ]
  const totals: Total[] = $derived([
    { label: 'Net', value: data.net },
    ...(data.vat === null ? [] : [{ label: 'VAT', value: data.vat }]),
    { label: 'Total', value: data.total, total: true },
  ])
</script>

<Panel title="Lines" icon={icons.Receipt} count={data.lines.length} meta={money(data.total, data.currency)}>
  <Table dense currency={data.currency} columns={lines} rows={data.lines} {totals} />
</Panel>
