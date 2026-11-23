<script lang="ts">
  import Cursor from 'phosphor-svelte/lib/Cursor'
  import type { Point } from '../hooks/PresenceState.svelte.ts'
  import { usePresent } from '../hooks/usePresence.ts'
  import { useShell } from '../hooks/useShell.ts'
  import { inked, inkOf } from '../models/ink.ts'
  import Icon from './Icon.svelte'

  // Where the others on a record's page point and what they select, over
  // the page's column it is the last of: each one's pointer in their ink,
  // their name beside it, and their selection washed in it, placed by
  // fractions of the column, as each reader's own column is as wide.
  // It says where this page points and what it selects within the
  // column, as the record's presence carries it (`usePresent`); nothing
  // on a page with none.
  const present = usePresent()
  const shell = useShell()
  const shown = $derived(
    (present?.pointing ?? []).map((p) => {
      const name = shell.name(p.who) ?? p.who
      return { ...p, name, ink: inked(inkOf(name)) }
    }),
  )
  // How many boxes a selection is said in at most, as the server takes it.
  const most = 8

  function follow(overlay: HTMLElement) {
    const column = overlay.parentElement
    if (!present || !column) {
      return
    }
    const fraction = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000
    const point: Point = { at: null, marks: [] }
    const say = () => present.point({ at: point.at, marks: point.marks })
    const moved = (e: PointerEvent) => {
      const r = column.getBoundingClientRect()
      point.at = [fraction((e.clientX - r.left) / r.width), fraction((e.clientY - r.top) / r.height)]
      say()
    }
    const left = () => {
      point.at = null
      say()
    }
    const selected = () => {
      const s = document.getSelection()
      const range = s && !s.isCollapsed && s.rangeCount ? s.getRangeAt(0) : null
      const r = column.getBoundingClientRect()
      point.marks =
        range && column.contains(range.commonAncestorContainer)
          ? [...range.getClientRects()]
              .filter((b) => b.width > 0 && b.height > 0)
              .slice(0, most)
              .map((b) => [fraction((b.left - r.left) / r.width), fraction((b.top - r.top) / r.height), fraction(b.width / r.width), fraction(b.height / r.height)])
          : []
      say()
    }
    column.addEventListener('pointermove', moved)
    column.addEventListener('pointerleave', left)
    document.addEventListener('selectionchange', selected)
    return () => {
      column.removeEventListener('pointermove', moved)
      column.removeEventListener('pointerleave', left)
      document.removeEventListener('selectionchange', selected)
    }
  }
</script>

{#if present}
  <div class="pointers" aria-hidden="true" data-pointers {@attach follow}>
    {#each shown as p (p.who)}
      {#each p.marks as [x, y, w, h], i (i)}
        <span class="mark" data-selection={p.who} style="{p.ink}; left: {x * 100}%; top: {y * 100}%; width: {w * 100}%; height: {h * 100}%"></span>
      {/each}
      {#if p.at}
        <span class="pointer" data-pointer={p.who} style="{p.ink}; left: {p.at[0] * 100}%; top: {p.at[1] * 100}%">
          <Icon icon={Cursor} weight="fill" size="1.1rem" />
          <span class="name">{p.name}</span>
        </span>
      {/if}
    {/each}
  </div>
{/if}

<style>
  /* Over the column, the last of it and out of its grid's flow, letting
     every pointer and click through to what is under it. */
  .pointers {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .mark {
    position: absolute;
    background: var(--wash);
    opacity: 0.5;
  }
  /* The arrow's tip at the point, its name just below and right of it. */
  .pointer {
    position: absolute;
    display: grid;
    justify-items: start;
    color: var(--mark);
    transition:
      left 0.1s linear,
      top 0.1s linear;
  }
  .name {
    margin-inline-start: 0.75rem;
    margin-block-start: -0.25rem;
    padding: 0 var(--space-1);
    border-radius: var(--radius-control);
    background: var(--fill);
    color: var(--on-fill);
    font-size: var(--text-xs);
    white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) {
    .pointer {
      transition: none;
    }
  }
</style>
