<script lang="ts">
  import { tip } from '../attachments/tip.ts'
  import { useShell } from '../hooks/useShell.ts'
  import Avatar from './Avatar.svelte'

  // Who else is on this page, in its header: each person's disc of
  // initials, overlapping, their name as its tooltip, shown
  // as the pointer rests on it or the keyboard focuses it, and read as
  // its label; past `shown` people, how many more, all named in its own.
  // Nothing at all while no one else is here.
  let { people, shown = 4 }: { people: string[]; shown?: number } = $props()

  const shell = useShell()
  const id = $props.id()
  const named = $derived(people.map((address) => ({ address, name: shell.name(address) ?? address })))
  const more = $derived(named.slice(shown))
</script>

{#if named.length}
  <div class="presence" role="group" aria-label="Also here" data-presence>
    {#each named.slice(0, shown) as p, i (p.address)}
      <button type="button" class="face" aria-label="{p.name} is here too" data-present={p.address}>
        <Avatar name={p.name} />
      </button>
      <span class="tip" id="{id}-{i}" role="tooltip" popover="manual" {@attach tip}>{p.name} is here too</span>
    {/each}
    {#if more.length}
      <button type="button" class="face more" aria-label="{more.map((p) => p.name).join(', ')} are here too">+{more.length}</button>
      <span class="tip" id="{id}-more" role="tooltip" popover="manual" {@attach tip}>{more.map((p) => p.name).join(', ')}</span>
    {/if}
  </div>
{/if}

<style>
  .presence {
    display: flex;
    align-items: center;
    flex: none;
  }
  /* Each disc ringed in the header's own ground, so overlapping discs
     stay apart; the first sits on top. */
  .face {
    display: grid;
    place-items: center;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    box-shadow: 0 0 0 2px var(--surface);
    cursor: default;
  }
  .face:focus-visible {
    box-shadow: var(--focus);
  }
  .face + .tip + .face {
    margin-inline-start: -0.375rem;
  }
  .more {
    width: 1.5rem;
    height: 1.5rem;
    background: var(--sunk);
    color: var(--text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }
  .tip {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    background: var(--float);
    color: var(--text);
    box-shadow: var(--shadow-float);
    font-size: var(--text-xs);
    white-space: nowrap;
  }
</style>
