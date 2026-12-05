<script lang="ts">
  import { Button, Field, Form, icons, Panel, Table, type Column } from '@cella/org-ui'
  import type { Page, Revision } from '../../shared/models/proposal.ts'

  // A proposal's revisions, newest first, each the text frozen with what
  // changed in its authors' words: what a motion weighs. While it is in
  // the making, its authors save the text as last saved as its next
  // revision, saying what changed, in the body, and Save revision in the
  // footer. A panel of its overview; the texts in full are its Revisions
  // tab.
  let { data }: { data: Page; id: string } = $props()

  const form = $props.id()
  const making = $derived(data.authoring && (data.state === 'draft' || data.state === 'open'))
  const columns: Column<Revision>[] = [
    { key: 'id', label: 'Revision', kind: 'mono', value: (r) => r.id },
    { key: 'revised', label: 'Saved', kind: 'date', value: (r) => r.revised },
    { key: 'note', label: 'What changed', value: (r) => r.note || '—' },
    {
      key: 'adopted',
      label: 'Adopted',
      kind: 'badge',
      value: (r) => (data.adopted === r.n ? 'adopted' : null),
      tone: () => 'positive',
    },
  ]
  const meta = $derived(data.revisions.length && data.moved && making ? 'its text has changed since the last' : null)
</script>

<Panel title="Revisions" icon={icons.ClockCounterClockwise} count={data.revisions.length} {meta}>
  <Table dense {columns} rows={data.revisions} empty="No revision yet: save one of its text once it reads as it should" />
  {#if making}
    <Form id={form} action="revise" bare>
      <Field label="What changed" name="note" placeholder="Say what this revision changes" wide />
    </Form>
  {/if}
  {#snippet help()}{#if making}A revision freezes the text as last saved; a motion weighs a revision, never the text in the making.{/if}{/snippet}
  {#snippet actions()}
    {#if making}
      <Button type="submit" {form} lead={icons.ClockCounterClockwise}>Save revision</Button>
    {/if}
  {/snippet}
</Panel>
