<script lang="ts">
  import { Button, Field, Form, Who, sign, verb } from '@cella/org-ui'
  import type { Motion, Offered } from '../../shared/models/motion.ts'
  import { useNewMotion } from '../hooks/useNewMotion.ts'

  // A new motion: the circle it is put in, open until its deadline, the
  // options it weighs, one line each, perhaps pinning a document's
  // version or attaching a file, and what it decides beyond its text, an
  // action of a kind a graft registers, with the arguments that kind
  // takes, of one of its options or its own. Its number, the day it is
  // proposed and the procedure its requirements fix are the server's.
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
  {#each state.options as option, i (option.key)}
    <Field label="Option {i + 1}" name="options" placeholder="One line" required wide />
    <Field label="Its document" name="pins" options={state.pins} />
    <Field label="Or a file" name="file.{i + 1}" type="file" />
    <Button lead={verb('Remove option')} onclick={() => state.remove(option.key)}>Remove option</Button>
  {/each}
  <Button lead={verb('Add an option')} onclick={() => state.add()}>Add an option</Button>
  <Field label="Decides" name="kind" options={kinds} bind:value={state.kind} />
  {#if state.kind && state.options.length}
    <Field label="Of" name="option" options={state.belongs} value={state.belongs[0]?.value} />
  {/if}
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
