<script lang="ts">
  import type { Component } from 'svelte'
  import type { Weight } from '../weights.ts'

  let { icon, size = '1.1em', weight = 'duotone' }: { icon: Component<any>; size?: string; weight?: Weight } = $props()
  const Glyph = $derived(icon)
</script>

<Glyph {size} {weight} aria-hidden="true" />
