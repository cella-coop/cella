<script lang="ts">
  import { Button, Field, Form, icons, Panel, Table, type Column, type Tone } from '@cella/org-ui'
  import type { OnMotion, Outcome, Weighing } from '../../models/consideration.ts'

  // The proposals a motion weighs, a panel after its proposal: the one it
  // adopts first, each at the revision it weighs, and where each stands
  // by it. While it is open and no stance is given, someone seated in its
  // circle has it weigh one more beside them, picked in the body and
  // posted by Weigh in the footer; their texts in full, one after another,
  // are its Proposals tab.
  let { data }: { data: OnMotion; id: string } = $props()

  const form = $props.id()
  const tones: Record<Outcome, Tone> = { weighing: 'accent', adopted: 'positive', 'not adopted': 'neutral' }
  const columns: Column<Weighing>[] = [
    { key: 'title', label: 'Proposal', kind: 'title', value: (w) => w.title ?? w.proposal },
    { key: 'revision', label: 'Revision', kind: 'mono', value: (w) => `${w.proposal}@${w.revision}` },
    { key: 'adopts', label: 'Put', value: (w) => (w.adopts ? 'to adopt' : data.choice ? 'to choose among' : 'beside it') },
    { key: 'outcome', label: 'Outcome', kind: 'badge', value: (w) => w.outcome, tone: (w) => tones[w.outcome] },
  ]
</script>

{#if data.weighed.length || (data.open && data.offered.length)}
  <Panel title="Proposals considered" icon={icons.Scroll} count={data.weighed.length}>
    <Table dense {columns} rows={data.weighed} href={(w: Weighing) => `/proposals/${w.proposal}`} empty="It weighs no proposal yet" />
    {#if data.open && data.offered.length}
      <Form id={form} action="consider" bare>
        <Field label={data.choice ? 'Weigh among them' : 'Weigh beside it'} name="revision" options={data.offered} placeholder="Choose a proposal" required />
      </Form>
    {/if}
    {#snippet help()}{#if data.open && data.offered.length}What a motion weighs is fixed once anyone gives a stance.{/if}{/snippet}
    {#snippet actions()}
      {#if data.open && data.offered.length}
        <Button type="submit" {form} lead={icons.Plus}>Weigh proposal</Button>
      {/if}
    {/snippet}
  </Panel>
{/if}
