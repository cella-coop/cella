<script lang="ts">
  import { Field, Form, Section, Table, type Column } from '@cella/org-ui'
  import { stateTone, type MonthRow, type Months } from '../../shared/models/timesheet.ts'

  // A person's timesheets, a month of each circle they worked for: they
  // submit their own open months, and someone else approves a submitted
  // one, which closes it to new entries of that circle. The `hoursFor`
  // plug, drawn in a host's socket with the person and the months
  // timesheet serves on core's people; none where it served none.
  let { data }: { person: string; data: Months | undefined } = $props()
  const months = $derived(data?.months ?? [])

  const columns: Column<MonthRow>[] = [
    { key: 'month', label: 'Month', kind: 'title', value: (m) => m.month },
    { key: 'circle', label: 'Circle', value: (m) => m.circle },
    { key: 'hours', label: 'Hours', kind: 'number', value: (m) => m.hours },
    { key: 'billable', label: 'Billable', kind: 'number', value: (m) => m.billable },
    {
      key: 'state',
      label: 'State',
      kind: 'badge',
      value: (m) => m.state,
      tone: (m) => stateTone[m.state],
    },
    { key: 'approver', label: 'Approved by', value: (m) => m.approver_name },
  ]
  const choices = (state: MonthRow['state']) =>
    months.filter((m) => m.state === state && m.entries > 0).map((m) => ({ value: m.id, label: `${m.month}, ${m.circle}` }))
  const open = $derived(choices('open'))
  const submitted = $derived(choices('submitted'))
</script>

<Section title="Timesheets" count={months.length}>
  <Table {columns} rows={months} />
  {#if data?.own && open.length}
    <Form action="submit" submit="Submit" tone="quiet" inline>
      <Field label="Month" name="month" options={open} value={open[open.length - 1].value} />
    </Form>
  {:else if data?.acting && !data.own && submitted.length}
    <Form action="approve" submit="Approve" tone="positive" inline>
      <Field label="Month" name="month" options={submitted} value={submitted[submitted.length - 1].value} />
    </Form>
  {/if}
</Section>
