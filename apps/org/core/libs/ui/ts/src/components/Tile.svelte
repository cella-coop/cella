<script lang="ts">
  import type { Component } from 'svelte'
  import type { Column } from '../models/view.ts'
  import { cellCurrency, show } from '../models/format.ts'
  import { inked, inkOf } from '../models/ink.ts'
  import { useShell } from '../hooks/useShell.ts'
  import Avatar from './Avatar.svelte'
  import Value from './Value.svelte'
  import Icon from './Icon.svelte'
  import More from './More.svelte'
  import { menued } from '../attachments/menu.ts'
  import Warning from 'phosphor-svelte/lib/Warning'
  import type { Menus } from '../hooks/MenuState.svelte.ts'
  import type { IntentState } from '../hooks/IntentState.svelte.ts'
  import { pending } from '../attachments/pending.ts'
  import { tipped } from '../attachments/tip.ts'

  // An item as a card in a gallery or on a board, compact and calm:
  // a muted reference (the first monospaced field the view chose) at the
  // top left and, at the right, the avatar of the first field naming a
  // person; then its title, two lines at most, after its own icon; then
  // the other chosen fields as quiet chips, wrapping, none labelled and
  // an empty one drawn not at all; and a muted line at the foot for the
  // first created or updated date. The whole card opens the item; on a
  // board, it is also what is dragged between columns. With `menus`, its
  // context menu, the ⋯ in its top corner on hover and focus, over the
  // reference's avatar. With `intent`, its move between a board's
  // columns: pending past 100 ms and moving past 400 ms while it is under
  // way, and, where its last move did not stand, a mark in its foot
  // corner whose tooltip says why.
  let {
    row,
    titled,
    shown,
    href,
    group,
    from,
    dragging = false,
    icon,
    menus,
    intent,
  }: {
    row: any
    titled: Column
    shown: Column[]
    href?: string
    // On a board: the group its cards move in, and the column it is in.
    group?: string
    from?: string
    dragging?: boolean
    // The row's own icon, before its title, in its own ink; none draws
    // none.
    icon?: Component<any>
    menus?: Menus
    intent?: IntentState<string>
  } = $props()

  const shell = useShell()
  const filled = (c: Column) => show(c.value(row), c.kind) !== '—'
  const ref = $derived(shown.find((c) => c.kind === 'mono' && filled(c)))
  const who = $derived(shown.find((c) => c.kind === 'person' && filled(c)))
  const dated = $derived(shown.find((c) => c.kind === 'date' && /^(created|updated)/i.test(c.label) && filled(c)))
  const chips = $derived(shown.filter((c) => c !== ref && c !== who && c !== dated && filled(c)))
  const address = $derived(who ? String(who.value(row)) : '')
  const name = $derived(shell.name(address) ?? address)
  // A boolean of its own, so the attachment pacing it is made once per
  // move, not again as its phase moves.
  const writing = $derived(!!intent?.writing)
  const why = $props.id()
</script>

{#snippet body()}
  <!-- A reference heads the card with the avatar at its right; with none,
       the avatar sits at the end of the title's first line, so no empty
       row opens the card. -->
  {#if ref}
    <span class="top">
      <span class="ref">{show(ref.value(row), ref.kind, cellCurrency(ref, row))}</span>
      {#if who}<span class="who" title="{who.label}: {name}"><Avatar {name} size="1.25rem" /></span>{/if}
    </span>
  {/if}
  <span class="title">
    {#if icon}<span class="mark" style={inked(inkOf(String(titled.value(row))))}><Icon {icon} /></span>{/if}
    <span class="text">{titled.value(row)}</span>
    {#if who && !ref}<span class="who" title="{who.label}: {name}"><Avatar {name} size="1.25rem" /></span>{/if}
  </span>
  {#if chips.length}
    <span class="chips">
      {#each chips as c (c.key)}
        <Value value={c.value(row)} kind={c.kind} tone={c.tone?.(row)} states={c.states} record={c.record} currency={cellCurrency(c, row)} size="card" />
      {/each}
    </span>
  {/if}
  {#if dated}
    <span class="foot">{dated.label} {show(dated.value(row), dated.kind, cellCurrency(dated, row))}</span>
  {/if}
{/snippet}

{#snippet tile()}
  {#if href}
    <a
      class="tile"
      class:dragging
      {href}
      data-drag-item={group}
      data-drag-id={group ? row.id : undefined}
      data-drag-from={from}
      data-drag-handle={group ? '' : undefined}
      draggable={group ? false : undefined}
      aria-roledescription={group ? 'draggable card' : undefined}
    >
      {@render body()}
    </a>
  {:else}
    <div class="tile">{@render body()}</div>
  {/if}
{/snippet}

{#if menus || intent}
  <div class="menued" class:dragging {@attach pending(writing)} {@attach menus && menued(menus.state, () => menus.opening(row))}>
    {@render tile()}
    {#if menus}<More menu={menus.state} label={menus.opening(row).label} opening={() => menus.opening(row)} at="corner" />{/if}
    {#if intent?.reason && !intent.writing}
      <!-- Its last move did not stand: the card is back in the column it left, and why behind a mark. -->
      <button type="button" class="refused" aria-label="Why {titled.value(row)} was not moved" aria-describedby={why} {...tipped}><Icon icon={Warning} size="1em" /></button>
      <span class="why" id={why} role="tooltip" popover="manual">Not moved: {intent.reason}</span>
    {/if}
  </div>
{:else}
  {@render tile()}
{/if}

<style>
  /* A card with a menu: the card and its ⋯ over its top corner, in the
     card's own surface, hovered as it is. */
  .menued {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    --surface: var(--raised);
  }
  .menued:hover {
    --surface: var(--hovered);
  }
  .menued.dragging :global(.more) {
    visibility: hidden;
  }
  /* A card whose move is under way past 100 ms, quietly pending; past
     400 ms it breathes, unless the reader prefers reduced motion. */
  .menued:global([aria-busy='true']) {
    opacity: 0.7;
    cursor: progress;
  }
  @media (prefers-reduced-motion: no-preference) {
    .menued:global([data-moving]) {
      animation: pending 1.2s ease-in-out infinite;
    }
  }
  @keyframes pending {
    50% {
      opacity: 0.4;
    }
  }
  /* A card whose last move did not stand: a mark in its foot corner,
     whose tooltip says why. */
  .refused {
    position: absolute;
    right: var(--space-2);
    bottom: var(--space-2);
    display: inline-flex;
    padding: 2px;
    border: none;
    border-radius: var(--radius-control);
    background: var(--surface);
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
  .tile {
    display: grid;
    gap: var(--space-2);
    align-content: start;
    padding: var(--space-3);
    border-radius: var(--radius-panel);
    --surface: var(--raised);
    background: var(--surface);
    border: 1px solid color-mix(in oklab, var(--text) 5%, transparent);
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    transition: background var(--fast) var(--ease);
  }
  a.tile:hover {
    --surface: var(--hovered);
    background: var(--surface);
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-height: 1.25rem;
  }
  .ref {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
  }
  .who {
    display: inline-flex;
    margin-inline-start: auto;
  }
  .title .who {
    flex: none;
    align-self: flex-start;
  }
  .title {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    font-weight: 500;
    line-height: 1.35;
  }
  .text {
    flex: 1 1 auto;
    min-width: 0;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .mark {
    display: inline-flex;
    flex: none;
    align-self: center;
    color: var(--mark);
  }
  .chips {
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }
  .foot {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }
</style>
