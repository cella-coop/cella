<script lang="ts">
  import type { Component, Snippet } from 'svelte'
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import Info from 'phosphor-svelte/lib/Info'
  import type { Event, Link, PageLayout, Prop, Tab } from '../models/view.ts'
  import { typing } from '../models/keys.ts'
  import { abandon } from '../models/navigation.ts'
  import { inked, inkOf } from '../models/ink.ts'
  import Activity from './Activity.svelte'
  import Centred from './Centred.svelte'
  import Frame from './PageFrame.svelte'
  import Icon from './Icon.svelte'
  import ChartBar from 'phosphor-svelte/lib/ChartBar'
  import LinkIcon from 'phosphor-svelte/lib/Link'
  import Heading from './Heading.svelte'
  import Notes from './Notes.svelte'
  import Panel from './Panel.svelte'
  import Pointers from './Pointers.svelte'
  import Pill from './Pill.svelte'
  import Stats from './Stats.svelte'
  import Properties from './Properties.svelte'
  import Prose from './Prose.svelte'
  import Related from './Related.svelte'
  import { useTab } from '../hooks/useTab.ts'
  import { judging } from '../hooks/useRefusals.ts'

  // The one record page, one centred column: in the content, the
  // record's title, large, its own words where it holds them as text,
  // its free-form content, and under a hairline its Activity, oldest
  // first, with the box that adds a comment where
  // its kind takes comments; in the drawer's Details panel, its
  // properties, under the fields its slices set there, and Related on
  // the drawer itself, nothing boxed. The
  // header is a breadcrumb, the record's collection as the sidebar shows
  // it, then the record's title; its reference sits under the title.
  // The first tab, the overview, is laid out by the page's layout: in
  // `body`, the record's body, then its panels; in `panels`, its panels,
  // then the body in a Notes panel at their foot, or only its "Add a
  // note" while it holds nothing. Its slices' computed figures are one
  // panel of them, Figures, before the slices' own. A heading heads
  // content: an empty Activity, Related or Figures draws none. The
  // title, the body's text and every panel's content start at one edge,
  // the column's inset.
  let {
    eyebrow,
    title,
    icon,
    subtitle,
    summary,
    back,
    tabs = [],
    tab,
    layout = 'panels',
    wide = false,
    body,
    blank = false,
    record = title,
    properties = [],
    figures = [],
    history = [],
    related = [],
    linking = [],
    activity = [],
    actions,
    writing = false,
    unconfirmed = false,
    stood = true,
    comment,
    fields,
    refused = {},
    foreseen = {},
    present = [],
    children,
  }: {
    eyebrow: string
    title: string
    // The record's own icon where it has one, else its collection's;
    // drawn in the record's own ink before its title. None draws none.
    icon?: Component<any>
    // The record's reference, its id or address, quiet under its title.
    subtitle?: string
    // The record's own words, under its title on the first tab.
    summary?: string | null
    // Its collection, by the name and icon the sidebar gives it.
    back: { href: string; label: string; icon?: Component<any> }
    // The page's tabs, as pills in the header when there are two or more,
    // and the open one, whose blocks the content holds; the first is the
    // record's content, and only it shows the Activity.
    tabs?: Tab[]
    tab?: string
    // How the overview opens, and the record's body, whether it holds
    // nothing yet, and the record's address, which the Notes panel keys
    // its opening by.
    layout?: PageLayout
    // The open tab lists a collection, which takes the content's width
    // rather than the column's.
    wide?: boolean
    body?: Snippet
    blank?: boolean
    record?: string
    properties?: Prop[]
    // Its computed figures, every slice's, one panel of `Stat`s on the
    // overview: after the body in the `body` layout, first in `panels`.
    figures?: Prop[]
    // The log's four, Created, Updated and by whom, where a crowded page
    // keeps them out of its properties: its own History, at the foot.
    history?: Prop[]
    related?: Link[]
    // What links to the record, the reference index's Refs to it as the
    // reader resolves them: Linked from, after its slices' panels on the
    // overview.
    linking?: Link[]
    activity?: Event[]
    actions?: Snippet
    // Whether a write of the record's, which its page predicts, is under
    // way: its writes are pending past 100 ms.
    writing?: boolean
    // Whether a part of the record is drawn as a write predicts it, until
    // the read the write brings lands: its column, its name and its
    // Details pending past 100 ms (`PageFrame`'s `unconfirmed`); and
    // whether the writes that ended stood, so the page says Saved.
    unconfirmed?: boolean
    stood?: boolean
    // The box that adds a comment, under the Activity.
    comment?: Snippet
    // What the record's slices set in the Details, over its properties.
    fields?: Snippet
    // The writes on the record the reader may not make, each by its name
    // with why, as the server judged them before they are made: every form
    // on the page that is its one button draws itself unavailable, its
    // reason its tooltip, and is judged again when it is made.
    refused?: Record<string, string>
    // The verdicts on the record whose own guards refuse them on the record
    // as read, each by its name with the guard's reason, drawn so only
    // while the page draws the record as read (immediate intent).
    foreseen?: Record<string, string>
    // Who else is on the record's page, by address: their discs in the
    // header, before its writes.
    present?: string[]
    children?: Snippet
  } = $props()

  judging(
    () => refused,
    () => foreseen,
  )

  const id = $props.id()
  const first = $derived(!tab || tab === tabs[0]?.id)
  // The open tab's name, which a section in it that holds nothing leaves
  // unrepeated.
  useTab(() => tabs.find((t) => t.id === tab)?.label)
  // A figure with no value says nothing; with none left there is no
  // Figures panel.
  const shown = $derived(figures.filter((f) => f.value !== null && f.value !== undefined && f.value !== ''))
  // A record a property's chip already links, as an invoice's client, is
  // not listed again in Related.
  const linked = $derived(new Set(properties.map((p) => p.href).filter(Boolean)))
  const listed = $derived(related.filter((r) => !linked.has(r.href)))

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && !e.defaultPrevented && !typing(e) && !document.querySelector('dialog[open]')) {
      goto(back.href).catch(abandon)
    }
  }
