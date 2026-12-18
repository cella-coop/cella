<script lang="ts">
  import { base, Field, Form, Section, Table, sign, type Column } from '@cella/org-ui'
  import type { Posted } from '../../shared/models/posting.ts'

  // The entries the invoice's events posted, and the writes that post
  // more: a payment, the bank debited and clients credited; a void, its
  // credit note, refused by `invoice.voids` once anything was paid. An
  // entry its reader cannot read is a Restricted row after them, its
  // event alone, linking nowhere, keyed by its place, since it shows no
  // id.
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
  const methods = ['transfer', 'card', 'cheque', 'cash'].map((m) => ({ value: m, label: m }))
</script>

<Section title="Postings" count={data.length}>
  <Table {columns} {rows} href={(p: Row) => (p.entry ? `/transactions/${p.entry}` : undefined)} />
</Section>

<Section title="Record a payment">
  <Form action="payment" submit="Record payment">
    <Field label="Received on" name="at" type="date" required />
    <Field label="Amount, {sign()}" name="amount" required />
    <Field label="Method" name="method" options={methods} placeholder="How it was paid" required />
    <Field label="Bank reference" name="reference" required />
  </Form>
</Section>

<Section title="Void">
  <Form action="void" submit="Void and post a credit note" tone="danger" inline>
    <Field label="Why" name="reason" required />
  </Form>
</Section>
