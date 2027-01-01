<script lang="ts">
  import { useFound } from '../hooks/useFound.ts'
  import type { Act, Generated, Offered } from '../hooks/FoundState.svelte.ts'
  import Button from './Button.svelte'
  import Checkbox from './Checkbox.svelte'
  import Field from './Field.svelte'
  import { verb } from '../verbs.ts'

  // An org's founding page, on a scope whose log is empty: its founders
  // choose its legal form, its kind, its size and whether they keep its
  // books here from the start; the template the generator makes of them
  // is shown as its founding motion will carry it, grouped by what each
  // action does, and the founders strike or edit any of it; then they
  // found it, in one write, the log's first entry.
  let {
    scope,
    offered,
    load,
  }: {
    scope: string
    offered: Offered
    load: (p: { form: string; kind: string; size: string; books: string }) => Promise<Generated>
  } = $props()

  const state = useFound(
    () => scope,
    () => offered,
    (p) => load(p),
  )

  const sizes: Record<string, string> = { small: 'Small: one assembly', medium: 'Medium: an assembly and a coordination circle' }
  const books: Record<string, string> = { later: 'Later', now: 'Now, from the founding' }
  const kinds: Record<string, string> = { worker: 'Worker coop: the members work in it' }

  // A policy's wording as it reads, each value marked in it shown as its
  // value: `{power: read}` reads "read".
  const reads = (wording: string) => wording.replace(/\{[a-z_]+: ([^}|]*?)(?: \|[^}]*)?\}/g, '$1')

  // The template's actions, each by its place from 1, grouped by what it
  // does, in the order the groups are drawn.
  const groups = $derived.by(() => {
    const placed = state.actions.map((a, i) => ({ a, n: i + 1 }))
    const of = (test: (a: Act) => boolean) => placed.filter((p) => test(p.a))
    const policy = (kind: string) => (a: Act) => a.kind === 'policy' && a.args.kind === kind
    return [
      { title: 'Circles', items: of((a) => a.kind === 'circle') },
      { title: 'How the assembly decides', items: of((a) => a.kind === 'amend-circle') },
      { title: 'Procedures', items: of(policy('procedure')) },
      { title: 'Mandates', items: of(policy('mandate')) },
      { title: 'Rights', items: of(policy('right')) },
      { title: 'Rules', items: of(policy('rule')) },
      { title: 'Features installed', items: of((a) => a.kind === 'install-feat') },
    ].filter((g) => g.items.length > 0)
  })

  const said = (a: Act, n: number) => {
    switch (a.kind) {
      case 'circle':
        return `${a.args.name}: ${a.args.purpose}`
      case 'amend-circle':
        return `The assembly decides by ${a.args.procedure}`
      case 'install-feat':
        return String(a.args.feats)
      default:
        return reads(state.wording(n))
    }
  }
</script>

<div class="found">
  <h1 class="title">Found an organization</h1>
  <p class="hint">
    Choose what your org is, and cella offers a starting set of statutes and settings, decided in one founding motion. Strike or
    edit anything before you found it; every part can be changed later by motion.
  </p>

  <section class="choices" aria-label="What the org is">
    <Field label="Legal form" options={offered.forms.map((f) => ({ value: f.id, label: f.name }))} bind:value={() => state.form, (v) => void state.choose('form', String(v))} />
    <Field label="Kind" options={state.kinds.map((k) => ({ value: k, label: kinds[k] ?? k }))} bind:value={() => state.kind, (v) => void state.choose('kind', String(v))} />
    <Field label="Size" options={offered.sizes.map((s) => ({ value: s, label: sizes[s] ?? s }))} bind:value={() => state.size, (v) => void state.choose('size', String(v))} />
    <Field label="Keep the books in cella" options={offered.books.map((b) => ({ value: b, label: books[b] ?? b }))} bind:value={() => state.books, (v) => void state.choose('books', String(v))} />
  </section>

  <section class="founders" aria-label="Founders">
    <h2 class="heading">Founders</h2>
    {#each state.founders as founder, i (i)}
      <div class="founder">
        <Field label="Name" bind:value={founder.name} />
        <Field label="Address" bind:value={founder.address} placeholder="name@org.example" />
        <Field label="Device" bind:value={founder.label} placeholder="laptop" />
        {#if state.founders.length > 1}
          <Button onclick={() => state.remove(i)} title="Remove this founder">Remove</Button>
        {/if}
      </div>
    {/each}
    <div><Button lead={verb('Add')} onclick={() => state.add()}>Add a founder</Button></div>
  </section>

  {#if state.generated && 'refused' in state.generated}
    <p class="problem" role="alert">{state.generated.refused.reason}. {state.generated.refused.fix}</p>
  {:else if state.generated}
    <section class="template" aria-label="The founding motion">
      <h2 class="heading">The founding motion</h2>
      <p class="hint">Template {state.generated.template.name}, {state.actions.length - state.struck.length} of {state.actions.length} actions kept.</p>
      {#each groups as group (group.title)}
        <section class="group" aria-label={group.title}>
          <h3 class="subheading">{group.title} <span class="count">{group.items.length}</span></h3>
          {#each group.items as { a, n } (n)}
            <div class="act" class:struck={!state.kept(n)}>
              <Checkbox checked={state.kept(n)} onchange={(on) => state.keep(n, on)} label={`Keep: ${said(a, n)}`}>
                <span class="words">{said(a, n)}{#if state.edited[n] !== undefined && state.edited[n] !== a.args.wording}<em class="edited"> (edited)</em>{/if}</span>
              </Checkbox>
              {#if a.kind === 'policy' && state.kept(n)}
                <Button onclick={() => (state.editing = state.editing === n ? null : n)}>{state.editing === n ? 'Done' : 'Edit'}</Button>
              {/if}
            </div>
            {#if state.editing === n}
              <Field label="Wording" rows={3} bind:value={() => state.wording(n), (v) => state.edit(n, String(v))} />
            {/if}
          {/each}
        </section>
      {/each}
    </section>
  {/if}

  <div class="actions">
    <Button lead={verb('Found')} tone="positive" busy={state.busy} disabled={!state.generated || 'refused' in state.generated} onclick={() => state.found()}>Found the org</Button>
  </div>
  {#if state.problem}
    <p class="problem" role="alert">{state.problem}</p>
  {/if}
</div>

<style>
  .found {
    display: grid;
    gap: var(--space-5);
    width: min(48rem, 100%);
    margin: 0 auto;
    padding: var(--space-5);
    background: var(--panel);
    border-radius: var(--radius-panel);
  }
  .title {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 500;
    font-size: var(--text-xl);
  }
  .heading {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: 500;
  }
  .subheading {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-muted);
  }
  .count {
    font-weight: 400;
  }
  .hint {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--space-3);
  }
  .founders,
  .template,
  .group {
    display: grid;
    gap: var(--space-2);
  }
  .template {
    gap: var(--space-4);
  }
  .founder {
    display: grid;
    grid-template-columns: 1fr 1fr 8rem auto;
    gap: var(--space-2);
    align-items: end;
  }
  .act {
    display: flex;
    gap: var(--space-2);
    align-items: start;
    justify-content: space-between;
    font-size: var(--text-sm);
  }
  .act.struck .words {
    color: var(--text-muted);
    text-decoration: line-through;
  }
  .edited {
    color: var(--text-muted);
  }
  .actions {
    display: flex;
    justify-content: end;
  }
  .problem {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--negative-text);
  }
  @media (max-width: 40rem) {
    .founder {
      grid-template-columns: 1fr;
    }
  }
</style>
