<script lang="ts">
  import Button from './Button.svelte'
  import Field from './Field.svelte'
  import { verb } from '../verbs.ts'

  // The address a selection's link takes, inside a `Popover`: one field
  // and the button that commits it (`onsubmit`), client-side, never a
  // `Form`'s own post. `data-href` is the one hook the caller's menu
  // finds it and its field by, as the body's toolbar floats one over a
  // selection.
  let { href = $bindable(''), onsubmit }: { href?: string; onsubmit: () => void } = $props()
</script>

<form
  data-href
  onsubmit={(e) => {
    e.preventDefault()
    onsubmit()
  }}
>
  <Field label="Link to" name="href" bind:value={href} />
  <Button lead={verb('Link')} type="submit">Link</Button>
</form>
