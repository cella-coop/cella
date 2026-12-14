<script lang="ts">
  import { Button, verb, Note, Section, Table, base, decimalOf, money, places, type Column } from '@cella/org-ui'
  import { verifiedTone, type Figure } from '../../shared/models/returns.ts'

  // A year's return to the federation: each figure, the law it answers
  // to and whether that was checked, and the whole as CSV to file.
  let { data, id }: { data: Figure[]; id: string } = $props()

  const shown = (f: Figure) => (f.unit === 'cents' ? money(f.value, base) : f.unit === 'percent' ? `${f.value} %` : (f.value ?? ''))
  const columns: Column<Figure>[] = [
    { key: 'label', label: 'Figure', value: (f) => f.label },
    { key: 'value', label: 'Value', value: shown },
    { key: 'source', label: 'Source', value: (f) => f.source },
    { key: 'verified', label: 'Checked', kind: 'badge', value: (f) => (f.verified ? 'checked' : 'unverified'), tone: (f) => verifiedTone(f.verified) },
  ]
  const cell = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`
  const csv = $derived(
    [
      ['figure', 'label', 'value', 'unit', 'source', 'checked'],
      ...data.map((f) => [f.id, f.label, f.unit === 'cents' ? decimalOf(f.value, places(base)) : f.value, f.unit === 'cents' ? base : f.unit, f.source, f.verified ? 'yes' : 'no']),
    ]
      .map((row) => row.map(cell).join(','))
      .join('\r\n'),
  )
</script>

<Section title="Return to the federation" count={data.length}>
  <Table {columns} rows={data} empty="The return is drawn up once the year's surplus is distributed." />
  {#if data.length}
    <Note text="Which figures the CG SCOP’s annual return and its cooperative review ask for is not verified against their forms; the figures marked unverified are offered, not required." />
    <Button lead={verb('Export CSV')} href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download={`${id}-return.csv`}>Export CSV</Button>
  {/if}
</Section>
