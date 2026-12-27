<script lang="ts">
  import { onMount, type Component, type Snippet } from 'svelte'
  import { inCreate } from '../hooks/useCreate.ts'
  import { useForm } from '../hooks/useForm.ts'
  import { useRefusals } from '../hooks/useRefusals.ts'
  import { useWrites } from '../hooks/useWrites.ts'
  import { onRecord } from '../hooks/useRecord.ts'
  import { tipped } from '../attachments/tip.ts'
  import Warning from 'phosphor-svelte/lib/Warning'
  import Icon from './Icon.svelte'
  import { fielded, formOf, keyField } from '../models/bound.ts'
  import { took, unsent, type Answer } from '../post.ts'
  import Button from './Button.svelte'
  import { verb } from '../verbs.ts'

  // A write: the fields post to the route's `write` form for the named
  // write, files and all, each bound to it by name, and this browser's
  // device signs what the server asks (`post`); the outcome comes back
  // with what the page reads refreshed, and the shell shows it. `reset`
  // false keeps what was typed after a settled write, for a field whose
  // value follows the page's data. Under New's dialog (`useCreate`) it is
  // a create form: it ends in Cancel beside its button, a settled write
  // closes the dialog, and a refusal stays in it, saying why, with what
  // was typed; closing it takes back a create not yet sent.
  let {
    action,
    submit,
    tone = 'primary',
    inline = false,
    reset = true,
    creates = false,
    verdict = false,
    ready = true,
    bare = false,
    button = false,
    lead,
    id,
    children,
  }: {
    action: string
    // Its id, for a submit drawn outside it, as a panel's footer holds the
    // key action of a bare form in its body (`Button`'s `form`).
    id?: string
    // Its button's words; a bare form's button, its children's, is named
    // by its own label.
    submit?: string
    // The form is its one button, its children only the hidden values it
    // posts, as a vote's stance: drawn in the run of buttons beside it,
    // as a panel's footer holds them, never on a line of its own. A form
    // with no children at all, as an expense's Submit, is one too.
    button?: boolean
    // An icon before its button's words; else the one its verb names
    // (`verbs.ts`).
    lead?: Component<any>
    // The form draws nothing of its own but a refusal: its children are
    // its fields and its submit, as a comment box's arrow inside its text
    // or a reaction's chip.
    bare?: boolean
    tone?: 'primary' | 'quiet' | 'danger' | 'positive'
    inline?: boolean
    reset?: boolean
    // Its write makes a record no page shows before it stands, as an
    // agenda item or a receipt: it predicts nothing, and shows once it
    // settles, as a form behind New does (immediate intent).
    creates?: boolean
    // Its write is a verdict, its command marked `verdict` on its label:
    // its guard judges what the browser cannot see, a limit, a budget or
    // a tally, so it predicts nothing; its button is pending, at the
    // kit's pace, and its record drawn as read until the notary answers
    // (immediate intent).
    verdict?: boolean
    // Whether there is anything to post yet.
    ready?: boolean
    children?: Snippet
  } = $props()

  const form = useForm()
  const writes = useWrites()
  const create = inCreate()
  // The record the form is drawn on, whose page may predict its write.
  const record = onRecord()
  // Why its write, predicted, did not stand: the record is the one read
  // last again, and its button carries a mark saying why.
  const why = $derived(record?.refused(action) ?? null)
  // A form with nothing to fill in is its button, outside a create
  // dialog, whose Cancel it keeps.
  const alone = $derived(button || (!children && !bare && !create))
  const icon = $derived(lead ?? verb(submit))
  // Why the reader may not make its write, as the page judged it before:
  // a form that is its one button takes no input that could change it, so
  // it draws itself unavailable, saying why; one with fields is judged
  // when it is made, on what was given.
  const refusals = useRefusals()
  const refused = $derived(alone ? refusals(action) : undefined)
  // Each form on a page binds a `write` instance of its own.
  const n = $props.id()
  const remote = $derived(writes.route.form(action, n))
  form.bind(() => formOf(remote.action))
  // Its next post's idempotency key, made once it is drawn in the browser.
  onMount(() => form.renew())

  // Its write kept as it leaves, where a closed tab's could be posted
  // again: one drawn on a record's page, judged by the record read it was
  // made over, and a create, by its key alone; never one carrying a file,
  // which no draft holds.
  const keeping = (entries: FormData, fields: Record<string, string | string[]>) => {
    const key = entries.get(form.name(keyField))
    const judge = record ? 'record' : create || creates ? 'key' : null
    const files = [...entries.values()].some((v) => typeof v !== 'string' && (v.size > 0 || v.name !== ''))
    if (!judge || files || typeof key !== 'string' || !key) {
      return null
    }
    const pairs = Object.entries(fields).flatMap(([name, v]) => [v].flat().map((x): [string, string] => [name, x]))
    return writes.keep(action, pairs, { path: record?.address() ?? location.pathname, judge, was: record?.stamp(), label: submit ?? action }, key)
  }

  // The fields a refused write names as already written.
  const spent = (a: Answer): string[] => {
    const done = 'done' in a ? a.done : undefined
    return Array.isArray(done?.spent) ? done.spent.filter((n): n is string => typeof n === 'string') : []
  }

  // One post at a time: a press while one is under way is dropped, since
  // each post signs a write of its own. A post with no answer may have
  // written all the same: its outcome is unknown, and what was typed
  // stays.
  const enhanced = $derived(
    remote.enhance(async (f) => {
      if (refused || !form.start()) {
        return
      }
      form.problem = null
      try {
        // Pinned to the record it was made on, however long it waits.
        const route = writes.route.pin()
        // A create the dialog's Cancel, Escape or a click outside takes
        // back before it leaves is never sent, however long it waited.
        const withdrawn = create?.since()
        const posting = () =>
          writes.post(
            async () => {
              await f.submit().updates()
              return f.result as Answer
            },
            route,
            withdrawn,
          )
        // A write its record's page predicts shows its result at once, one
        // write per record at a time (`intend`); any other, a create or a
        // verdict among them, once it settles, sent behind the record's
        // predicted writes under way (`after`).
        // Its page predicts it from the fields this form submits.
        const entries = new FormData(f.element)
        const fields = fielded(entries, formOf(remote.action))
        const kept = keeping(entries, fields)
        const predicted = creates || verdict ? null : record?.intends(action, writes.actor, fields)
        let answer: Answer
        if (predicted) {
          answer = (await writes.intend(predicted.intent, predicted.value, predicted.posting(posting))).answer
          await predicted.finish(answer)
        } else {
          const behind = record?.after(action)
          answer = await writes.shown(behind ? behind.posting(posting)() : posting())
          await behind?.finish(answer)
        }
        kept?.settle(answer)
        if (unsent(answer)) {
          return
        }
        if (took(answer)) {
          if (reset) {
            f.element.reset()
          }
          create?.close()
        } else {
          if (create) {
            form.problem = ('done' in answer ? answer.done?.reason : undefined) ?? 'nothing was created'
          }
          // A write of several that stopped part-way: what it wrote
          // stands, so its fields are emptied and the page shows it.
          for (const name of spent(answer)) {
            const field = f.element.elements.namedItem(form.name(name))
            if (field instanceof HTMLInputElement) {
              field.value = ''
            }
          }
        }
      } finally {
        form.renew()
        form.done()
      }
    }),
  )
