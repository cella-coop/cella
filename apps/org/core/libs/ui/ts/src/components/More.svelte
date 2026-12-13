<script lang="ts">
  import DotsThree from 'phosphor-svelte/lib/DotsThree'
  import type { MenuState, Opening } from '../hooks/MenuState.svelte.ts'
  import { under } from '../attachments/menu.ts'
  import Icon from './Icon.svelte'

  // A target's ⋯, which opens its context menu under it: shown on hover,
  // on focus and while its menu is open (`[data-menu]`, which `menued`
  // marks the target with), so a menu is never reached by a right click
  // alone, or always (`always`), as a view chip's. Over its target's end,
  // middle, small as a chip's (`end`) or a control's square as a row's
  // (`row`), or in its top corner (`corner`), as a card's, over what is
  // there, in the target's own surface. A click from the keyboard starts
  // on the first item.
  let {
    menu,
    label,
    opening,
    always = false,
    at = 'end',
  }: {
    menu: MenuState
    // What the menu is of, which names the ⋯: "Actions for view Open".
    label: string
    // What it opens the menu with, where it serves many targets.
    opening?: () => Opening
    always?: boolean
    at?: 'end' | 'row' | 'corner'
  } = $props()

  // Read as the menu opens or shuts, which is all `open` follows: bound
  // once drawn, before any press.
  let more: HTMLButtonElement | undefined
  const open = $derived(menu.open && (!opening || menu.from(more)))
  const controls = $derived(open && menu.id ? `${menu.id}-m0` : undefined)

  function toggle(e: MouseEvent) {
    e.stopPropagation()
    e.preventDefault()
    if (open) {
      menu.close()
    } else if (more) {
      const o = opening?.()
      menu.show(under(more), more, e.detail === 0, o ? { ...o, more } : null)
    }
  }
</script>

<button
  bind:this={more}
  type="button"
  class="more {at}"
  class:always
  class:open
  aria-label="Actions for {label}"
  title="Actions"
  aria-haspopup="menu"
  aria-expanded={open}
  aria-controls={controls}
  onclick={toggle}
>
  <Icon icon={DotsThree} weight="regular" />
</button>

<style>
  .more {
    position: absolute;
    inset-inline-end: 3px;
    top: 50%;
    translate: 0 -50%;
    display: grid;
    place-items: center;
    width: 1rem;
    height: 1rem;
    padding: 0;
    border: none;
    border-radius: var(--radius-pill);
    background: none;
    color: var(--text-muted);
    font-size: var(--text-xs);
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--fast) var(--ease);
  }
  /* A row's: a control's square at its end, in the room the row keeps
     for it. */
  .more.row {
    inset-inline-end: var(--space-2);
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--radius-control);
    font-size: var(--text-md);
    z-index: 1;
  }
  /* A card's: a control's square in its top corner, in its own surface,
     so it reads over whatever is under it. */
  .more.corner {
    top: var(--space-2);
    inset-inline-end: var(--space-2);
    translate: none;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--radius-control);
    background: var(--surface);
    font-size: var(--text-md);
    z-index: 1;
  }
  .more.always,
  :global([data-menu]:hover) .more,
  :global([data-menu]:focus-within) .more,
  .more.open {
    opacity: 1;
    pointer-events: auto;
  }
  /* Bare at rest, the ellipsis alone; hovered or open, a round fill
     behind it (the operator, 20 Nov). */
  .more:hover,
  .more.open {
    background: var(--hover);
    color: var(--text);
  }
  .more.row:hover,
  .more.row.open,
  .more.corner:hover,
  .more.corner.open {
    background: color-mix(in oklab, var(--text) 8%, var(--surface));
  }
</style>
