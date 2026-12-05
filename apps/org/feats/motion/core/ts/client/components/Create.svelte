<script lang="ts">
  import { Field, Form, Who, sign } from '@cella/org-ui'
  import type { Motion, Offered } from '../../shared/models/motion.ts'
  import { useNewMotion } from '../hooks/useNewMotion.ts'

  // A new motion: the circle it is put in, open until its deadline, and
  // what it decides beyond its text, an action of a kind a graft
  // registers, with the arguments that kind takes. Its number, the day it
  // is proposed and the procedure its requirements fix are the server's.
  let { about }: { rows: Motion[]; about: Offered } = $props()

  const state = useNewMotion(() => about)
  const circles = $derived((about.circles ?? []).map((c) => ({ value: c.id, label: c.name })))
  const authors = $derived([
    { value: '', label: 'The circle' },
    ...(about.authors ?? []),
  ])
  const kinds = $derived([{ value: '', label: 'Nothing beyond its text' }, ...about.kinds.map((k) => ({ value: k.kind, label: k.label }))])
</script>

<Form action="propose" submit="Propose">
  <Field label="Title" name="title" required wide />
  <Field label="Circle" name="circle" options={circles} placeholder="Choose…" bind:value={state.circle} required />
  <Field label="Put by" name="author" options={authors} bind:value={state.author} />
  <Field label="Deadline" name="deadline" type="date" required />
  <Field label="Decides" name="kind" options={kinds} bind:value={state.kind} />
  {#each state.fields as f (f.name)}
    {#if f.readonly}
      {#snippet help()}<Who who={{ kind: 'help', label: f.label, text: f.help }} />{/snippet}
      <Field label={f.label} value={state.choices(f)?.[0]?.label ?? ''} readonly hint={f.help ? help : undefined} />
    {:else}
      <Field label={f.type === 'money' ? `${f.label}, ${sign()}` : f.label} name="arg.{f.name}" type={f.type === 'money' ? 'number' : f.type} options={state.choices(f)} placeholder={state.choices(f) ? 'Choose…' : undefined} required={!f.optional} />
    {/if}
  {/each}
  <Field label="Body" name="body" rows={4} wide />
</Form>
