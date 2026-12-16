<script lang="ts">
  import { base, decimalOf, Empty, icons, Panel, percent, Stats, Table, type Column } from '@cella/org-ui'
  import type { Drawn } from '../../shared/models/report.ts'
  import { marginTone, watchedTone, watchTone, type Margin, type Margins } from '../../shared/models/margin.ts'

  // Each project's margin on the scope's day, its burn and its forecasts,
  // under the margin, the time cost and how many projects are watched,
  // and when a project is watched in its footer, in one panel.
  let { data }: { data: Drawn<Margins>; id: string } = $props()

  const columns: Column<Margin>[] = [
    { key: 'title', label: 'Project', value: (m) => m.title },
    { key: 'watch', label: 'Watch', kind: 'badge', value: (m) => m.watch, tone: (m) => watchTone[m.watch] },
    { key: 'invoiced', label: 'Invoiced', kind: 'money', currency: base, value: (m) => m.invoiced },
    { key: 'cost', label: 'Time cost', kind: 'money', currency: base, value: (m) => m.cost },
    { key: 'margin', label: 'Margin', kind: 'money', currency: base, value: (m) => m.margin, tone: (m) => marginTone(m.margin) },
    { key: 'percent', label: '%', kind: 'number', value: (m) => m.percent },
    { key: 'burn', label: 'Burn %', kind: 'number', value: (m) => m.burn },
    { key: 'landing', label: 'At completion', kind: 'money', currency: base, value: (m) => m.landing },
  ]
  // A table keys its rows by id: a project's.
  // Each project's margin and cost are in the base: what it invoiced is
  // `invoice_project.totals`', its invoices in the base alone, and its time
  // is priced at rates held to the base, so the panel sums like with like.
  const live = $derived((data.drawn?.projects ?? []).map((m) => ({ ...m, id: m.project })))
  const watched = $derived(live.filter((m) => m.watch !== 'on track' && m.watch !== 'archived').length)
</script>

{#snippet watching()}
  {#if data.drawn?.threshold}
    A project is watched once its billable time has spent {percent(decimalOf(data.drawn.threshold.burn, 2))} of its budget while under way, once its spend at completion passes its budget, or once its margin keeps less than {percent(decimalOf(data.drawn.threshold.margin, 2))} of what it invoiced.
  {/if}
{/snippet}

{#if data.report.kind === 'margins'}
  <Panel
    title={data.drawn ? `Projects on ${data.drawn.day}` : 'Project margins'}
    icon={icons.ChartLine}
    count={data.drawn ? live.length : undefined}
    help={data.drawn?.threshold ? watching : undefined}
  >
    {#if data.drawn}
      <Stats
        items={[
          { label: 'Margin', currency: base, value: live.reduce((s, m) => s + m.margin, 0), kind: 'money' },
          { label: 'Time cost', currency: base, value: live.reduce((s, m) => s + m.cost, 0), kind: 'money' },
          { label: 'To watch', value: watched, kind: 'number', tone: watchedTone(watched) },
        ]}
      />
      <Table dense {columns} rows={live} href={(m: Margin) => `/projects/${m.project}`} />
    {:else}
      <Empty text={data.failed ?? 'Nothing to draw.'} />
    {/if}
  </Panel>
{/if}
