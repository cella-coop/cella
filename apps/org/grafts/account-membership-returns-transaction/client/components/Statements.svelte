<script lang="ts">
  import { base, Section, Table, type Column } from '@cella/org-ui'
  import { distributedTone, type Owed } from '../../shared/models/returns.ts'

  // A member's own statements of the work share, on their page: each
  // year's part, what it employs in shares and what it pays.
  let { data }: { data: Owed[]; id: string } = $props()

  const columns: Column<Owed>[] = [
    { key: 'year', label: 'Year', value: (s) => String(s.year) },
    { key: 'part', label: 'Part', kind: 'money', currency: base, value: (s) => s.part },
    { key: 'capital', label: 'In shares', kind: 'money', currency: base, value: (s) => s.capital },
    { key: 'cash', label: 'Paid', kind: 'money', currency: base, value: (s) => s.cash },
    { key: 'state', label: 'State', kind: 'badge', value: (s) => (s.distributed ? 'distributed' : 'approved'), tone: (s) => distributedTone(s.distributed) },
  ]
</script>

{#if data.length}
  <Section title="Your work share statements" count={data.length}>
    <Table {columns} rows={data} href={(s: Owed) => `/statements/${s.id}`} />
  </Section>
{/if}
