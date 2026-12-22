<script lang="ts">
  import { base, exact, Field, Form, Section, Stats, Table, type Column } from '@cella/org-ui'
  import type { Time } from '../../shared/models/booking.ts'
  import { useLog } from '../hooks/useLog.ts'

  // The project's time: its hours and what its billable hours spent of the
  // budget, or that they are withheld from the reader or why they could
  // not be read, who worked them, the latest entries, one its reader
  // cannot read Restricted, and logging time against it as the acting
  // member, for the circle they name among those they sat in on the
  // entry's day.
  let { data }: { data: Time; id: string } = $props()

  const log = useLog(() => data)

  type Who = Time['members'][number]
  type Row = Time['entries'][number]

  const people: Column<Who>[] = [
    { key: 'member', label: 'Member', kind: 'person', value: (m) => m.member },
    { key: 'hours', label: 'Hours', kind: 'number', value: (m) => m.hours },
    { key: 'billable', label: 'Billable', kind: 'number', value: (m) => m.billable },
  ]
  const latest: Column<Row>[] = [
    { key: 'day', label: 'Day', kind: 'date', value: (e) => e.day },
    { key: 'member', label: 'Member', kind: 'person', value: (e) => e.member },
    { key: 'hours', label: 'Hours', kind: 'number', value: (e) => e.hours },
    // An entry its reader cannot read: Restricted, its day, member and
    // hours none, linking nowhere.
    { key: 'billable', label: 'Kind', kind: 'badge', value: (e) => (e.id === null ? 'Restricted' : e.billable ? 'billable' : 'internal') },
  ]
  const kinds = [
    { value: 'billable', label: 'billable' },
    { value: 'internal', label: 'internal' },
  ]
</script>

<Section title="Time" meta={data.failed ? `Totals not read: ${data.failed}` : data.withheld ? 'Totals withheld: too few people logged time on it for open books to share them' : null}>
  <Stats
    items={[
      { label: 'Hours', value: exact(data.hours), kind: 'number' },
      { label: 'Billable', value: exact(data.billable), kind: 'number' },
      { label: 'Spent of the budget', currency: base, value: data.spent, kind: 'money' },
      { label: 'Rate an hour', currency: base, value: data.hourly, kind: 'money' },
    ]}
  />
  {#if !data.archived}
    <Form creates action="log" submit="Log time" tone="quiet" inline>
      <Field label="Day" name="day" type="date" bind:value={() => log.day, (v) => (log.day = String(v ?? ''))} required />
      <Field label="Hours" name="hours" placeholder="7" required />
      <Field label="Kind" name="billable" options={kinds} value="billable" />
      {#if log.circles.length}
        <Field label="Circle" name="circle" options={log.circles.map((c) => ({ value: c.id, label: c.name }))} value={log.circles[0].id} />
      {/if}
      <Field label="Note" name="note" />
    </Form>
  {/if}
</Section>

<Section title="By member" count={data.members.length}>
  <Table columns={people} rows={data.members} href={(m: Who) => `/people/${m.member}`} />
</Section>

<Section title="Latest entries" count={data.entries.length}>
  <Table columns={latest} rows={data.entries} href={(e: Row) => (e.id === null ? undefined : `/timesheets/${e.id}`)} />
</Section>
