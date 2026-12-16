<script lang="ts">
  import { exact, icons, money, Panel, Table, type Column, type Total } from '@cella/org-ui'
  import type { Taxed } from '@cella/org-vat'
  import type { Detail, Lined } from '../../shared/models/bill.ts'

  // What the bill charges, line by line, its VAT by rate, and its totals
  // ruled off under them, in the bill's currency: the overview's first panel.
  let { data }: { data: Detail; id: string } = $props()

  const lines: Column<Lined>[] = [
    { key: 'description', label: 'Description', kind: 'title', value: (l) => l.description },
    { key: 'quantity', label: 'Quantity', kind: 'number', value: (l) => exact(l.quantity) },
    { key: 'unit_price', label: 'Unit price', kind: 'money', currency: () => data.currency, value: (l) => l.unit_price },
    { key: 'vat_rate', label: 'VAT', kind: 'number', value: (l) => `${exact(l.vat_rate)} %` },
    { key: 'amount', label: 'Amount', kind: 'money', currency: () => data.currency, value: (l) => l.amount },
  ]
  const taxed: Column<Taxed & { id: string }>[] = [
    { key: 'rate', label: 'VAT rate', kind: 'number', value: (t) => `${exact(t.rate)} %` },
    { key: 'base', label: 'Base', kind: 'money', currency: () => data.currency, value: (t) => t.base },
    { key: 'tax', label: 'VAT', kind: 'money', currency: () => data.currency, value: (t) => t.tax },
  ]
  const rates = $derived(data.taxed.map((t) => ({ ...t, id: t.rate })))
  const totals: Total[] = $derived([
    { label: 'Before VAT', value: data.net },
    ...(data.vat === null ? [] : [{ label: 'VAT', value: data.vat }]),
    { label: 'Total', value: data.total, total: true },
  ])
</script>

<Panel title="Lines" icon={icons.Receipt} count={data.lines.length} meta={money(data.total, data.currency)}>
  <Table dense currency={data.currency} columns={lines} rows={data.lines} totals={rates.length > 1 ? [] : totals} />
  {#if rates.length > 1}<Table dense currency={data.currency} columns={taxed} rows={rates} {totals} />{/if}
</Panel>
