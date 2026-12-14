<script lang="ts">
  import { blocks, DragHandle } from '@cella/org-ui'
  import { useEditor } from '../hooks/useEditor.ts'
  import { atomic, type TreeID } from '../models/blocks.ts'
  import { bodies } from './kinds/index.ts'
  import Block from './Block.svelte'

  // A block and the blocks nested under it. Its line is what a drag
  // carries and where a drop lands: the grip and the body; the grip also
  // chooses the block whole.
  let { id }: { id: TreeID } = $props()
  const ed = useEditor()
  const view = $derived(ed.views.get(id))
  const index = $derived(view ? ed.rows.indexOf(view) : -1)
  const Body = $derived(view ? bodies[view.kind] : undefined)
  const last = $derived(index === ed.rows.length - 1)
  const drop = $derived(ed.drag.before('blocks', index) ? 'before' : last && ed.drag.before('blocks', ed.rows.length) ? 'after' : undefined)
  const label = $derived(view ? (atomic.has(view.kind) ? view.kind : `${view.kind} ${index + 1}`) : '')
  // A bullet or numbered item is the kit's own `Item`, an `<li>`; each
  // sits alone, dragged on its own row rather than grouped under one
  // shared list, so its own body stands for the list it is the one item
  // of.
  const listed = $derived(view?.kind === 'bullet' || view?.kind === 'numbered')
</script>

{#if view && Body}
  <blocks.Block data-row={id} data-kind={view.kind} data-last={last || undefined} data-selected={ed.chosen.selected.has(id) || undefined}>
    <blocks.Line data-drag-item="blocks" data-drag-index={index} data-drop={drop} data-dragging={ed.drag.dragging('blocks', index) || undefined}>
      <DragHandle {label} />
      <blocks.Body data-content role={listed ? 'list' : undefined}>
        <Body {view} />
      </blocks.Body>
    </blocks.Line>
    {#if view.children.length}
      <blocks.Children>
        {#each view.children as child (child)}
          <Block id={child} />
        {/each}
      </blocks.Children>
    {/if}
  </blocks.Block>
{/if}
