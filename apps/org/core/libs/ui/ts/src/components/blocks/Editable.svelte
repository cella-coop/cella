<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'

  // A block's editable text: `Blocks`' `.text`, contenteditable, drawing
  // no content of its own, ever — what is inside it is the editor's,
  // painted from Loro; Svelte draws only the element, and `mount` is
  // attached to it once, untracked by the caller so the menu opening
  // never mounts it again. `placeholder` is its own, shown empty and
  // read by assistive technology; a reader's text, with its runs drawn,
  // is `Text`.
  let {
    placeholder = 'Type / for blocks',
    mount,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & { placeholder?: string; mount?: (el: HTMLElement) => void } = $props()
</script>

<div
  class="text"
  contenteditable="true"
  spellcheck="true"
  role="textbox"
  aria-multiline="true"
  aria-label={placeholder}
  tabindex="0"
  data-placeholder={placeholder}
  {...rest}
  {@attach (el) => mount?.(el)}
></div>
