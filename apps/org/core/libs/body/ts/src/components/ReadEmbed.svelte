<script lang="ts">
  import { blocks } from '@cella/org-ui'
  import Embedded from './Embedded.svelte'

  let { kind, ref }: { kind: string; ref: string } = $props()
</script>

<blocks.Embed>
  <Embedded {kind} {ref} />
</blocks.Embed>
