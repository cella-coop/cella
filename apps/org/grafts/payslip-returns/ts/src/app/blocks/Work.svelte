<script lang="ts">
  import { Section, Table, type Column } from '@cella/org-ui'

  // The work share's portion by pay, as it would divide in proportion to
  // what each was paid in the surplus's year; the parts add up to the
  // portion to the cent. Once approved, the parts are the statements'.
  // What each was paid is in the currency of their pay, their part in the
  // distribution's, which need not be the same.
  type Part = { id: string; member: string; basis: number; paid_in: string; amount: number; currency: string }
  let { data }: { data: Part[]; id: string } = $props()

  const columns: Column<Part>[] = [
    { key: 'member', label: 'Member', kind: 'person', value: (p) => p.member },
    { key: 'basis', label: 'Paid that year', kind: 'money', currency: (p) => p.paid_in, value: (p) => p.basis },
    { key: 'amount', label: 'Part', kind: 'money', currency: (p) => p.currency, value: (p) => p.amount },
  ]
</script>

{#if data.length}
  <Section title="Work share by pay, as it would divide" count={data.length}>
    <Table {columns} rows={data} href={(p: Part) => `/people/${p.member}`} />
  </Section>
{/if}
