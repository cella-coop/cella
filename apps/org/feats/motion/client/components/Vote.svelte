<script lang="ts">
  import type { Component } from 'svelte'
  import { Button, Cell, date, Form, Hidden, icons, marked, Note, Ordered, Panel, power, Row, Table, Tally, Wording, type Column, type Viewer } from '@cella/org-ui'
  import { candidate, outcomeOf, stanceTone, stances, stateTone, type Count, type Detail, type Labelled, type Option, type Stance } from '../../shared/models/motion.ts'
  import { useRanking } from '../hooks/useRanking.ts'

  // The motion's vote, one panel after its body: its state and
  // deadline at its head, the tally so far, where it stands by its
  // procedure, and what it decides: its options, each its line, its
  // document at the version pinned or its file, and its actions under it;
  // then each action of its own as its kind names it with
  // its arguments as chips, a policy linking to the motion that made it,
  // and each default a legal form's policy its actions leave. Its footer
  // holds the stances its method takes, one run at its right end, each
  // in its own tone with its icon, and on its left the reader's own
  // stance; closed, or off its roll, the buttons give way to why. The
  // vote itself is `motion:motion:vote`, cast as the Stances tab's form
  // casts it; this never computes it. A motion of two or more options
  // takes a ranked ballot instead: the options and none of these dragged
  // into the reader's order, cast by Cast ballot in its footer, which
  // gives their stance (`motion:ballot:cast`). Once its close stands, its
  // count shows under its options as `motion.option_tally` reads it:
  // Ranked Pairs' head-to-head table or instant runoff's rounds, and the
  // outcome; this never counts it.
  let { data, viewer }: { data: Detail; id: string; viewer?: Viewer | null } = $props()
  const form = $props.id()
  const ranking = useRanking(() => data)

  const closed = $derived(!!data.closed)
  const secret = $derived(data.ballot === 'secret')
  const options = $derived(stances[data.method])
  // The reader's own latest stance: `given` is newest first, and a
  // secret ballot's row-level security already keeps everyone else's out
  // of it until the close, so the first match is always theirs.
  const mine = $derived(viewer ? (data.given.find((g) => g.member === viewer.actor) ?? null) : null)

  // How many, of those who gave a stance, gave each: an open ballot's
  // `given` holds every member's, so the latest per member counts.
  const counts = $derived.by(() => {
    const tally = new Map(options.map((s) => [s, 0]))
    const latest = new Map<string, Stance>()
    for (const g of data.given) {
      if (!latest.has(g.member)) {
        latest.set(g.member, g.stance)
      }
    }
    for (const s of latest.values()) {
      tally.set(s, (tally.get(s) ?? 0) + 1)
    }
    return tally
  })
  const bars = $derived(options.map((s) => ({ label: s, value: counts.get(s) ?? 0, tone: stanceTone[s] })))

  // Each stance's own lead icon: an affirmative one a check, an
  // objection a raised hand, an abstention a dash.
  const leads: Record<Stance, Component<any>> = {
    consent: icons.Check,
    for: icons.Check,
    object: icons.Hand,
    against: icons.Hand,
    abstain: icons.Minus,
  }
  // A stance's tone, narrowed to a button's own palette: once the
  // reader has given one, the others step back to quiet.
  const buttonTone = (s: Stance): 'positive' | 'danger' | 'quiet' => (stanceTone[s] === 'positive' ? 'positive' : stanceTone[s] === 'negative' ? 'danger' : 'quiet')
  const tone = (s: Stance) => (mine && mine.stance !== s ? 'quiet' : buttonTone(s))
  const word = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`

  // Counted once its close stands, its cutoff the close's receipt, which a
  // close shown at once, its day predicted, has none of yet: the stances
  // its cutoff fixes, its roll and its quorum are the server's to count,
  // so until it stands the panel draws no state, never passed or rejected
  // ahead of the count.
  const counted = $derived(closed && data.cutoff !== null)
  const state = $derived(counted ? (data.tally.passes ? ('passed' as const) : ('rejected' as const)) : closed ? null : ('open' as const))
  const by = $derived(data.terms.label.toLowerCase())
  // Where it stands, as the database computes it: passing or not while
  // open, passed or rejected once closed, short of its quorum if it is.
  const outcome = $derived.by(() => {
    if (closed && !counted) {
      return 'counted as its close stands'
    }
    if (secret && !closed) {
      return 'sealed until the close'
    }
    if (data.tally.passes === null) {
      return 'no stance counts'
    }
    const verb = closed ? (data.tally.passes ? 'passed' : 'rejected') : data.tally.passes ? 'passes' : 'does not pass'
    return `${verb} by ${by}${data.tally.quorate === false ? ', short of its quorum' : ''}`
  })
  const turnout = $derived(data.tally.counted === null ? null : `${data.tally.given ?? 0} of ${data.tally.counted} stances`)
  const votes = $derived(!closed && !!viewer && !!data.seated)
  const ranks = $derived(data.options.length > 1)

  // The count, once its close stands: each candidate a row, by Ranked
  // Pairs its ballots over each other and the pairs it won and locked in,
  // a pair whose locking turns on the order of equal margins said so; by
  // instant runoff its count in each round and the round it went in.
  const count = $derived(counted ? data.count : null)
  const named = (c: string) => candidate(data.options, c)
  // A candidate in a column's head or a Locked cell: its number, or none.
  const short = (c: string) => (c === 'none' ? 'none' : c)
  const table = (c: Count): { columns: Column[]; rows: Record<string, unknown>[] } => {
    const all = [...data.options.map((o) => String(o.n)), 'none']
    if (c.method === 'ranked-pairs') {
      const rows = c.rows
      return {
        columns: [
          { key: 'name', label: 'Option', kind: 'title', value: (r) => r.name },
          ...all.map((b) => ({ key: `over-${b}`, label: `Over ${short(b)}`, kind: 'number' as const, value: (r: Record<string, unknown>) => r[`over-${b}`] ?? null })),
          { key: 'locked', label: 'Locked over', kind: 'text', value: (r) => r.locked },
        ],
        rows: all.map((a) => {
          const won = rows.filter((p) => p.a === a && p.won)
          const locked = won
            .filter((p) => p.locked !== false)
            .map((p) => `${short(p.b)}${p.locked === null ? ' (by order)' : ''}`)
          return {
            id: a,
            name: named(a),
            ...Object.fromEntries(rows.filter((p) => p.a === a).map((p) => [`over-${p.b}`, p.n])),
            locked: locked.join(', ') || '—',
          }
        }),
      }
    }
    const rows = c.rows
    const rounds = [...new Set(rows.map((r) => r.round))]
    return {
      columns: [
        { key: 'name', label: 'Option', kind: 'title', value: (r) => r.name },
        ...rounds.map((n) => ({ key: `r${n}`, label: `Round ${n}`, kind: 'number' as const, value: (r: Record<string, unknown>) => r[`r${n}`] ?? null })),
        { key: 'went', label: 'Went', kind: 'text', value: (r) => r.went },
      ],
      rows: all.map((a) => {
        const of = rows.filter((r) => r.candidate === a)
        const gone = of.find((r) => r.gone)
        return { id: a, name: named(a), ...Object.fromEntries(of.map((r) => [`r${r.round}`, r.n])), went: gone ? `Round ${gone.round}` : '—' }
      }),
    }
  }
  const drawn = $derived(count ? table(count) : null)
  const method = $derived(count?.method === 'instant-runoff' ? 'instant runoff' : 'Ranked Pairs')

  // Each option's actions, and the motion's own, none naming an option.
  const of = (n: number | null) => data.actions.filter((m) => (m.option ?? null) === n)

  // An option's file by its name, opening its bytes; its document is
  // the graft's that joins documents to motions, which reads it as its
  // reader, drawn among the page's properties.
  const link = (o: Option): { value: string; href?: string } | null =>
    o.attachment ? { value: o.file ?? 'A file', href: `/attachments/${o.attachment}/content` } : null
  const listed = $derived(data.options.map((o) => ({ ...o, linked: link(o) })))

  // An action's arguments as chips: a member as their name, a policy as a
  // link to the motion that adopted it, a day as a date, any other by its
  // label as it reads, without what the form asking for it adds; a
  // wording that marks values is a sentence of its own below them.
  const given = (m: Labelled) => m.fields.filter((f) => m.args[f.name] !== undefined && m.args[f.name] !== '')
  const worded = (m: Labelled) => given(m).filter((f) => marked(String(m.args[f.name])))
  const shown = (label: string) => label.split(',')[0].replace(/\s*\(.*\)$/, '')
  const valued = (name: string, v: unknown) => (name === 'power' || name === 'role' ? power(v) : /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? date(v) : v)
  const args = (m: Labelled) =>
    given(m)
      .filter((f) => !marked(String(m.args[f.name])))
      .map((f) => {
        const v = m.args[f.name]
        if (f.name === 'member') {
          return { key: f.name, value: v, kind: 'person' as const }
        }
        if (f.name === 'policy') {
          return { key: f.name, value: v, href: `/motions/${String(v).split('/')[0]}`, record: 'motions' }
        }
        return { key: f.name, value: `${shown(f.label)}: ${valued(f.name, v)}` }
      })
</script>

{#snippet decides(m: Labelled)}
  <Row>
    <Note text="Decides: {m.label.toLowerCase()}." subtle />
    {#each args(m) as a (a.key)}
      <Cell value={a.value} kind={a.kind} record={a.record} href={a.href} />
    {/each}
  </Row>
  {#each worded(m) as f (f.name)}
    <Wording legal={String(m.args[f.name])} label={shown(f.label)} />
  {/each}
{/snippet}

{#snippet why()}
  {#if closed}
    The vote is closed.
  {:else if !viewer}
    Sign in as a member to vote.
  {:else if !data.seated}
    You are not on this motion's roll, so you may not vote.
  {:else if mine}
    Your stance: {mine.stance}, given {date(mine.at)}.
  {:else}
    You have given no stance yet.
  {/if}
{/snippet}

{#snippet ballot()}
  <Button type="submit" {form} lead={icons.CheckSquare}>{data.ranks ? 'Cast again' : 'Cast ballot'}</Button>
{/snippet}

{#snippet cast()}
  {#each options as s (s)}
    <Form action="vote" button submit={word(s)} tone={tone(s)} lead={leads[s]}>
      <Hidden name="stance" value={s} />
    </Form>
  {/each}
{/snippet}

<Panel
  title="Vote"
  icon={icons.Scales}
  status={state ? { label: state, tone: stateTone(state) } : null}
  meta="{closed ? 'Closed' : 'Closes'} {date(closed ? data.closed : data.deadline)}"
  help={why}
  actions={votes ? (ranks ? ballot : cast) : undefined}
>
  {#if secret && !closed}
    <Note text="Secret ballot: {turnout ?? 'sealed until the close'} given; the tally opens at the close." />
  {:else if !closed}
    <Tally items={bars} of={data.tally.counted ?? undefined} />
  {/if}
  <Note text={[outcome, turnout].filter(Boolean).join(' · ')} />

  {#each listed as o (o.n)}
    <Row>
      <Note text="Option {o.n}: {o.text}" />
      {#if o.linked}
        <Cell value={o.linked.value} href={o.linked.href} />
      {/if}
    </Row>
    {#each of(o.n) as m (m.id)}
      {@render decides(m)}
    {/each}
  {/each}
  {#if count && drawn}
    <Note text="Counted by {method}" subtle />
    <Table dense columns={drawn.columns} rows={drawn.rows} empty="No ballot counts" />
    <Note text={outcomeOf(data.options, count) ?? 'No ballot counts, so nothing is carried'} />
  {/if}
  {#each of(null) as m (m.id)}
    {@render decides(m)}
  {/each}
  {#each data.leaves as l (l.id)}
    <Note text="Leaves the {l.form} default, by {l.action}: {l.sentence}." subtle />
  {/each}
  {#if ranks && votes}
    <Note text="Your ballot: drag the options into your order, the one you prefer most first, and none of these where you would rather have none of those below it." subtle />
    <Form id={form} action="cast" bare>
      <Ordered name="ranking" rows={ranking.ranked} columns={[{ key: 'text', label: 'Option', kind: 'title', value: (r: { text: string }) => r.text }]} onmove={(a, b) => ranking.move(a, b)} />
      {#each ranking.ranked as r (r.id)}
        <Hidden name="rank" value={r.id} />
      {/each}
    </Form>
  {/if}
</Panel>
