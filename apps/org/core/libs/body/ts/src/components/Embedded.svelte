<script lang="ts">
  import { blocks, Card, Chip, Value, useEmbedding } from '@cella/org-ui'

  // A record of any feat inside a body, by its Ref, through core's embed
  // socket: its kind's plug draws it from what the reader reads of it,
  // core's card where the plug draws nothing of its own; one the reader
  // does not read shows as Restricted, by its kind's word alone; a kind
  // no feat offers, retired or pruned, as unavailable, by its Ref.
  let { kind, ref }: { kind: string; ref: string } = $props()
  const socket = useEmbedding()
  const plug = $derived(socket.plug(kind))
  const found = $derived(plug ? socket.resolve(kind, ref) : undefined)
</script>

{#if plug}
  {#if !found}
    <Card title={plug.label}>
      <Value value="Opening…" />
    </Card>
  {:else if 'restricted' in found}
    <Card title={plug.label}>
      <Value value="Restricted" />
    </Card>
  {:else if plug.block}
    <plug.block {ref} item={found.item} />
  {:else}
    <Card title="{plug.label} · {ref}">
      <Chip label={found.title} href={found.href} />
    </Card>
  {/if}
{:else}
  <blocks.Unknown>{kind}/{ref}, unavailable</blocks.Unknown>
{/if}
