<script lang="ts">
  import Button from './Button.svelte'
  import { verb } from '../verbs.ts'

  // Puts the member in a circle, posting to the shell's own `/lens`
  // route: UI state kept outside the notary, never a feat's write, so a
  // slice's page draws this alone, never the raw form underneath.
  // Puts them back in the assembly where they are already in it.
  let { id, on }: { id: string; on: boolean } = $props()
</script>

<form method="post" action="/lens">
  <input type="hidden" name="back" value="/" />
  <input type="hidden" name="lens" value={on ? '' : id} />
  <Button type="submit" lead={verb(on ? 'Stop viewing' : 'View')}>{on ? 'Stop viewing as this circle' : 'View as this circle'}</Button>
</form>
