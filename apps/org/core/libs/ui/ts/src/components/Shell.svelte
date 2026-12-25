<script lang="ts">
  import type { Snippet } from 'svelte'
  import { afterNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import '../styles/tokens.css'
  import '../styles/base.css'
  import CaretDown from 'phosphor-svelte/lib/CaretDown'
  import CaretLeft from 'phosphor-svelte/lib/CaretLeft'
  import CaretRight from 'phosphor-svelte/lib/CaretRight'
  import CaretUpDown from 'phosphor-svelte/lib/CaretUpDown'
  import Tick from './Tick.svelte'
  import Desktop from 'phosphor-svelte/lib/Desktop'
  import Moon from 'phosphor-svelte/lib/Moon'
  import Plus from 'phosphor-svelte/lib/Plus'
  import SquaresFour from 'phosphor-svelte/lib/SquaresFour'
  import Sun from 'phosphor-svelte/lib/Sun'
  import X from 'phosphor-svelte/lib/X'
  import type { Jump, Nav, Person, Theme } from '../models/view.ts'
  import { listed, runs } from '../models/arrange.ts'
  import type { Outcome as Done } from '../models/outcome.ts'
  import { useShell } from '../hooks/useShell.ts'
  import type { Lens } from '../hooks/ShellState.svelte.ts'
  import { usePinned } from '../hooks/usePinned.ts'
  import { clear as clearDrafts } from '../hooks/drafts.svelte.ts'
  import Button from './Button.svelte'
  import { useRemember } from '../hooks/useRemember.ts'
  import { mark } from '../marks.ts'
  import { inked } from '../models/ink.ts'
  import type { Search } from '../hooks/CommandState.svelte.ts'
  import Avatar from './Avatar.svelte'
  import Logo from './Logo.svelte'
  import Command from './Command.svelte'
  import DemoBanner from './DemoBanner.svelte'
  import Icon from './Icon.svelte'
  import Outcome from './Outcome.svelte'
  import Popover from './Popover.svelte'
  import { typing } from '../models/keys.ts'
  import { worn } from '../models/theme.ts'
  import favicon from '@cella/brand/favicon.svg?url'

  // The shell: the sidebar and the content beside it; the last write's
  // outcome floats above. ] shows or hides every page's drawer. The
  // sidebar shows the circle the member is in: its top stays put, the
  // coop selector, the Inbox, Activity and Pinned, the views the
  // member pinned, the same in every circle. Its middle, which alone
  // scrolls, lists the features the circle shows, each under its group,
  // in the coop's layout's order, so a feature two circles show sits in
  // the same group in the same place in both, then More…. Its foot stays put too: the command menu and
  // the acting member's account.
  let {
    scope,
    nav,
    actor,
    demo = false,
    copy = 0,
    ends = 0,
    join = '',
    theme,
    outcome,
    source,
    drawer,
    kept = '',
    people,
    circles = [],
    lens = null,
    children,
  }: {
    // The coop the shell serves: its address, name and legal name.
    scope: { address: string; name: string; legal: string | null; logo?: string | null }
    nav: Nav
    actor: Person | null
    // A demo build, whose banner every page wears.
    demo?: boolean
    // A visitor's copy of the demo: the seconds idle before it resets.
    copy?: number
    // When it resets however busy, in seconds since 1970; 0, never.
    ends?: number
    // The copy's room's join code; '', no link to share.
    join?: string
    theme: Theme
    outcome: Done | null
    // What the command menu searches, read by the shell's query.
    source: Search
    drawer: boolean
    // The sidebar accordions the viewer opened or shut, as their cookie holds them.
    kept?: string
    // The names of the people the coop knows, by address.
    people: Record<string, string>
    // The circles the member reads, the assembly first, then those they
    // sit in, each with its features spelt as one listing, and the one
    // they are in, the assembly where their cookie names none.
    circles?: { id: string; name: string; sits: boolean; assembly?: boolean; features?: string; icon?: string | null }[]
    lens?: Lens | null
    children: Snippet
  } = $props()

  const state = useShell(() => outcome, () => drawer, () => people, () => lens, () => circles, () => nav, () => kept)
  const pinned = usePinned()
  const remembered = useRemember(() => scope.address, () => actor, () => circles)

  // Signs out once the actor's name and circles are kept, so the sign-in
  // page it lands on names them as they are now, as after a rename.
  // `submit()` fires no submit event, so it posts once.
  async function signOut(e: SubmitEvent) {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    clearDrafts()
    await remembered.written()
    form.submit()
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== ']' || e.metaKey || e.ctrlKey || e.altKey || typing(e) || document.querySelector('dialog[open]')) {
      return
    }
    state.show()
    e.preventDefault()
  }

  // What the command menu jumps to: every collection, those kept out of the
  // sidebar too, and every settings page but a page of one thing, whose
  // address needs the thing it is of.
  const collections: Jump[] = $derived(
    nav.flatMap((g) => g.items.filter((i) => g.group !== 'platform' || i.listed !== false).map((i) => ({ title: i.title, href: i.href, kind: g.group }))),
  )
  // The people the shell already knows, by name, so Jump to finds a
  // person at once, before every collection's index is read.
  const everyone: Jump[] = $derived(Object.entries(people).map(([address, name]) => ({ title: name, sub: address, href: `/people/${encodeURIComponent(address)}`, kind: 'people' })))
  const here = (href: string) => page.url.pathname === href || page.url.pathname.startsWith(`${href}/`)
  const back = $derived(page.url.pathname + page.url.search)
  // Whether a pin's address is the page open, a bare `?` as none.
  const opened = (href: string) => href.replace(/\?$/, '') === back
  // A collection's own icon, as the sidebar draws it, for a pin of a
  // preset that names no mark of its own.
  const owner = (collection: string) => nav.flatMap((g) => g.items).find((i) => i.href === `/${collection}`)?.icon
  // The circles the selector lists: those the member sits in, and the one
  // they are in where they do not, so it shows checked; the assembly is the
  // coop's own row.
  const sat = $derived(circles.filter((c) => !c.assembly && (c.sits || c.id === lens?.id)))
  // The theme button cycles system, light, dark; its icon is the current one.
  const cycle = { system: 'light', light: 'dark', dark: 'system' } as const
  const marks = { system: Desktop, light: Sun, dark: Moon } as const
  const next = $derived(cycle[theme])

  // The circle the member is in, the assembly where the server named none,
  // and whether it is the assembly, the coop's own row.
  const root = $derived(circles.find((c) => c.assembly) ?? null)
  const inside = $derived(lens ?? root)
  const working = $derived(inside && inside.id !== root?.id ? inside : null)
  // The menu items it shows in the layout's order, as runs: a group's
  // items together under its name, what the circle does not show left
  // out, never moved (`circle.features`); each menu item,
  // `feature.collection`, one entry, that collection of its feat, where
  // the sidebar lists it, whichever feat provides it.
  const owned = (entry: string) => {
    const [feature, collection] = entry.split('.')
    return (nav.find((g) => g.group === 'feature')?.items ?? []).filter((i) => i.feature === feature && i.href === `/${collection}` && i.listed !== false)
  }
  const features = $derived(
    runs(listed(inside?.features ?? ''))
      .map((r) => ({ group: r.group, items: r.items.flatMap((i) => owned(i.placed.value)) }))
      .filter((r) => r.items.length),
  )
  type Items = Nav[number]['items']
  const holds = (items: Items) => items.some((i) => here(i.href))
  const waits = (items: Items) => items.reduce((n, i) => n + (i.waiting ?? i.count ?? 0), 0)
  // The group the page is in, Settings' where it is one of its pages.
  const held = $derived(nav.find((g) => g.items.some((i) => here(i.href) && i.href !== '/'))?.group)
  // Settings' collections by subgroup, in its areas' order; Organization
  // gains the circle's own features page, a page of one normally kept off
  // the sidebar (`listed: false`), since here it is always the circle the
  // member is in, the same one More… opens from the features list: right
  // after the settings pages, before the feats' collections, as Imports.
  const parts = (group: string) => {
    const by = new Map<string, Nav[number]['items']>()
    for (const item of (nav.find((g) => g.group === group)?.items ?? []).filter((i) => i.listed !== false)) {
      const key = item.subgroup ?? ''
      by.set(key, [...(by.get(key) ?? []), item])
    }
    if (group === 'platform' && inside) {
      const items = by.get('Organization') ?? []
      const at = items.reduce((n, i, k) => (i.href.startsWith('/settings/') ? k + 1 : n), 0)
      by.set('Organization', [...items.slice(0, at), { href: `/settings/features/${inside.id}`, title: 'Features', icon: SquaresFour }, ...items.slice(at)])
    }
    const parted = [...by].map(([sub, items]) => ({ sub, items }))
    return parted.sort((a, b) => areas.indexOf(a.sub) - areas.indexOf(b.sub))
  }
  // Settings is its own sidebar, in place of the features, while a page
  // of it is open: the member's own pages, then the coop's. The account
  // menu leads into it at Personal, the coop menu at Organization.
  const areas = ['Personal', 'Organization']
  const settings = $derived(held === 'platform')
  const opens = (area: string) => (parts('platform').find((p) => p.sub === area) ?? parts('platform')[0])?.items[0]?.href
  const personal = $derived(opens('Personal'))
  const organization = $derived(opens('Organization'))
  state.follow(() => back, () => settings, afterNavigate)
