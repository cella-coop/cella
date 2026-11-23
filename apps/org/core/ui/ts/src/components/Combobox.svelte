<script lang="ts">
  import type { Option } from '../models/select.ts'
  import { place } from '../models/place.ts'
  import { useCombobox } from '../hooks/useCombobox.ts'

  // A free-text choice, never the browser's own `<datalist>`: a text
  // field whose suggestions, narrowed as it is typed, open under it in
  // the top layer so nothing clips them, the field itself the WAI-ARIA
  // combobox (`role="combobox"`, `aria-autocomplete="list"`), naming the
  // suggestion the keyboard is on as its active descendant rather than
  // moving the focus from it. Typing or an arrow opens it and the
  // arrows move among the suggestions, Enter takes the one the keyboard
  // is on, and Escape closes it, the browser's own light dismiss on its
  // auto popover, which an outside click closes too; focus alone opens
  // nothing, so a field landed on but untouched still leaves Escape to
  // whatever holds it, a dialog among them. What is typed past every
  // suggestion still posts: the field's value is its own, never held to
  // the list, as the datalist it replaces let through.
  let {
    value = $bindable(''),
    options,
    id,
    name,
    placeholder,
    required = false,
  }: {
    value?: string
    // The suggestions offered, plain strings as a datalist's own were.
    options: string[]
    id?: string
    name?: string
    placeholder?: string
    required?: boolean
  } = $props()

  const uid = $props.id()
  const s = useCombobox()
  let input: HTMLInputElement
  let list: HTMLElement

  const matched = $derived<Option[]>(
    options.filter((o) => o.toLowerCase().includes(value.trim().toLowerCase())).map((o) => ({ value: o, label: o })),
  )

  // Opens where there is something to show, placed under the field; a
  // browser without CSS anchoring is placed by hand.
  function sync() {
    if (matched.length === 0) {
      if (list.matches(':popover-open')) {
        list.hidePopover()
      }
      return
    }
    if (!list.matches(':popover-open')) {
      list.showPopover()
      if (!CSS.supports('position-anchor', '--a')) {
        place(list, input, 'bottom')
        list.style.minWidth = `${input.getBoundingClientRect().width}px`
      }
    }
  }

  function pick(v: string) {
    value = v
    if (list.matches(':popover-open')) {
      list.hidePopover()
    }
    input.focus()
  }

  function oninput() {
    s.retype()
    sync()
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      sync()
      s.move(matched, e.key === 'ArrowDown' ? 1 : -1)
      list.querySelector(`#${CSS.escape(`${uid}-opt-${s.active}`)}`)?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter' && s.open && s.active >= 0) {
      e.preventDefault()
      pick(matched[s.active].value)
    }
  }

  function ontoggle(e: ToggleEvent) {
    s.toggled(e.newState === 'open')
  }
</script>

<span class="combobox">
  <input
    bind:this={input}
    {id}
    {name}
    {required}
    {placeholder}
    type="text"
    autocomplete="off"
    role="combobox"
    aria-expanded={s.open}
    aria-controls="{uid}-list"
    aria-autocomplete="list"
    aria-activedescendant={s.open && s.active >= 0 ? `${uid}-opt-${s.active}` : undefined}
    style:anchor-name="--{uid}"
    bind:value
    {oninput}
    {onkeydown}
  />
  <!-- No aria-label of its own: a name matching the field's would read
       twice over to a query by it (as a test's `getByLabel` does), and
       the input's own, with its active descendant, already carries it. -->
  <div bind:this={list} id="{uid}-list" popover="auto" class="list" role="listbox" style:position-anchor="--{uid}" {ontoggle}>
    {#each matched as o, i (o.value)}
      <button type="button" tabindex="-1" id="{uid}-opt-{i}" role="option" class="option" aria-selected={i === s.active} data-value={o.value} onmousedown={(e) => e.preventDefault()} onclick={() => pick(o.value)}>
        {o.label}
      </button>
    {/each}
  </div>
</span>

<style>
  .combobox {
    position: relative;
    display: flex;
    min-width: 0;
    width: 100%;
  }
  .list {
    margin: var(--space-1) 0;
    min-width: anchor-size(width);
    width: max-content;
    max-width: min(22rem, calc(100vw - 2 * var(--space-2)));
    max-height: min(16rem, calc(100dvh - 2 * var(--space-2)));
    overflow-y: auto;
    display: grid;
    padding: var(--space-1);
    border: 1px solid var(--line);
    border-radius: var(--radius-float);
    --surface: var(--float);
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow-float);
    position-area: bottom span-right;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
  .option {
    display: block;
    width: 100%;
    padding: var(--space-1) var(--space-2);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: start;
    cursor: pointer;
  }
</style>
