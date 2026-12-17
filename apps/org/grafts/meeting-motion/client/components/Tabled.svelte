<script lang="ts">
  import { date, Field, Form, Section, Table, type Column } from '@cella/org-ui'
  import type { OnMeeting, Tabled } from '../../shared/models/tabled.ts'

  // The motions the agenda tables, by the item that tables each, and
  // where each stands, a motion its reader does not read Restricted; and
  // while the meeting is scheduled, tabling an open one as a new item,
  // named by its member.
  let { data }: { data: OnMeeting; id: string } = $props()

  const columns: Column<Tabled>[] = [
    { key: 'n', label: 'Item', kind: 'number', value: (t) => t.n },
    { key: 'title', label: 'Title', value: (t) => t.title },
    { key: 'name', label: 'Motion', kind: 'title', value: (t) => (t.motion ? `${t.motion.id}, ${t.motion.title}` : 'Restricted') },
    { key: 'circle', label: 'Circle', value: (t) => t.motion?.circle ?? null },
    {
      key: 'state',
      label: 'Stands',
      kind: 'badge',
      value: (t) => (!t.motion ? null : t.motion.closed ? `closed ${date(t.motion.closed)}` : `open until ${date(t.motion.deadline)}`),
      tone: (t) => (t.motion?.closed ? 'neutral' : 'accent'),
    },
  ]
  const open = $derived(data.motions.filter((d) => !d.closed).map((d) => ({ value: d.id, label: `${d.id}, ${d.title}` })))
</script>

<Section title="Motions tabled" count={data.tabled.length}>
  <Table {columns} rows={data.tabled} href={(t: Tabled) => (t.motion ? `/motions/${t.motion.id}` : undefined)} />
  {#if data.open && open.length}
    <Form action="table" submit="Table motion" tone="quiet" inline>
      <Field label="Motion" name="motion" options={open} value={open[0].value} />
      <Field label="Item" name="title" required />
      <Field label="Presenter" name="presenter" />
      <Field label="Minutes" name="minutes" type="number" />
    </Form>
  {/if}
</Section>