</script>

<svelte:window {onkeydown} />

<!-- The brand's mark, as the site wears it, on every page of the app. -->
<svelte:head>
  <link rel="icon" type="image/svg+xml" href={favicon} />
</svelte:head>

<!-- Collections, each its icon, its title and its count where it has one. -->
{#snippet links(items: Items, ink?: number)}
  <ul>
    {#each items as item (item.href)}
      <li>
        <a href={item.href} class:on={here(item.href)} aria-current={here(item.href) ? 'page' : undefined}>
          <span class="glyph" class:inked={ink !== undefined} style={ink !== undefined ? inked(ink) : undefined}><Icon icon={item.icon} /></span>{item.title}
          {#if item.count}<span class="count" aria-label="{item.count} waiting">{item.count}</span>{/if}
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

<!-- Settings' collections, labelled by subgroup where it has several. -->
{#snippet list()}
  {const ps = $derived(parts('platform'))}
  {#each ps as part (part.sub)}
    {#if ps.length > 1}<p class="group">{part.sub}</p>{/if}
    {@render links(part.items)}
  {/each}
{/snippet}

<div class="shell" {@attach worn(theme)}>
  <nav class="sidebar" aria-label="Main">
    {#if settings}
    <div class="top">
      <a class="leave" href={state.left}><Icon icon={CaretLeft} size="0.8rem" />Back to app</a>
    </div>
    <div class="middle">
      <p class="heading">Settings</p>
      {@render list()}
    </div>
    {:else}
    <div class="top">
    <div class="coop">
      <Popover label="Organization: {scope.name}{working ? ` / ${working.name}` : ''}">
        {#snippet trigger()}
          <Logo name={scope.name} logo={scope.logo} />
          <!-- Through a circle, the circle is the name and the coop its
               eyebrow. -->
          {#if working}
            <span class="names"><span>{scope.name}</span><b class="name">{working.name}</b></span>
          {:else}
            <b class="name">{scope.name}</b>
          {/if}
          <Icon icon={CaretUpDown} size="0.9em" />
        {/snippet}
        <!-- The coop and its circles are one radio group: the coop, whose
             root is the assembly, chooses the assembly, a circle chooses itself,
             and every collection reads the one chosen's own records. -->
        <form method="post" action="/lens" class="list" role="group" aria-label="Organization">
          <input type="hidden" name="back" value={back} />
          <button role="menuitemradio" aria-checked={!working} class="item" name="lens" value={root?.id ?? ''}>
            <Logo name={scope.name} logo={scope.logo} size="sm" />
            <span class="names">
              <b>{scope.name}</b>
              <span>{scope.legal ?? scope.address}</span>
            </span>
            {#if !working}<Tick />{/if}
          </button>
          {#if sat.length}
            <p class="label">Circles</p>
            {#each sat as c (c.id)}
              <button role="menuitemradio" aria-checked={working?.id === c.id} class="item" name="lens" value={c.id}>
                {c.name}{#if working?.id === c.id}<Tick />{/if}
              </button>
            {/each}
          {/if}
        </form>
        {#if organization}<hr /><a class="item" role="menuitem" href={organization}>Settings</a>{/if}
      </Popover>
    </div>

    <!-- Always here, above the features: what waits on the acting member. -->
    {@render links(nav.find((g) => g.group === 'home')?.items ?? [])}

    <!-- Pinned, the one place the same in every circle: the views the
         member pinned, each opening at its own address. -->
    <div class="pinned">
      <p class="label">Pinned</p>
      {#if pinned.list.length}
        <ul aria-label="Pinned">
          {#each pinned.list as f (`${f.collection} ${f.view}`)}
            {const on = $derived(opened(f.href))}
            <li>
              <a href={f.href} class:on aria-current={on ? 'page' : undefined}>
                <Icon icon={f.icon ? mark(f.icon) : (owner(f.collection) ?? mark())} /><span class="title">{f.name}</span>
              </a>
              <!-- Unpinned from here as from its chip's menu, shown while its
                   row is hovered or holds focus (the operator, 20 Nov). -->
              <button type="button" class="unpin" aria-label="Unpin {f.name}" title="Unpin" onclick={() => pinned.unpin(f.collection, f.view)}>
                <Icon icon={X} size="0.85em" />
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="hint empty">Pin a view from its tab's menu.</p>
      {/if}
    </div>

    </div>

    <!-- The features of the circle the member is in, in its order: a run
         under an accordion, the name and a caret, no
         icon, open, its collections indented on a guide line; a run under
         none listed flat. More… opens the circle's features page. -->
    <div class="middle">
      {#each features as run}
        {#if run.group}
          {const key = $derived(`feature:${run.group}`)}
          {const open = $derived(state.expanded(key, holds(run.items)))}
          <button class="head" aria-expanded={open} onclick={() => state.toggle(key, holds(run.items))}>
            <span class="title">{run.group}</span>
            <span class="caret"><Icon icon={open ? CaretDown : CaretRight} size="0.7rem" /></span>
            {#if !open && waits(run.items)}<span class="dot" aria-label="{waits(run.items)} waiting in {run.group}"></span>{/if}
          </button>
          {#if open}<div class="tree">{@render links(run.items)}</div>{/if}
        {:else}
          {@render links(run.items)}
        {/if}
      {/each}
      {#if inside}<span class="more"><Button tone="subtle" href="/settings/features/{inside.id}"><Icon icon={Plus} size="0.8rem" />More…</Button></span>{/if}
    </div>
    {/if}

    <div class="foot">
    <Command {collections} {source} known={everyone} />
    <div class="account">
      <Popover label="Account: {actor?.name ?? 'no one signed in'}" side="top" wide>
        {#snippet trigger()}
          {#if actor}<Avatar name={actor.name} size="1.5rem" />{:else}<span class="avatar" aria-hidden="true">–</span>{/if}
          <span class="names">
            <b>{actor?.name ?? 'No one signed in'}</b>
          </span>
          <Icon icon={CaretUpDown} size="0.9em" />
        {/snippet}
        <!-- The menu's head: who is signed in, and the theme as one button
             that cycles system, light and dark. -->
        <div class="head-row">
          <p class="label">{actor ? 'Signed in' : 'Theme'}</p>
          <form method="post" action="/theme" class="theme">
            <input type="hidden" name="back" value={back} />
            <button name="theme" value={next} title="Theme: {theme}. Switch to {next}" aria-label="Theme: {theme}. Switch to {next}">
              <Icon icon={marks[theme]} />
            </button>
          </form>
        </div>
        {#if actor}
          <p class="hint">{actor.address}, on this device</p>
          <div class="list">
            {#if personal}<a class="item" role="menuitem" href={personal}>Settings</a>{/if}
            <!-- Drops every draft this browser kept before it leaves as
                 this person: an earlier one's name answers to no one once
                 it has signed out. -->
            <form method="post" action="/sign-out" class="list" onsubmit={signOut}>
              <button class="item">Sign out</button>
            </form>
          </div>
        {/if}
      </Popover>
    </div>
    </div>
  </nav>

  <main class="main">
    {@render children()}
  </main>
</div>
{#if demo}
  <DemoBanner {copy} {ends} {join} />
{/if}

{#if state.outcome}
  <Outcome outcome={state.outcome} ondismiss={() => state.dismiss()} />
{/if}

<style>
  .shell {
    display: grid;
    grid-template-columns: var(--sidebar) minmax(0, 1fr);
    height: 100dvh;
    /* The demo's banner, a fixed strip at the viewport's foot
       (`DemoBanner.svelte`), sets this as it mounts; 0 outside a demo. */
    padding-bottom: var(--demo-banner-h, 0px);
    box-sizing: border-box;
  }
  /* Top and foot stay put; only the middle scrolls. */
  .sidebar {
    position: relative;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    min-height: 0;
    padding: var(--space-3);
    font-size: var(--text-sm);
  }
  .top {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
    padding-bottom: var(--space-4);
  }
  /* Settings' way back to where the member left the app. */
  .leave {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: 1.9rem;
    padding: 0 var(--space-2);
    border-radius: var(--radius-control);
    color: var(--text-muted);
    font-weight: 500;
  }
  .leave:hover {
    background: var(--hover);
    color: var(--text);
  }
  .middle {
    min-height: 0;
    overflow-y: auto;
  }
  /* Pinned stay in the top, so a long list scrolls in its own place. */
  .pinned ul {
    max-height: 12rem;
    overflow-y: auto;
  }
  .pinned .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* A pin's ✕ at its row's end, over its link, seen while the row is
     hovered or focus is in it; the name ends short of it then. */
  .pinned li {
    position: relative;
  }
  .unpin {
    position: absolute;
    inset-block: 0;
    inset-inline-end: var(--space-1);
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-1);
    border: none;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    opacity: 0;
  }
  .unpin:hover {
    color: var(--text);
  }
  .pinned li:hover .unpin,
  .pinned li:focus-within .unpin {
    opacity: 1;
  }
  .pinned li:hover .title,
  .pinned li:focus-within .title {
    padding-inline-end: var(--space-4);
  }
  /* One column no wider than the sidebar: a long name truncates rather
     than widen it. */
  .foot {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
    padding-top: var(--space-2);
  }
  /* An accordion of the circle's: the icon, the name and a quiet
     caret, as a collection's row is drawn; open, its collections hang
     from a guide line. */
  .head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    height: 1.9rem;
    padding: 0 var(--space-2);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text-muted);
    font-weight: 500;
    text-align: start;
    cursor: pointer;
  }
  .head:hover {
    background: var(--hover);
    color: var(--text);
  }
  .head:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 1px;
  }
  .head .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .caret {
    display: flex;
    color: var(--text-subtle);
  }
  .tree {
    margin: 1px 0 var(--space-2) calc(var(--space-2) + 1px);
    padding-left: var(--space-1);
    border-left: 1px solid var(--line);
  }
  /* The circle's features page, after its features: subtle, no filled
     background even when it stands current, its + at the row's end. */
  /* More…: the standard subtle Button, at the list's right, set apart
     from the features above it. */
  .more {
    display: flex;
    justify-content: flex-end;
    margin-top: var(--space-3);
  }
  /* Something in a shut accordion waits on the acting member. */
  .dot {
    margin-inline-start: auto;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent-fill);
  }
  .main {
    position: relative;
    margin: var(--frame-margin) var(--frame-margin) var(--frame-margin) 0;
    --surface: var(--panel);
    background: var(--surface);
    border-radius: var(--radius-panel);
    min-height: 0;
    overflow: hidden;
  }
  .name {
    flex: 1;
    min-width: 0;
    font-family: var(--font-display);
    font-weight: 500;
    font-size: var(--text-md);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .names {
    display: grid;
    flex: 1;
    min-width: 0;
    line-height: 1.25;
    text-align: start;
  }
  .names b {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .names span {
    font-size: var(--text-xs);
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .list {
    display: grid;
  }
  hr {
    margin: var(--space-1) var(--space-2);
    border: none;
    border-top: 1px solid var(--line);
  }
  .item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-1) var(--space-2);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    text-align: start;
    cursor: pointer;
  }
  .head-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }
  .theme button {
    display: grid;
    place-items: center;
    padding: var(--space-1);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .theme button:hover,
  .theme button:focus-visible {
    background: var(--hover);
    color: var(--text);
  }
  .avatar {
    display: grid;
    place-items: center;
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    background: var(--sunk);
    font-size: var(--text-2xs);
    font-weight: 500;
    color: var(--text-muted);
  }
  /* Settings' own title, standing apart from its subsections (.group):
     the sidebar's heading, as the coop's name is the main sidebar's. */
  .heading {
    margin: 0;
    padding: var(--space-2) var(--space-2) var(--space-3);
    font-family: var(--font-display);
    font-weight: 500;
    font-size: var(--text-md);
    color: var(--text);
  }
  .label,
  .group {
    font-size: var(--text-xs);
    font-weight: 500;
    color: var(--text-subtle);
    padding: var(--space-2) var(--space-2) var(--space-1);
  }
  ul + .group {
    margin-top: var(--space-3);
  }
  .hint {
    font-size: var(--text-xs);
    color: var(--text-muted);
    padding: 0 var(--space-2) var(--space-1);
  }
  /* An empty section's prompt: quieter than anything it will hold, a step
     below the muted text, text-subtle the dimmest that still clears AA,
     and set in a tad from its heading. */
  .hint.empty {
    font-style: italic;
    color: var(--text-subtle);
    padding-inline-start: var(--space-3);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  ul a {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: 1.9rem;
    padding: 0 var(--space-2);
    border-radius: var(--radius-control);
    color: var(--text-muted);
  }
  ul a:hover {
    background: var(--hover);
    color: var(--text);
  }
  ul a.on {
    background: var(--hover);
    color: var(--text);
    font-weight: 500;
  }
  /* A feature's collections keep plain icons (the operator, 16 Nov: no
     icon colours in the sidebar for features); an `ink` passed to `links`
     colours a row's icon where one is wanted. */
  .glyph {
    display: inline-flex;
    flex: none;
  }
  .glyph.inked {
    color: var(--mark);
  }
  /* How many rows wait: a small pill, quiet beside its name. */
  .count {
    margin-inline-start: auto;
    min-width: 1.1rem;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--sunk);
    color: var(--text-muted);
    font-size: var(--text-2xs);
    font-weight: 600;
    line-height: 1.1rem;
    text-align: center;
  }
  @media (max-width: 700px) {
    .shell {
      grid-template-columns: 1fr;
      grid-template-rows: auto 1fr;
    }
    .sidebar {
      max-height: 40dvh;
    }
    .main {
      margin: 0;
      border-radius: 0;
    }
  }
</style>