</script>

<!-- Its predicted write did not stand: the record is the one read last
     again, and why is behind a mark beside its button. -->
{#snippet mark()}
  {#if why}
    <button type="button" class="refusal" aria-label="Why {submit ?? 'it'} was not done" aria-describedby="{n}-why" {...tipped}><Icon icon={Warning} size="1em" /></button>
    <span class="why" id="{n}-why" role="tooltip" popover="manual">Not done: {why}</span>
  {/if}
{/snippet}

<!-- A form that is its button passes the button's run through it
     (`data-through`, `Button`); a create form's Cancel and its button
     are one run. -->
<form {...enhanced} {id} enctype="multipart/form-data" class="form" class:inline class:bare={bare || alone} data-write={action} data-through={alone || undefined}>
  {#if alone}
    {@render children?.()}
    <Button type="submit" {tone} lead={icon} busy={form.pending} disabled={!ready} {refused}>{submit}</Button>
    {@render mark()}
  {:else if bare}
    {@render children?.()}
    <!-- Its submit sits outside it, in a panel's footer: why its
         predicted write did not stand follows its fields. -->
    {#if id}{@render mark()}{/if}
  {:else if children}
    <div class="fields">{@render children()}</div>
  {/if}
  {#if form.problem}<p class="problem" role="alert">{form.problem}</p>{/if}
  {#if !bare && !alone}
    <div class="submit" data-run>
      {#if create}<Button lead={verb('Cancel')} onclick={() => create.close()}>Cancel</Button>{/if}
      <Button type="submit" {tone} lead={icon} busy={form.pending} disabled={!ready}>{submit}</Button>
      {@render mark()}
    </div>
  {/if}
  <input type="hidden" name={form.name(keyField)} value={form.once} />
</form>

<style>
  /* A form's button floats right, as a dialog's does (the operator, 19
     Nov); a create form ends in Cancel, then its button. */
  .submit {
    display: flex;
    justify-content: end;
    gap: var(--space-2);
  }
  .problem {
    margin: 0;
    color: var(--negative-text);
    font-size: var(--text-sm);
  }
  .form {
    display: grid;
    gap: var(--space-3);
    padding-inline: var(--inset, 0);
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: var(--space-3);
  }
  .bare {
    display: contents;
  }
  /* A predicted write that did not stand: a mark beside its button,
     whose tooltip says why. */
  .refusal {
    display: inline-flex;
    align-self: center;
    padding: 2px;
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--negative-text);
    cursor: help;
  }
  .why {
    position: fixed;
    inset: auto;
    margin: 0;
    max-width: 20rem;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    background: var(--float);
    color: var(--text);
    box-shadow: var(--shadow-float);
    font-size: var(--text-xs);
    line-height: 1.45;
  }
  .inline {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: var(--space-2);
  }
  .inline .fields {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
