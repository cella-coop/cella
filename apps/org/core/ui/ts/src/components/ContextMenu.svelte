<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Entry } from '../models/menu.ts'
  import { useMenu } from '../hooks/useMenu.ts'
  import { menued } from '../attachments/menu.ts'
  import Menu from './Menu.svelte'
  import More from './More.svelte'

  // A target's context menu: what can be done to a chip,
  // built from `items` as data (`models/menu.ts`), the target wrapped. It
  // opens on a right click, a long press on touch, the Menu key or
  // Shift+F10 where the target has the focus (`menued`), and from the ⋯
  // the target shows on hover and on focus (`More`), so a menu is never
  // reached by a right click alone; it floats at the pointer, or under
  // what opened it (`Menu`). Many targets sharing one menu, as a
  // collection's records, wear `menued`, `More` and one `Menu` themselves
  // rather than one of these each.
  let {
    label,
    items,
    children,
    block = false,
    always = false,
  }: {
    // What the menu is of, which names it and its ⋯: "view Open".
    label: string
    items: Entry[]
    children: Snippet
    // The target is a block, as a row, rather than a run of a line, as a
    // chip.
    block?: boolean
    // Its ⋯ always shown, as a view chip's (the operator, 20 Nov), rather
    // than on hover and focus alone.
    always?: boolean
  } = $props()

  const menu = useMenu(() => items)
  const opening = () => ({ items: () => items, label })
</script>

<span class="target" class:block {@attach menued(menu, opening)}>
  {@render children()}
  <More {menu} {label} {opening} {always} />
</span>

<Menu {menu} {label} />

<style>
  /* The target: what it holds, and its ⋯ over its end. */
  .target {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-width: 0;
  }
  .target.block {
    display: flex;
  }
</style>
