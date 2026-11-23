<script lang="ts">
  import { useShell } from '../hooks/useShell.ts'
  import { inked, inkOf } from '../models/ink.ts'

  // Named carets at given screen positions, each in its person's ink,
  // with its selection, if it has one, washed in it: a body's own,
  // placed where another's live editor has its caret, resolved to this
  // browser's own drawing of the block it is in, by the slice that
  // keeps the body (core body's `locate`); this component knows nothing
  // of Loro or of blocks, only where to draw. Fixed to the viewport,
  // out of its caller's own flow, letting every pointer and click
  // through to what is under it.
  type Rect = { left: number; top: number; height: number }
  type Box = { left: number; top: number; width: number; height: number }
  let { carets }: { carets: { who: string; rect: Rect; selected: Box[] }[] } = $props()
  const shell = useShell()
  const shown = $derived(
    carets.map((c) => {
      const name = shell.name(c.who) ?? c.who
      return { ...c, name, ink: inked(inkOf(name)) }
    }),
  )
</script>

<div class="carets" aria-hidden="true" data-carets>
  {#each shown as c (c.who)}
    {#each c.selected as b, i (i)}
      <span class="mark" data-selection={c.who} style="{c.ink}; left: {b.left}px; top: {b.top}px; width: {b.width}px; height: {b.height}px"></span>
    {/each}
    <span class="caret" data-caret={c.who} style="{c.ink}; left: {c.rect.left}px; top: {c.rect.top}px; height: {c.rect.height}px">
      <span class="name">{c.name}</span>
    </span>
  {/each}
</div>

<style>
  .carets {
    position: fixed;
    inset: 0;
    pointer-events: none;
  }
  .mark {
    position: fixed;
    background: var(--wash);
    opacity: 0.5;
  }
  /* A thin bar at the caret, its name just above it. */
  .caret {
    position: fixed;
    width: 2px;
    background: var(--fill);
    transition:
      left 0.1s linear,
      top 0.1s linear;
  }
  .name {
    position: absolute;
    bottom: 100%;
    left: 0;
    padding: 0 var(--space-1);
    border-radius: var(--radius-control);
    background: var(--fill);
    color: var(--on-fill);
    font-size: var(--text-xs);
    white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) {
    .caret {
      transition: none;
    }
  }
</style>
