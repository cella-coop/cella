<script lang="ts">
  import { Field, Form, Section, Table, type Column } from '@cella/org-ui'
  import type { Receipt } from '../../shared/models/receipt.ts'

  // The receipts attached to the expense, each opening as its file, and
  // another attached; only the expense's member may attach one. A receipt
  // its reader cannot read is a Restricted row after them, linking
  // nowhere, keyed by its place, since it shows no id.
  let { data, id }: { data: { receipts: Receipt[] }; id: string } = $props()

  type Row = Omit<Receipt, 'id'> & { id: string; restricted: boolean }
  const rows = $derived<Row[]>(data.receipts.map((r, n) => ({ ...r, id: r.id ?? `restricted-${n}`, restricted: r.id === null })))

  const columns: Column<Row>[] = [
    { key: 'name', label: 'Receipt', value: (r) => (r.restricted ? 'Restricted' : r.name) },
    { key: 'type', label: 'Type', kind: 'mono', value: (r) => r.type },
    { key: 'uploaded', label: 'Attached', kind: 'date', value: (r) => r.uploaded },
  ]
</script>

<Section title="Receipts" count={data.receipts.length}>
  {#if data.receipts.length}
    <Table {columns} {rows} href={(r: Row) => (r.restricted ? undefined : `/files/${r.id}/content`)} />
  {/if}
  <Form creates action="attach" submit="Attach" tone="quiet" inline>
    <Field label={data.receipts.length ? 'Another receipt' : `A receipt for ${id}`} name="file" type="file" accept="image/*,application/pdf" required />
  </Form>
</Section>
