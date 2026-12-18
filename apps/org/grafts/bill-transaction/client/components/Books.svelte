<script lang="ts">
  import { base, Section, Table, type Column } from '@cella/org-ui'
  import type { Posted } from '../../shared/models/posting.ts'

  // The entries the bill's approval and payment posted: its charge, the
  // category and deductible VAT against the supplier; its payment, the
  // supplier against the bank. An entry its reader cannot read is a
  // Restricted row after them, its event alone, linking nowhere, keyed by
  // its place, since it shows no id.
  let { data }: { data: Posted[]; id: string } = $props()

  type Row = Omit<Posted, 'id'> & { id: string }
  const rows = $derived<Row[]>(data.map((p, n) => ({ ...p, id: p.id ?? `restricted-${n}` })))

  const columns: Column<Row>[] = [
    { key: 'entry', label: 'Entry', kind: 'mono', value: (p) => p.entry ?? 'Restricted' },
    { key: 'event', label: 'Event', value: (p) => p.event },
    { key: 'date', label: 'Date', kind: 'date', value: (p) => p.date },
    { key: 'account', label: 'Account', kind: 'mono', value: (p) => p.account },
    { key: 'debit', label: 'Debit', kind: 'money', currency: base, value: (p) => (p.side === 'debit' ? p.cents : null) },
    { key: 'credit', label: 'Credit', kind: 'money', currency: base, value: (p) => (p.side === 'credit' ? p.cents : null) },
  ]
</script>

<Section title="Postings" count={data.length}>
  <Table {columns} {rows} href={(p: Row) => (p.entry ? `/transactions/${p.entry}` : undefined)} />
</Section>
