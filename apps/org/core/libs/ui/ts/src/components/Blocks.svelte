<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  // A document of blocks, as the block editor and its read-only reader
  // draw it: the surface and the look of every kind of block, which the
  // document feat's components and this package's own `blocks/` (the
  // row chrome `Block`, `Line`, `Body` and `Children`; the text
  // `Editable` and `Text`; the presentational `Paragraph`, `Heading`,
  // `Quote`, `List`, `Item`, `Todo`, `Code`, `Divider`, `Embed`,
  // `Unknown`, `Pick` and `Kind`, holding no editing behaviour of their
  // own) name by class and data attribute and never style themselves.
  // Its attributes, handlers and attachments pass through to the
  // surface. Every kind is set in the body face, Inter (`--font-ui`),
  // headings and embeds' titles too.
  //
  // - `.block` (`Block`) holds a block: its `.line` (`Line`: the grip
  //   and the `.body`) and its `.children` (`Children`), indented one
  //   step; the grip is the UI core's `DragHandle`, shown on hover;
  //   `[data-selected]` on the block marks it chosen whole, `[data-drop]`
  //   on a line where a drag lands.
  // - a body is `.text` (`Editable`, an editable surface drawing no
  //   content of its own, or `Text`, a reader's runs) inside a kind:
  //   `.paragraph` (its text, no box of its own), `.heading[data-level]`,
  //   `.list` with its `.item`s, each its `.marker` (bullets, numbers), a
  //   to-do's own `.item` outside a list, `.quote`, `.code` with its
  //   `.language`, `.divider`, `.embed`; `[data-done]` strikes a to-do
  //   through.
  // - `.card` is an embed's card, `.unknown` (`Unknown`) an embed
  //   nothing draws, `.pick` (`Pick`) and `.kind` (`Kind`) its picker
  //   while it names no record yet.
  let { children, readonly = false, ...rest }: HTMLAttributes<HTMLDivElement> & { children: Snippet; readonly?: boolean } = $props()
</script>

<div class="blocks" data-readonly={readonly || undefined} {...rest}>
  {@render children()}
</div>

