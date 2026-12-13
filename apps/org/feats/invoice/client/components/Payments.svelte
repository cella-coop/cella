<script lang="ts">
  import { date, Empty, icons, Panel, Stats, Table, type Column } from '@cella/org-ui'
  import { standing, standingTone, type Detail, type Received } from '../../shared/models/invoice.ts'

  // Where the invoice stands: what was received for it and what is still
  // owed, its standing and when it falls due at the panel's head.
  let { data }: { data: Detail; id: string } = $props()

  const it = $derived(standing(data))
  const payments: Column<Received>[] = [
    { key: 'at', label: 'Received', kind: 'date', value: (p) => p.at },
    { key: 'reference', label: 'Reference', kind: 'mono', value: (p) => p.reference },
    { key: 'method', label: 'Method', value: (p) => p.method },
    { key: 'amount', label: 'Amount', kind: 'money', currency: () => data.currency, value: (p) => p.amount },
  ]
</script>

<Panel title="Payments" icon={icons.Money} count={data.payments.length} status={{ label: it, tone: standingTone[it] }} meta={data.voided ? null : `due ${date(data.due)}`}>
  <Stats
    items={[
      { label: 'Paid', currency: data.currency, value: data.paid, kind: 'money' },
      { label: 'Owed', currency: data.currency, value: data.owed, kind: 'money', tone: data.overdue ? 'warning' : undefined },
      ...(data.credit ? [{ label: 'Credit owed back', currency: data.currency, value: data.credit, kind: 'money' as const }] : []),
    ]}
  />
  {#if data.payments.length}
    <Table dense columns={payments} rows={data.payments} />
  {:else}
    <Empty text="Nothing received for it yet." />
  {/if}
</Panel>