</script>

<svelte:window {onkeydown} />

{#snippet details()}
  {@render fields?.()}
  <Properties items={[...properties, ...history]} />
  {#if listed.length}
    <section class="related" aria-labelledby="{id}-related">
      <Heading id="{id}-related" title="Related" count={listed.length} />
      <Related items={listed} />
    </section>
  {/if}
{/snippet}

<Frame
  {title}
  caption={eyebrow}
  {back}
  {actions}
  {writing}
  {unconfirmed}
  {stood}
  {present}
  panels={[{ id: 'details', label: 'Details', icon: Info, body: details }]}
>
  {#snippet bar()}
    {#if tabs.length > 1}
      <nav class="tabs" aria-label="{eyebrow} tabs">
        {#each tabs as t, i (t.id)}
          <Pill href={i === 0 ? page.url.pathname : `${page.url.pathname}?tab=${t.id}`} on={t.id === tab}>{t.label}</Pill>
        {/each}
      </nav>
    {/if}
  {/snippet}
  <!-- One column of a readable width, centred in the content: the
       record's title, its body and its panels flush with its left edge;
       a tab listing a collection takes the content's width. -->
  <Centred {wide} {unconfirmed}>
    <hgroup>
      <h1 class="record">
        {#if icon}<span class="mark" style={inked(inkOf(title))}><Icon {icon} /></span>{/if}
        {title}
      </h1>
      {#if subtitle}<p class="reference">{subtitle}</p>{/if}
    </hgroup>
    {#if first && summary}<Prose text={summary} />{/if}
    <!-- Keyed by the record shown, so a body reused for the next record
         starts afresh over its own document, never keeps the last. -->
    {#if first && layout === 'body'}{#key record}{@render body?.()}{/key}{/if}
    {#if first && shown.length}
      <Panel title="Figures" icon={ChartBar}>
        <Stats items={shown} />
      </Panel>
    {/if}
    {@render children?.()}
    {#if first && layout === 'panels' && body}
      {#key record}
        <Notes {record} {blank}>{@render body()}</Notes>
      {/key}
    {/if}
    <!-- Linked from ends the overview's panels, after its Notes. -->
    {#if first && linking.length}
      <Panel title="Linked from" icon={LinkIcon} count={linking.length}>
        <Related items={linking} />
      </Panel>
    {/if}
    {#if first && (activity.length || comment)}
      <!-- Its heading heads what happened: with no event and no thread
           yet, only the box that adds a comment shows. -->
      <section class="activity" class:events={activity.length > 0} aria-labelledby="{id}-activity">
        <div class="head"><Heading id="{id}-activity" title="Activity" /></div>
        {#if activity.length}<Activity items={activity} />{/if}
        {@render comment?.()}
      </section>
    {/if}
    <!-- Where the others on the record point, over the column. -->
    <Pointers />
  </Centred>
</Frame>

<style>
  .tabs {
    display: flex;
    gap: var(--space-1);
  }
  .record {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-2xl);
    padding-inline: var(--inset);
    overflow-wrap: anywhere;
  }
  hgroup {
    display: grid;
    gap: var(--space-1);
  }
  .reference {
    padding-inline: var(--inset);
    color: var(--text-muted);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
  .mark {
    display: inline-flex;
    flex: none;
    color: var(--mark);
  }
  /* The Activity under a hairline, under the one heading. A thread is
     the comment block's own, which only it knows it holds: its
     conversations show the heading as the events do. */
  .activity {
    display: grid;
    gap: var(--space-3);
    margin-top: var(--space-2);
    padding: var(--space-4) var(--inset) 0;
    border-top: 1px solid var(--line);
  }
  .activity:not(.events):not(:has([data-conversation])) > .head {
    display: none;
  }
  /* Related under the one heading, a small gap under it as under each of
     the Properties' sections. */
  .related {
    display: grid;
    gap: var(--space-2);
    margin-top: var(--space-3);
    padding-inline: var(--inset, 0);
  }
  .related:first-child {
    margin-top: 0;
  }
</style>
