<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Suggest } from '../hooks/RichState.svelte.ts'
  import Form from './Form.svelte'
  import Hidden from './Hidden.svelte'
  import RichField from './RichField.svelte'

  // What starts or answers a `Conversation`: a `Form` posting `action`,
  // its other fields as `hidden` names them, around one `RichField`
  // named `name`, as a record's own box that starts a thread and the
  // box at a thread's foot that replies both are. `head` sits inside its
  // top, as the quote a reply answers. `boxed` wraps the whole in the
  // record's own comment box (`data-box`), which a thread's reply box is
  // not, so a page never holds two.
  let {
    action,
    hidden = {},
    label,
    name = 'text',
    placeholder = '',
    rows = 2,
    send,
    suggest,
    head,
    boxed = false,
  }: {
    action: string
    // Its other fields, by name, as a reply's parent or a quote's
    // version, a receipt among them.
    hidden?: Record<string, string | number>
    label: string
    name?: string
    placeholder?: string
    rows?: number
    send?: string
    suggest?: Suggest
    head?: Snippet
    boxed?: boolean
  } = $props()
</script>

{#snippet form()}
  <Form {action} bare>
    {#each Object.entries(hidden) as [k, v] (k)}
      <Hidden name={k} value={v} />
    {/each}
    <RichField {label} {name} {placeholder} {rows} {send} {suggest} {head} />
  </Form>
{/snippet}
{#if boxed}
  <div data-box>{@render form()}</div>
{:else}
  {@render form()}
{/if}
