<script lang="ts">
  import CheckCircle from 'phosphor-svelte/lib/CheckCircle'
  import XCircle from 'phosphor-svelte/lib/XCircle'
  import HourglassMedium from 'phosphor-svelte/lib/HourglassMedium'
  import Question from 'phosphor-svelte/lib/Question'
  import X from 'phosphor-svelte/lib/X'
  import { listed, said, type Outcome } from '../models/outcome.ts'
  import Icon from './Icon.svelte'

  // A write's outcome, floating until dismissed, above the demo's banner:
  // each write it made, by its action's words, what came of it and, if
  // refused, the guard's reason, with where the notary keeps it, quietly;
  // then what plugins' effects did after it, each with its reason;
  // for a write of several stopped part-way, that those it wrote first
  // stand and only the rest is left to send; and, when no answer came
  // back, that it is unknown.
  let { outcome, ondismiss }: { outcome: Outcome; ondismiss: () => void } = $props()

  const icons = { settled: CheckCircle, refused: XCircle, pending: HourglassMedium, failed: XCircle, unknown: Question }
  const all = $derived(listed(outcome))

  // Escape dismisses the outcome first, before a page's own Escape, such
  // as the detail view's way back, which a handled press leaves alone; an
  // open dialog takes Escape itself.
  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) {
      return
    }
    e.preventDefault()
    ondismiss()
  }
</script>

<svelte:window onkeydowncapture={onkeydown} />

<div class="outcome" role="status" aria-live="polite" data-state={outcome.state}>
  <div class="body">
    <ul>
      {#each all as line}
        {const o = $derived(line.outcome)}
        {const s = $derived(said(o))}
        <li class={o.state} class:then={line.then} class:after={line.after}>
          <Icon icon={icons[o.state]} />
          <span class="what">
            {#if s.label}<span class="label">{s.label}</span>{/if}
            <span class="word">
              <b>{s.word}</b>
              {#if s.kept}
                {#if s.kept.href}<a class="kept" href={s.kept.href}>{s.kept.text}</a>{:else}<span class="kept">{s.kept.text}</span>{/if}
              {/if}
            </span>
            {#if o.reason}<span class="reason">{o.reason}</span>{/if}
          </span>
        </li>
      {/each}
    </ul>
    {#if outcome.spent?.length}
      <p class="part">
        Stopped part-way: {outcome.spent.length === 1 ? 'the write before it settled and stands' : `the ${outcome.spent.length} writes before it settled and stand`}, cleared from the form. Send it again to write only the rest.
      </p>
    {/if}
  </div>
  <button class="close" onclick={ondismiss} aria-label="Dismiss"><Icon icon={X} /></button>
</div>

<style>
  .outcome {
    position: fixed;
    /* above the demo's banner, a fixed strip at the viewport's foot,
       whose Reset and Copy invite it must leave free */
    inset-block-end: calc(var(--space-5) + var(--demo-banner-h, 0px));
    inset-inline-end: var(--space-5);
    z-index: 50;
    max-width: 28rem;
    display: flex;
    gap: var(--space-3);
    align-items: start;
    background: var(--float);
    border-radius: var(--radius-float);
    box-shadow: var(--shadow-float);
    padding: var(--space-3) var(--space-3) var(--space-3) var(--space-4);
    font-size: var(--text-sm);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }
  li {
    display: flex;
    gap: var(--space-2);
    align-items: start;
  }
  li.then {
    padding-inline-start: var(--space-4);
  }
  li :global(svg) {
    flex-shrink: 0;
    margin-top: 0.15em;
  }
  .settled {
    color: var(--positive-text);
  }
  .refused,
  .failed {
    color: var(--negative-text);
  }
  .pending,
  .unknown {
    color: var(--warning-text);
  }
  .what {
    display: grid;
    color: var(--text);
  }
  .label {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }
  .word {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2);
  }
  .kept {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }
  a.kept {
    text-decoration: none;
  }
  a.kept:hover {
    text-decoration: underline;
  }
  b {
    font-weight: 500;
  }
  .reason {
    color: var(--text);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .body {
    display: grid;
    gap: var(--space-2);
  }
  .part {
    margin: 0;
    color: var(--text-muted);
  }
  .close {
    border: none;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    padding: var(--space-1);
    border-radius: var(--radius-control);
  }
  .close:hover {
    background: var(--hover);
  }
</style>
