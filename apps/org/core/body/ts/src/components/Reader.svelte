<script lang="ts">
  import { Blocks } from '@cella/org-ui'
  import type { Canon } from '../models/canonical.ts'
  import ReadList from './ReadList.svelte'

  // A document read, not edited: a version from its canonical form, or a
  // draft before the editor takes it over in the browser.
  let { canon, label, readonly = true }: { canon: Canon; label: string; readonly?: boolean } = $props()
</script>

<Blocks {readonly} role="document" aria-label={label}>
  <ReadList blocks={canon.blocks} />
</Blocks>
