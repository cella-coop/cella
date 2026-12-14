<script lang="ts">
  import { onMount } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import CaretRight from 'phosphor-svelte/lib/CaretRight'
  import { ruled, type Entry } from '../models/menu.ts'
  import type { MenuState, Point } from '../hooks/MenuState.svelte.ts'
  import { verb } from '../verbs.ts'
  import Dot from './Dot.svelte'
  import Floating from './Floating.svelte'
  import Glyph from './Glyph.svelte'
  import Icon from './Icon.svelte'
  import Tick from './Tick.svelte'

  // A context menu's levels, as `menu` holds them open: the menu and each
  // submenu beside its item, floating in the top layer (`Floating`),
  // flipped to stay in the window. The keyboard moves with the arrows,
  // Home and End and the first letters of an item, opens a submenu with
  // the right arrow, Enter or Space and leaves it with the left arrow or
  // Escape, chooses with Enter or Space; Escape on the menu shuts it, the
  // focus back on its target. A press outside, a resize, leaving the
  // window or a scroll that moves its target shuts it too. An item
  // without an icon wears its verb's (`verb`), or, naming a state, its
  // glyph or its dot. What opens it is its targets' (`menued`, `More`):
  // one `ContextMenu`'s, or a collection's records, which share one.
  let {
    menu,
    label,
    says = false,
  }: {
    menu: MenuState
    // What the menu is of, where its opening names nothing: "view Open".
    label?: string
    // Whether what its items say they did is announced (`menu.said`), as
    // a record's Copy link.
    says?: boolean
  } = $props()

  const id = $props.id()
  // Read by `More`, beside it, for its ⋯'s aria-controls: set once, never
  // reactive, since one `Menu` serves one `menu` for its whole life.
  onMount(() => {
    menu.id = id
  })
  const named = $derived(menu.opening?.label ?? label ?? 'Actions')

  // A submenu, beside its item: at the menu's right edge, level with the
  // item, or at its left where the right has no room. Read from the
  // menu's own committed left and top (`Floating`'s `place`) and the
  // layout boxes of it and its item, not `getBoundingClientRect`: a menu
  // still scaling in, where the keyboard outruns its fade, flexes its
  // right and bottom edges under that scale, never its set position or
  // an item's offset inside it. The item's offset is from inside the
  // menu's border and ignores how far the menu has scrolled, so both are
  // counted.
  const beside = (item: HTMLElement): Point => {
    const fl = item.closest('.floating') as HTMLElement | null
    if (!fl) {
      const r = item.getBoundingClientRect()
      return { x: r.right - 2, y: r.top - 5, before: r.left + 2, above: r.bottom + 5 }
    }
    const left = parseFloat(fl.style.left)
    const top = parseFloat(fl.style.top) + fl.clientTop + item.offsetTop - fl.scrollTop
    return { x: left + fl.offsetWidth - 2, y: top - 5, before: left + 2, above: top + item.offsetHeight + 5 }
  }

  // What is the menu's own: its levels, and the ⋯ that opened it, whose
  // press toggles it rather than shutting it as a press outside.
  const ours = (t: EventTarget | null) => {
    const el = t as Element | null
    const more = menu.opening?.more
    return !!el?.closest?.(`[id^="${id}-m"]`) || (!!more && !!el && more.contains(el))
  }

  function key(e: KeyboardEvent, k: number, i: number) {
    if (e.ctrlKey || e.metaKey || e.altKey) {
      return
    }
    const on = menu.levels[k]?.active ?? -1
    const el = e.currentTarget as HTMLElement
    if (e.key === 'ArrowDown') {
      menu.move(1)
    } else if (e.key === 'ArrowUp') {
      menu.move(-1)
    } else if (e.key === 'Home' || e.key === 'PageUp') {
      menu.to('first')
    } else if (e.key === 'End' || e.key === 'PageDown') {
      menu.to('last')
    } else if (e.key === 'ArrowRight') {
      if (on === i) {
        menu.enter(beside(el))
      }
    } else if (e.key === 'ArrowLeft') {
      menu.leave()
    } else if (e.key === 'Escape') {
      if (!menu.leave()) {
        menu.close()
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (on === i) {
        menu.choose(k, i, beside(el))
      }
    } else if (e.key === 'Tab') {
      menu.close()
      return
    } else if (e.key.length === 1 && e.key !== ' ') {
      menu.type(e.key)
    } else {
      return
    }
    e.preventDefault()
    e.stopPropagation()
  }

  // The item holding the focus takes it, as the keyboard or the pointer
  // moves it, once its menu is shown. Opened by the pointer, that is the
  // first item, unmarked, so the keyboard has somewhere to start.
  const focus =
    (k: number, i: number): Attachment<HTMLElement> =>
    (el) => {
      if (k === menu.depth && i === menu.focus(k)) {
        queueMicrotask(() => {
          if (el.isConnected && document.activeElement !== el) {
            el.focus({ preventScroll: true })
            el.scrollIntoView({ block: 'nearest' })
          }
        })
      }
    }

  // Whether a menu's entries lead with a mark, an icon, a state or a
  // check, so their labels line up in a column after it.
  const marked = (es: Entry[]) => es.some((e) => !ruled(e) && (e.icon || e.state || verb(e.label)))
</script>

<svelte:window
  onpointerdowncapture={(e) => {
    if (menu.open && !ours(e.target)) {
      menu.close(false)
    }
  }}
  onscrollcapture={(e) => {
    if (menu.open && !ours(e.target) && menu.moved()) {
      menu.close(false)
    }
  }}
  onresize={() => menu.close(false)}
  onblur={() => menu.close(false)}
/>

{#if says}<p class="visually-hidden" role="status">{menu.said}</p>{/if}

{#each menu.levels as level, k (k)}
  {const entries = $derived(menu.entries(k))}
  {const lead = $derived(marked(entries))}
  <Floating id="{id}-m{k}" x={level.at.x} y={level.at.y} above={level.at.above} before={level.at.before} label={k === 0 ? named : (menu.entries(k - 1)[menu.levels[k - 1]!.active] as { label: string })?.label ?? named} role="menu">
    {#each entries as e, i (i)}
      {#if ruled(e)}
        <div class="rule" role="separator"></div>
      {:else}
        {const glyph = $derived(e.icon ?? (e.state ? undefined : verb(e.label)))}
        {const sub = $derived(!!e.items)}
        <button
          type="button"
          class="item"
          class:on={level.active === i}
          class:danger={e.danger}
          class:off={!!e.disabled}
          role={e.checked !== undefined ? 'menuitemradio' : 'menuitem'}
          aria-checked={e.checked}
          aria-disabled={e.disabled ? 'true' : undefined}
          aria-describedby={e.disabled ? `${id}-r${k}-${i}` : undefined}
          aria-haspopup={sub ? 'menu' : undefined}
          aria-expanded={sub ? menu.levels.length > k + 1 && level.active === i : undefined}
          title={e.disabled}
          tabindex={i === menu.focus(k) && k === menu.depth ? 0 : -1}
          onpointermove={(ev) => menu.hover(k, i, sub ? beside(ev.currentTarget) : undefined)}
          onclick={(ev) => menu.choose(k, i, beside(ev.currentTarget))}
          onkeydown={(ev) => key(ev, k, i)}
          {@attach focus(k, i)}
        >
          {#if lead}
            <span class="mark" class:state={!!e.state}>
              {#if e.state?.stage}<span class="stage {e.state.stage.tone}"><Glyph stage={e.state.stage} /></span>
              {:else if e.state}<Dot tone={e.state.tone} ink={e.state.ink} />
              {:else if glyph}<Icon icon={glyph} size="1em" />{/if}
            </span>
          {/if}
          <span class="label">{e.label}</span>
          {#if e.kbd}<kbd aria-hidden="true">{e.kbd}</kbd>{/if}
          {#if e.checked}<Tick />{/if}
          {#if sub}<span class="chevron"><Icon icon={CaretRight} size="0.85em" weight="regular" /></span>{/if}
        </button>
        <!-- Its reason describes it, outside it, so it is no part of its name. -->
        {#if e.disabled}<span id="{id}-r{k}-{i}" class="visually-hidden">{e.disabled}</span>{/if}
      {/if}
    {/each}
  </Floating>
{/each}

<style>
  /* Compact rows: a mark in the muted ink, the label, a
     shortcut's hint and a submenu's chevron at the end; the row the
     pointer or the keyboard is on filled with the hover. Stronger than
     `Floating`'s buttons, which it lays out its own way. */
  :global(.floating) .item {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: var(--space-2);
    min-height: 1.75rem;
    padding: 0 var(--space-2);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text);
    font-size: var(--text-sm);
    text-align: start;
    white-space: nowrap;
    cursor: default;
  }
  :global(.floating) .item:hover,
  :global(.floating) .item.on {
    background: var(--hover);
  }
  .mark {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 1em;
    color: var(--text-muted);
    font-size: var(--text-md);
  }
  /* A state's mark, its glyph or its dot in its tone's ink, as its badge
     wears it. */
  .mark.state {
    font-size: var(--text-sm);
  }
  .stage {
    display: inline-grid;
    color: var(--text-muted);
  }
  .stage.neutral {
    color: var(--neutral-text);
  }
  .stage.positive {
    color: var(--positive-text);
  }
  .stage.negative,
  .stage.failed {
    color: var(--negative-text);
  }
  .stage.warning {
    color: var(--warning-text);
  }
  .label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  kbd {
    flex: none;
    margin-inline-start: var(--space-3);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    color: var(--text-subtle);
  }
  .chevron {
    display: inline-grid;
    place-items: center;
    flex: none;
    margin-inline-start: var(--space-3);
    margin-inline-end: -2px;
    color: var(--text-muted);
  }
  /* A write that cannot be undone, in the negative ink, its mark too. */
  :global(.floating) .item.danger,
  .danger .mark {
    color: var(--negative-text);
  }
  :global(.floating) .item.danger:hover,
  :global(.floating) .item.danger.on {
    background: var(--negative-soft);
  }
  /* One that cannot be chosen: quiet, its reason on hover and read out. */
  :global(.floating) .item.off,
  .off .mark {
    color: var(--text-subtle);
  }
  :global(.floating) .item.off:hover,
  :global(.floating) .item.off.on {
    background: color-mix(in oklab, var(--hover) 50%, transparent);
  }
  .rule {
    height: 1px;
    margin: var(--space-1) calc(-1 * var(--space-1));
    background: var(--line);
  }
</style>