<style>
  /* A document is the coop's writing, not the app's: set whole, headings
     too, in the text face; the display face stays the shell's. */
  /* Its text starts at the inset of what it sits in, a record's column's
     as its title's and its panels' content, a panel's flush: the body's
     own padding is taken back, and the grip hangs in the margin before
     it. */
  .blocks {
    margin-inline-start: calc(-1 * var(--space-1));
    padding: var(--space-2) var(--space-2) var(--space-5) var(--inset, 0px);
    font-family: var(--font-ui);
    font-size: var(--text-md);
    line-height: 1.55;
    max-width: 48rem;
    color: var(--text);
  }
  .blocks[data-readonly] {
    padding-block: var(--space-1);
    padding-inline-end: 0;
  }
  .blocks[data-chosen] {
    caret-color: transparent;
  }
  .blocks[data-chosen] :global(*::selection) {
    background: transparent;
  }
  .blocks :global(.children) {
    padding-left: 1.6rem;
  }
  .blocks :global(.line) {
    position: relative;
    display: flex;
    align-items: flex-start;
    margin: 1px 0;
    border-radius: var(--radius-control);
  }
  .blocks :global(.body) {
    flex: 1;
    min-width: 0;
    padding: 1px var(--space-1);
    border-radius: var(--radius-control);
  }
  .blocks :global([data-selected] > .line > .body),
  .blocks :global([data-selected] > .children) {
    background: var(--accent-soft);
  }
  /* The grip hangs before its line, a small gap from it, taking no room
     in it, so a line's text starts where a reader's does. */
  .blocks :global(.line > .handle) {
    flex: none;
    margin-left: -1.4rem;
    margin-right: 0.15rem;
    margin-top: 0.15rem;
    cursor: grab;
    opacity: 0;
    transition: opacity var(--fast) var(--ease);
  }
  /* A heading's grip sits on its first line: past the heading's own top
     margin, centred on a line of its size (1.25 its font, inside the
     body's 1px and the text's 2px), the grip being 1.6rem tall. */
  .blocks :global(.line:has(> .body .heading[data-level='1']) > .handle) {
    margin-top: calc(var(--space-3) + 3px + var(--text-2xl) * 0.625 - 0.8rem);
  }
  .blocks :global(.line:has(> .body .heading[data-level='2']) > .handle) {
    margin-top: calc(var(--space-3) + 3px + var(--text-xl) * 0.625 - 0.8rem);
  }
  .blocks :global(.line:has(> .body .heading[data-level='3']) > .handle) {
    margin-top: calc(var(--space-2) + 3px + var(--text-lg) * 0.625 - 0.8rem);
  }
  .blocks :global(.line:hover > .handle),
  .blocks :global(.line > .handle:focus-visible),
  .blocks :global([data-selected] > .line > .handle) {
    opacity: 1;
  }
  .blocks :global([data-dragging]) {
    opacity: 0.4;
  }
  .blocks :global(.line[data-drop])::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    border-radius: var(--radius-pill);
    background: var(--accent-border);
  }
  .blocks :global(.line[data-drop='before'])::after {
    top: -2px;
  }
  .blocks :global(.line[data-drop='after'])::after {
    bottom: -2px;
  }
  .blocks :global(.text) {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    min-height: 1.55em;
    padding: 2px 0;
    caret-color: var(--accent-border);
    /* A block's own ring would box each line as it is typed in,
       cramped beside the next; the caret stands out in its place,
       wide enough to read without it (progressive: plain where a
       browser does not draw a shaped caret yet). */
    caret-shape: block;
    flex: 1;
    min-width: 0;
  }
  .blocks :global(.text:focus-visible) {
    box-shadow: none;
  }
  /* An empty block says how a block is added where the caret is in it,
     and so does the last one, empty, wherever the caret is. */
  .blocks :global(.text[data-empty]:focus)::before,
  .blocks :global(.block[data-last] > .line .text[data-empty])::before {
    content: attr(data-placeholder);
    color: var(--text-subtle);
    position: absolute;
    pointer-events: none;
  }
  .blocks :global(.text strong) {
    font-weight: 700;
  }
  .blocks :global(.text code) {
    font-family: var(--font-mono);
    font-size: 0.8em;
    background: var(--sunk);
    border-radius: 4px;
    padding: 0.1em 0.25em;
    color: var(--negative-text);
  }
  .blocks :global(.text a) {
    color: var(--accent-text);
    text-decoration: underline;
    text-decoration-color: var(--accent-border);
    text-underline-offset: 2px;
  }
  .blocks :global(.text mark) {
    background: var(--warning-soft);
    color: inherit;
    border-radius: 2px;
  }
  .blocks :global(.heading) {
    display: flex;
    font-weight: 600;
    line-height: 1.25;
  }
  .blocks :global(.heading[data-level='1']) {
    font-size: var(--text-2xl);
    margin-top: var(--space-3);
  }
  .blocks :global(.heading[data-level='2']) {
    font-size: var(--text-xl);
    margin-top: var(--space-3);
  }
  .blocks :global(.heading[data-level='3']) {
    font-size: var(--text-lg);
    font-weight: 700;
    margin-top: var(--space-2);
  }
  /* `blocks/Paragraph` wraps its text in no box of its own. */
  .blocks :global(.paragraph) {
    display: contents;
  }
  /* `blocks/List` draws no browser bullet or number: each `Item` its own
     marker. */
  .blocks :global(.list) {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .blocks :global(.item) {
    display: flex;
    gap: var(--space-2);
    align-items: flex-start;
  }
  .blocks :global(.marker) {
    min-width: 1.1em;
    text-align: center;
    color: var(--text-muted);
    padding-top: 2px;
    font-variant-numeric: tabular-nums;
  }
  .blocks :global(.marker[data-numbered]) {
    text-align: right;
  }
  .blocks :global(.item > .checkbox) {
    margin-top: 0.3em;
  }
  .blocks :global(.item[data-done] .text) {
    color: var(--text-subtle);
    text-decoration: line-through;
  }
  .blocks :global(.quote) {
    display: flex;
    padding-left: var(--space-3);
    border-left: 3px solid var(--text);
    font-style: italic;
  }
  .blocks :global(.code) {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3);
    border-radius: var(--radius-control);
    background: var(--sunk);
    font-family: var(--font-mono);
    font-size: var(--text-sm);
    line-height: 1.5;
  }
  .blocks :global(.language) {
    align-self: flex-start;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: var(--text-xs);
  }
  .blocks :global(.divider) {
    padding: var(--space-2) 0;
    cursor: default;
  }
  .blocks :global(.divider hr) {
    margin: 0;
    border: none;
    border-top: 1px solid var(--line);
  }
  .blocks :global(.embed) {
    user-select: none;
    cursor: default;
    font-family: var(--font-ui);
    font-size: var(--text-md);
  }
  .blocks :global(.card) {
    display: grid;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-panel);
    background: var(--raised);
    border: 1px solid var(--line);
  }
  .blocks :global(.card .kind) {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .blocks :global(.card .title) {
    font-size: var(--text-lg);
  }
  .blocks :global(.card .meta) {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .blocks :global(.unknown) {
    padding: var(--space-2) var(--space-3);
    border: 1px dashed var(--line);
    border-radius: var(--radius-panel);
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: var(--text-sm);
  }
  .blocks :global(.menu) {
    display: grid;
    min-width: 14rem;
    max-height: 18rem;
    overflow: auto;
  }
</style>
