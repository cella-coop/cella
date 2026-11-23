<script lang="ts">
  import { untrack } from 'svelte'
  import { blocks } from '@cella/org-ui'
  import { useEditor } from '../hooks/useEditor.ts'
  import type { TreeID } from '../models/blocks.ts'

  // A block's text. What is inside is the editor's, painted from Loro;
  // the kit's `Editable` draws only the element. Mounting may place the
  // caret, which reads the slash menu's state; untracked, so that the
  // menu opening never mounts the block again.
  let { id, placeholder = 'Type / for blocks' }: { id: TreeID; placeholder?: string } = $props()
  const ed = useEditor()
</script>

<blocks.Editable {placeholder} data-block={id} mount={(el) => untrack(() => ed.mount(id, el))} />
