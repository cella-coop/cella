<script lang="ts">
  import { blocks, type Embeds } from '@cella/org-ui'
  import type { Block } from '../models/canonical.ts'
  import ReadList from './ReadList.svelte'
  import ReadEmbed from './ReadEmbed.svelte'

  // Sibling blocks as a reader shows them, drawing the kit's own block
  // components, the editor's without its editing: numbers counted among
  // siblings, embeds drawn by the slice that knows their kind.
  let { blocks: list, depth = 0, embeds = {} }: { blocks: Block[]; depth?: number; embeds?: Embeds } = $props()

  const numbers = $derived.by(() => {
    let n = 0
    return list.map((b) => (b.type === 'numbered' ? ++n : (n = 0)))
  })
  const level = (b: Block) => (typeof b.level === 'number' ? b.level : 1) as 1 | 2 | 3
</script>

{#each list as b, i (i)}
  <blocks.Block data-kind={b.type}>
    <blocks.Line>
      <blocks.Body role={b.type === 'bullet' || b.type === 'numbered' ? 'list' : undefined}>
        {#if b.type === 'heading'}
          <blocks.Heading level={level(b)}>
            <blocks.Text runs={b.runs ?? []} />
          </blocks.Heading>
        {:else if b.type === 'todo'}
          <blocks.Todo checked={b.checked === true} disabled>
            <blocks.Text runs={b.runs ?? []} />
          </blocks.Todo>
        {:else if b.type === 'bullet' || b.type === 'numbered'}
          <blocks.Item numbered={b.type === 'numbered'} number={numbers[i]} {depth}>
            <blocks.Text runs={b.runs ?? []} />
          </blocks.Item>
        {:else if b.type === 'quote'}
          <blocks.Quote>
            <blocks.Text runs={b.runs ?? []} />
          </blocks.Quote>
        {:else if b.type === 'code'}
          <blocks.Code>
            {#snippet language()}{b.language ?? 'text'}{/snippet}
            <blocks.Text runs={b.runs ?? []} />
          </blocks.Code>
        {:else if b.type === 'divider'}
          <blocks.Divider />
        {:else if b.type === 'embed'}
          <ReadEmbed kind={String(b.embed ?? '')} ref={String(b.ref ?? '')} {embeds} />
        {:else}
          <blocks.Paragraph>
            <blocks.Text runs={b.runs ?? []} />
          </blocks.Paragraph>
        {/if}
      </blocks.Body>
    </blocks.Line>
    {#if b.children?.length}
      <blocks.Children>
        <ReadList blocks={b.children} depth={depth + 1} {embeds} />
      </blocks.Children>
    {/if}
  </blocks.Block>
{/each}
