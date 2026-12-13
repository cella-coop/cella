<script lang="ts">
  import { useEdit } from '../hooks/useEdit.ts'
  import { useWrites } from '../hooks/useWrites.ts'
  import type { IntentState } from '../hooks/IntentState.svelte.ts'
  import { took } from '../post.ts'
  import { peek, stash, unstash, propertyDraftId } from '../hooks/drafts.svelte.ts'
  import { editValue, spoken, type Edit, type Editor } from '../models/view.ts'
  import DateField from './DateField.svelte'
  import IconGrid from './IconGrid.svelte'
  import Pick from './Pick.svelte'

  // The body of a property's popover: the editor its kind asks for, or
  // the slice's own, and the write the choice goes through, as a form
  // posts it; the page reads again once it settles.
  // `intent` holds each field's write under way, which its row draws at
  // once, before the server answers.
  let { edit, label, intent }: { edit: Edit | Editor; label: string; intent?: (field: string, confirmed: string) => IntentState<string> } = $props()

  const writes = useWrites()
  const uid = $props.id()
  let root: HTMLElement
  const s = useEdit()

  const close = () => (root?.closest('[popover]') as HTMLElement | null)?.hidePopover()

  // Kept the moment the choice is accepted, by who made it and which
  // demo copy, with the value it replaces (`was`), so a reload right
  // after, before the signed write itself survives it, still reaches
  // the server: `Properties`' own mount, on the page the change is made
  // on, posts it again, but only where the field still reads `was`, so
  // it never overwrites a value this draft never saw. Refused outright,
  // it is dropped, never retried with the same stale value; offline, it
  // stands for the next opening to try again.
  async function commit(e: Edit, value: string) {
    s.problem = ''
    const write = e.writes?.[value] ?? e.write
    const fields: [string, string][] = [[e.field, value], ...(e.extra ?? [])]
    const id = propertyDraftId(writes.actor, writes.copy, location.pathname, e.field)
    // The element's intent, this page's field's: while a write to it is
    // under way, the editor shows that write's value, and the value a draft
    // replaces is the one last confirmed, taken again as the write leaves,
    // since a write before it may have stood meanwhile. The write goes to
    // the record it was made on, by the route the page was on then, even
    // where it waits for one before it and the page has moved on since.
    const held = intent?.(e.field, editValue(e))
    const was = () => (held?.writing ? spoken(e, String(held.intent.confirmed)) : editValue(e))
    let tok = stash(id, write, fields, was())
    const route = writes.route.pin()
    const posting = () => {
      if (held && peek(id)?.token === tok) {
        tok = stash(id, write, fields, was())
      }
      return writes.send(write, fields, undefined, undefined, route)
    }
    const { answer, current } = held
      ? await writes.intend(held, value, posting)
      : { answer: await writes.shown(posting()), current: true }
    if (took(answer) || ('done' in answer && answer.done && answer.done.state !== 'unknown')) {
      unstash(id, tok)
    }
    // A newer choice made since stands in its place: this one says nothing.
    if (current && !took(answer)) {
      s.problem = `Not changed: ${('done' in answer ? answer.done?.reason : undefined) || 'the change was not made'}`
    }
  }

  const text = editValue
  const isDate = (e: Edit) => e.kind === 'date'
</script>

<div bind:this={root} class="edit">
  {#if 'block' in edit}
    {const Block = $derived(edit.block)}
    <Block data={edit.data} {close} />
  {:else if edit.kind === 'pick'}
    <Pick
      {label}
      options={edit.options ?? []}
      value={edit.current ?? (edit.multi ? [] : '')}
      multi={edit.multi}
      none={edit.none}
      onpick={(v) => commit(edit, Array.isArray(v) ? v.join(',') : v)}
    />
  {:else if edit.kind === 'icon'}
    <IconGrid value={typeof edit.current === 'string' ? edit.current : null} onpick={(slug) => commit(edit, slug ?? '')} />
  {:else if isDate(edit)}
    <label class="field">
      <span class="visually-hidden">{label}</span>
      <DateField
        id="{uid}-day"
        name={edit.field}
        bind:value={() => s.typed ?? text(edit), (v) => {
          s.typed = String(v)
          commit(edit, String(v))
        }}
      />
    </label>
  {:else}
    <form
      class="field"
      onsubmit={(ev) => {
        ev.preventDefault()
        // The row takes the value at once; the popover need not wait.
        commit(edit, s.typed ?? text(edit))
        close()
      }}
    >
      <!-- svelte-ignore a11y_autofocus -->
      <input type={edit.number ? 'number' : 'text'} aria-label={label} placeholder={edit.hint} value={s.typed ?? text(edit)} oninput={(ev) => (s.typed = ev.currentTarget.value)} autofocus />
    </form>
  {/if}
  {#if s.problem}<p class="problem" role="alert">{s.problem}</p>{/if}
</div>

<style>
  .edit {
    display: grid;
    gap: var(--space-1);
  }
  .field input {
    width: 100%;
    box-sizing: border-box;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    background: none;
    color: var(--text);
    font: inherit;
    font-size: var(--text-sm);
  }
  .problem {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--negative-text);
  }
</style>
