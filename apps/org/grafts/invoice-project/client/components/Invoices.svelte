<script lang="ts">
  import { figuresIn, Section, Stats, Table, type Column } from '@cella/org-ui'
  import type { Billed, Invoiced } from '../../shared/models/charge.ts'

  // The invoices that bill this project's work, and what they bill net.
  // An invoice its reader cannot read is a Restricted row after them,
  // linking nowhere, keyed by its place, since it shows no id.
  let { data }: { data: Invoiced; id: string } = $props()

  type Row = Omit<Billed, 'id'> & { id: string; restricted: boolean }
  const rows = $derived<Row[]>(data.invoices.map((i, n) => ({ ...i, id: i.id ?? `restricted-${n}`, restricted: i.id === null })))

  const columns: Column<Row>[] = [
    { key: 'id', label: 'Invoice', kind: 'title', value: (i) => (i.restricted ? 'Restricted' : i.id) },
    { key: 'label', label: 'Label', value: (i) => i.label },
    { key: 'issued', label: 'Issued', kind: 'date', value: (i) => i.issued },
    { key: 'net', label: 'Net', kind: 'money', currency: (i) => i.currency ?? undefined, value: (i) => i.net },
    { key: 'voided', label: 'Voided', kind: 'date', value: (i) => i.voided },
  ]
</script>

<Section title="Invoices" count={data.invoices.length}>
  <Stats items={figuresIn('Net', data.nets)} />
  <Table {columns} {rows} href={(i: Row) => (i.restricted ? undefined : `/invoices/${i.id}`)} />
</Section>
