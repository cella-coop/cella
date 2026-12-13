<script lang="ts">
  import { icons, Panel, Table, type Column, type Tone } from '@cella/org-ui'
  import type { OnProposal, Outcome, Weigher } from '../../shared/models/consideration.ts'

  // The motions that weighed a proposal, newest first, a panel of its
  // overview: each by its title, the revision it weighed, whether it was
  // put to adopt or to choose among, and where the proposal stood by it,
  // so a proposal not adopted months ago shows what came of it.
  let { data }: { data: OnProposal; id: string } = $props()

  const tones: Record<Outcome, Tone> = { weighing: 'accent', adopted: 'positive', 'not adopted': 'neutral' }
  const columns: Column<Weigher>[] = [
    { key: 'motionTitle', label: 'Motion', kind: 'title', value: (w) => w.motionTitle },
    { key: 'motion', label: 'Id', kind: 'mono', value: (w) => w.motion },
    { key: 'revision', label: 'Weighed', kind: 'mono', value: (w) => `@${w.revision}` },
    { key: 'adopts', label: 'Put', value: (w) => (w.adopts ? 'to adopt' : 'to choose among') },
    { key: 'outcome', label: 'Outcome', kind: 'badge', value: (w) => w.outcome, tone: (w) => tones[w.outcome] },
    { key: 'closed', label: 'Closed', kind: 'date', value: (w) => w.closed },
  ]
</script>

{#if data.weighed.length}
  <Panel title="Motions" icon={icons.Scales} count={data.weighed.length}>
    <Table dense {columns} rows={data.weighed} href={(w: Weigher) => `/motions/${w.motion}`} />
  </Panel>
{/if}
