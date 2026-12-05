<script lang="ts">
  import { Prose } from '@cella/org-ui'
  import type { Detail } from '../../shared/models/motion.ts'

  // The motion's own text, its body, in its proposer's words, and
  // nothing else. What the motion decides, its deadline and its vote are
  // the Vote widget's, placed after it.
  let { data }: { data: Detail; id: string } = $props()
</script>

<Prose text={data.body.trim() || 'No text.'} />
