<script lang="ts">
  import { Select, blocks } from '@cella/org-ui'
  import { useEditor } from '../../hooks/useEditor.ts'
  import type { View } from '../../hooks/EditorState.svelte.ts'
  import Embedded from '../Embedded.svelte'

  // A record of any feat, by its Ref, drawn through core's embed socket;
  // the document holds only its kind and id. Inserted from the slash menu
  // it has a kind and no id yet, and asks which record it shows: its
  // picker takes the focus, its arrows browse the choices without
  // picking, and Enter or a press picks one. Opening it reads its choices
  // again where they are stale.
  let { view }: { view: View } = $props()
  const ed = useEditor()
  const kind = $derived(String(view.props.embed ?? ''))
  const plug = $derived(ed.embedding.plug(kind))
  const choices = $derived(plug && !view.props.ref ? ed.embedding.choices(kind) : [])
</script>

<blocks.Embed data-atomic={view.id} contenteditable="false">
  {#if plug && !view.props.ref}
    <blocks.Pick>
      <blocks.Kind>{plug.label}</blocks.Kind>
      <Select
        fit
        focus
        label="Which {plug.label.toLowerCase()} this block shows"
        placeholder="Choose a {plug.label.toLowerCase()}…"
        options={choices.map((c) => ({ value: c.ref, label: `${c.label} · ${c.ref}` }))}
        onopen={() => ed.embedding.opened(kind)}
        bind:value={() => '', (ref) => ref && ed.menu.pick(view.id, kind, ref)}
      />
    </blocks.Pick>
  {:else}
    <Embedded {kind} ref={String(view.props.ref ?? '')} />
  {/if}
</blocks.Embed>
