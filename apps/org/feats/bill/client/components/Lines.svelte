<script lang="ts">
  import { exact, icons, money, Panel, Table, type Column, type Total } from '@cella/org-ui'
  import type { Detail, Lined } from '../../shared/models/bill.ts'

  // What the bill charges, line by line, its VAT by rate, and its totals
  // ruled off under them, in the bill's currency: the overview's first
  // panel. Where its jurisdiction stacks a levy on the VAT, as Quebec's
  // QST on the GST, each levy is a column of its own beside the VAT's, and
  // its tax is read by levy and rate, each by the name it prints.
  let { data }: { data: Detail; id: string } = $props()

  type Rate = Detail['taxed'][number] & { id: string }

  const levies = $derived([...new Map(data.taxed.filter((t) => t.levy !== 'vat').map((t) => [t.levy, t.name])).entries()])
  const vat = $derived(levies.length ? (data.taxed.find((t) => t.levy === 'vat')?.name ?? 'VAT') : 'VAT')
  const rate = (l: Lined, levy: string) => {
    const s = l.stacked.find((x) => x.levy === levy)
    return s ? `${exact(s.rate)} %` : ''
  }
  const lines: Column<Lined>[] = $derived([
    { key: 'description', label: 'Description', kind: 'title', value: (l) => l.description },
    { key: 'quantity', label: 'Quantity', kind: 'number', value: (l) => exact(l.quantity) },
    { key: 'unit_price', label: 'Unit price', kind: 'money', currency: () => data.currency, value: (l) => l.unit_price },
    { key: 'vat_rate', label: vat, kind: 'number', value: (l) => `${exact(l.vat_rate)} %` },
    ...levies.map(([levy, name]): Column<Lined> => ({ key: `${levy}_rate`, label: name, kind: 'number', value: (l) => rate(l, levy) })),
    { key: 'amount', label: 'Amount', kind: 'money', currency: () => data.currency, value: (l) => l.amount },
  ])
  const taxed: Column<Rate>[] = $derived([
    ...(levies.length ? [{ key: 'levy', label: 'Tax', kind: 'title', value: (t: Rate) => t.name } satisfies Column<Rate>] : []),
    { key: 'rate', label: levies.length ? 'Rate' : 'VAT rate', kind: 'number', value: (t) => `${exact(t.rate)} %` },
    { key: 'base', label: 'Base', kind: 'money', currency: () => data.currency, value: (t) => t.base },
    { key: 'tax', label: levies.length ? 'Tax' : 'VAT', kind: 'money', currency: () => data.currency, value: (t) => t.tax },
  ])
  const rates = $derived(data.taxed.map((t) => ({ ...t, id: `${t.levy} ${t.rate}` })))
  const totals: Total[] = $derived([
    { label: levies.length ? 'Before tax' : 'Before VAT', value: data.net },
    ...(data.vat === null ? [] : [{ label: levies.length ? 'Tax' : 'VAT', value: data.vat }]),
    { label: 'Total', value: data.total, total: true },
  ])
</script>

<Panel title="Lines" icon={icons.Receipt} count={data.lines.length} meta={money(data.total, data.currency)}>
  <Table dense currency={data.currency} columns={lines} rows={data.lines} totals={rates.length > 1 ? [] : totals} />
  {#if rates.length > 1}<Table dense currency={data.currency} columns={taxed} rows={rates} {totals} />{/if}
</Panel>
