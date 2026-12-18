<script lang="ts">
  import { date, Field, Form, Section, Table, type Column } from '@cella/org-ui'
  import type { Text, Texts } from '../../shared/models/reading.ts'

  // Joining's reading: each text the coop adopted, in its binding
  // version, and whether the member has read it; a member marks their own.
  // A reading of a version its reader cannot read is a Restricted row
  // after them, linking nowhere, keyed by its place, since it shows no id.
  let { data }: { data: Texts; id: string } = $props()

  type Row = Omit<Text, 'id'> & { id: string }
  const rows = $derived<Row[]>(data.texts.map((t, n) => ({ ...t, id: t.id ?? `restricted-${n}` })))

  const columns: Column<Row>[] = [
    { key: 'step', label: 'Step', value: (t) => (t.title === null ? 'Restricted' : `Read ${t.title}`) },
    { key: 'state', label: 'State', kind: 'badge', value: (t) => (t.read ? 'done' : 'to do'), tone: (t) => (t.read ? 'positive' : 'accent') },
    { key: 'what', label: 'What', value: (t) => (t.read ? `${t.version ?? 'Restricted'}, read ${date(t.read)}` : `${t.version}, adopted ${date(t.adopted)}`) },
  ]
  const unread = $derived(data.texts.flatMap((t) => (t.read || t.version === null || t.title === null ? [] : [{ value: t.version, label: t.title }])))
</script>

<Section title="Texts">
  <Table {columns} {rows} href={(t: Row) => (t.document === null ? undefined : `/documents/${t.document}`)} empty="The coop has adopted no text yet." />
  {#if data.own && unread.length}
    <Form action="read" submit="Mark read" tone="quiet" inline>
      <Field label="Text" name="version" options={unread} value={unread[0].value} />
    </Form>
  {/if}
</Section>
