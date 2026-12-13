<script lang="ts">
  import { icons, Panel, type Tone } from '@cella/org-ui'
  import { Reader } from '@cella/org-body/app'
  import type { OnMotion, Outcome } from '../../shared/models/consideration.ts'

  // The proposals a motion weighs, each in full at the revision it weighs,
  // the one it adopts first, so its members read them one after another
  // before they give a stance: each with what changed in that revision,
  // its day, and whether its authors have revised it since.
  let { data }: { data: OnMotion; id: string } = $props()

  const tones: Record<Outcome, Tone> = { weighing: 'accent', adopted: 'positive', 'not adopted': 'neutral' }
</script>

{#each data.weighed as w (w.id)}
  <Panel
    title="{w.adopts ? 'To adopt' : 'Beside it'}: {w.title ?? w.proposal}"
    icon={icons.Scroll}
    status={{ label: w.outcome, tone: tones[w.outcome] }}
    meta={[`${w.proposal}@${w.revision}`, w.revised, w.latest !== null && w.latest > w.revision ? `revised since, now @${w.latest}` : null]}
  >
    {#if w.canonical}
      <Reader canon={w.canonical} label="{w.title ?? w.proposal}, {w.proposal}@{w.revision}" />
    {/if}
  </Panel>
{/each}
