<script lang="ts">
  import { base, Section, Table, type Column } from '@cella/org-ui'
  import type { Posted } from '../../shared/models/posting.ts'

  // The entries the bill's approval and payment posted: its charge, the
  // category and deductible VAT against the supplier; its payment, the
  // supplier against the bank.
  let { data }: { data: Posted[]; id: string } = $props()

  const columns: Column<Posted>[] = [
    { key: 'entry', label: 'Entry', kind: 'mono', value: (p) => p.entry },
    { key: 'event', label: 'Event', value: (p) => p.event },
    { key: 'date', label: 'Date', kind: 'date', value: (p) => p.date },
    { key: 'account', label: 'Account', kind: 'mono', value: (p) => p.account },
    { key: 'debit', label: 'Debit', kind: 'money', currency: base, value: (p) => (p.side === 'debit' ? p.cents : null) },
    { key: 'credit', label: 'Credit', kind: 'money', currency: base, value: (p) => (p.side === 'credit' ? p.cents : null) },
  ]
</script>

<Section title="Postings" count={data.length}>
  <Table {columns} rows={data} href={(p: Posted) => `/transactions/${p.entry}`} />
</Section>
