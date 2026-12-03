<script lang="ts">
  import type { Kind, Tone } from '../models/view.ts'
  import type { Lifecycle } from '../models/status.ts'
  import Value from './Value.svelte'

  // A value as a cell, `Value` at its cell size: kept for the call sites
  // that have not named it yet. `href` links it, past a record's own
  // chip, where the cell itself is the link. `currency` is the one its
  // row names, an amount's; the base where it names none.
  let { value, kind = 'text', tone, states, record, href, currency }: { value: unknown; kind?: Kind; tone?: Tone; states?: Lifecycle; record?: string; href?: string; currency?: string } = $props()
</script>

<Value {value} {kind} {tone} {states} {record} {href} {currency} size="cell" />
