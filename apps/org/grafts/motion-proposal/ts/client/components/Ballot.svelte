<script lang="ts">
  import { Button, Checkbox, Field, Form, Hidden, icons, Note, Ordered, Panel, Table, Who, type Column } from '@cella/org-ui'
  import type { Choice, Round } from '../../shared/models/ballot.ts'
  import type { OnMotion } from '../../shared/models/consideration.ts'
  import { useBallot } from '../hooks/useBallot.ts'

  // A choice's ballot, a panel after the proposals it weighs: while it is
  // open and the reader on its roll, its method's ballot, a ranking
  // dragged in order, an approval of each option, a score or a grade per
  // option, or votes per option with the voice credits they spend and
  // what is left, cast by Cast ballot in the footer, which gives the
  // reader's stance; and once its count may be read, its rounds, or
  // Schulze's pairwise table, and what it chose.
  let { data }: { data: OnMotion; id: string } = $props()

  const form = $props.id()
  const ballot = useBallot(() => data.choice)
  const grades = ['Reject', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
  const scale = (c: Choice) => grades.map((g, i) => ({ value: String(i), label: c.mark === 'grade' ? `${i} ${g}` : String(i) }))
  const titled = (c: Choice, o: string) => c.options.find((x) => x.option === o)?.title ?? o
  const explains: Record<Choice['mark'], string> = {
    one: 'Choose one option. The option most choose wins.',
    approve: 'Approve every option you would accept. The option most approve wins.',
    score: 'Score each option from 0 to 5.',
    rank: 'Drag the options into your order, the one you prefer most first.',
    grade: 'Grade each option. The option with the highest median grade wins.',
    votes: 'Give each option votes: each costs its square in voice credits. The option with the most votes wins.',
  }
  const explain = (c: Choice) =>
    c.method === 'star'
      ? 'Score each option from 0 to 5. The two scored highest go to a runoff, won by the one more ballots score higher.'
      : c.method === 'schulze'
        ? 'Drag the options into your order. The option no other beats by a stronger chain of head-to-head wins is chosen.'
        : c.method === 'instant-runoff'
          ? 'Drag the options into your order. The option with fewest first choices goes, round by round, until one has more than half.'
          : explains[c.mark]
  const stage = (c: Choice) =>
    !c.count
      ? null
      : c.count.tied
        ? `Tied: ${c.count.tied.map((o) => titled(c, o)).join(', ')}. Nothing is adopted, and a later motion decides between them.`
        : c.count.chosen === 'keep'
          ? 'Keeping things as they are is chosen: nothing is adopted.'
          : c.count.chosen && c.count.adopts
            ? `${titled(c, c.count.chosen)} is chosen, and carries against keeping things as they are.`
            : c.count.chosen
              ? `${titled(c, c.count.chosen)} is chosen, but does not carry against keeping things as they are.`
              : 'No ballot counts yet.'
  // The count as a table: an option a row, a round a column, or for a
  // ranking, each other option a column, the ballots preferring the row's.
  const table = (c: Choice): { columns: Column<any>[]; rows: any[] } => {
    const count = c.count!
    if (count.pairs) {
      const others = c.options.map((o) => o.option)
      return {
        columns: [
          { key: 'title', label: 'Option', kind: 'title', value: (r: any) => r.title },
          ...others.map((b) => ({ key: b, label: `over ${b}`, kind: 'number' as const, value: (r: any) => (r.option === b ? null : r[b]) })),
        ],
        rows: c.options.map((o) => ({
          id: o.option,
          option: o.option,
          title: o.title,
          ...Object.fromEntries(count.pairs!.filter((p) => p.a === o.option).map((p) => [p.b, p.n])),
        })),
      }
    }
    const rounds = [...new Set(count.rounds.map((r: Round) => r.round))]
    return {
      columns: [
        { key: 'title', label: 'Option', kind: 'title', value: (r: any) => r.title },
        ...rounds.map((n) => ({ key: `r${n}`, label: rounds.length > 1 ? `Round ${n}` : 'Count', kind: 'number' as const, value: (r: any) => r[`r${n}`] ?? null })),
      ],
      rows: c.options.map((o) => ({
        id: o.option,
        title: o.title,
        ...Object.fromEntries(count.rounds.filter((r) => r.option === o.option).map((r) => [`r${r.round}`, r.value])),
      })),
    }
  }
</script>

{#if data.choice}
  {const c = $derived(data.choice)}
  <Panel title="Ballot by {c.label.toLowerCase()}" icon={icons.ListNumbers}>
    {#if c.casts}
      <Form id={form} action="cast" bare>
        {#if c.mark === 'one'}
          <Field
            label="Your choice"
            name="choose"
            options={c.options.map((o) => ({ value: o.option, label: o.title }))}
            value={Object.keys(c.mine ?? {})[0] ?? ''}
            placeholder="Choose…"
            required
          />
        {:else if c.mark === 'approve'}
          {#each c.options as o (o.option)}
            <Checkbox label={o.title} name="approve" value={o.option} checked={!!c.mine?.[o.option]} />
          {/each}
        {:else if c.mark === 'rank'}
          <Ordered name="ranking" rows={ballot.ranked.map((o) => ({ id: o.option, ...o }))} columns={[{ key: 'title', label: 'Option', kind: 'title', value: (o: { title: string }) => o.title }]} onmove={(a, b) => ballot.move(a, b)} />
          {#each ballot.ranked as o, i (o.option)}
            <Hidden name="option" value={o.option} />
            <Hidden name="mark" value={i + 1} />
          {/each}
        {:else if c.mark === 'votes'}
          {#each c.options as o (o.option)}
            <Hidden name="option" value={o.option} />
            <Field label={o.title} name="mark" type="number" step="1" bind:value={ballot.votes[o.option]} />
          {/each}
          <Note text="{ballot.spent} of {c.credits ?? 0} voice credits spent, {(c.credits ?? 0) - ballot.spent} left" />
        {:else}
          {#each c.options as o (o.option)}
            <Hidden name="option" value={o.option} />
            <Field label={o.title} name="mark" options={scale(c)} value={String(c.mine?.[o.option] ?? 0)} />
          {/each}
        {/if}
      </Form>
    {/if}
    {#if c.count}
      {const t = $derived(table(c))}
      <Table dense columns={t.columns} rows={t.rows} empty="No ballot counts yet" />
      <Note text={stage(c) ?? ''} />
    {:else}
      <Note text="The count is sealed until the close: this is a secret ballot." />
    {/if}
    {#snippet help()}<Who who={{ kind: 'help', label: `How ${c.label.toLowerCase()} counts`, text: explain(c) }} />{/snippet}
    {#snippet actions()}
      {#if c.casts}
        <Button type="submit" {form} lead={icons.CheckSquare}>{c.mine ? 'Cast again' : 'Cast ballot'}</Button>
      {/if}
    {/snippet}
  </Panel>
{/if}
