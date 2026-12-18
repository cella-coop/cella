<script lang="ts">
  import { figuresIn, Section, Stats, Table, type Column } from '@cella/org-ui'
  import type { Spent } from '../../shared/models/rebill.ts'

  // What the project's members spent for it, to bill on to its client:
  // its totals, every expense's, and the expenses its reader reads. One
  // its reader cannot read is a Restricted row after them, linking
  // nowhere, keyed by its place, since it shows no id.
  let { data }: { data: Spent; id: string } = $props()

  type Row = Omit<Spent['expenses'][number], 'id'> & { id: string; restricted: boolean }
  const rows = $derived<Row[]>(data.expenses.map((e, n) => ({ ...e, id: e.id ?? `restricted-${n}`, restricted: e.id === null })))

  const columns: Column<Row>[] = [
    { key: 'label', label: 'Expense', value: (e) => (e.restricted ? 'Restricted' : e.label) },
    { key: 'day', label: 'Spent on', kind: 'date', value: (e) => e.day },
    { key: 'total', label: 'Amount', kind: 'money', currency: (e) => e.currency ?? undefined, value: (e) => e.total },
    { key: 'status', label: 'Status', kind: 'badge', value: (e) => e.status },
  ]
</script>

<Section title="Expenses to bill on" count={data.expenses.length}>
  {#if data.expenses.length}
    <Stats items={[...figuresIn('Approved', data.approved), ...figuresIn('Pending', data.pending)]} />
  {/if}
  <Table {columns} {rows} href={(e: Row) => (e.restricted ? undefined : `/expenses/${e.id}`)} empty="No expenses for this project yet: a claim billed on to it shows here." />
</Section>
