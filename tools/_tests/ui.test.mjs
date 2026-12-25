// The ui check: CSS only in the UI core, state and effects only in hooks,
// no module-level mutable state in client code, no server layer imported
// by a client one, no legacy Svelte or SvelteKit form, no create form
// drawn but in New's Dialog, no page's own Save button, no form on a
// record's page whose write no page predicts, and a slice's hooks
// exporting only use* hooks as values, their state classes' methods
// arrow fields.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { figures, hooked, inlineCreates, intents, layouts, loose, moneyless, pageSaves, panels, plugs, problems, recordIconOverlap, tabKeys } from '../ui-check.mjs'

const block = 'apps/org/feats/invoice/src/app/blocks/Lines.svelte'
// No element of its own by default: a slice's markup draws only the
// kit's components, so a bare <p> would trip that check for every
// test below that does not care what the markup is.
const component = (script, markup = '') => `<script lang="ts">\n${script}\n</script>\n\n${markup}\n`

test('a block that composes the UI core passes', () => {
  const text = component(`  import { Section } from '@cella/org-ui'\n  import type { Invoice } from '../../models/invoice.ts'\n  import { useIssue } from '../../hooks/useIssue.ts'\n  let { data } = $props()`)
  assert.deepEqual(problems(block, text, false), [])
})

test('a block that styles itself is refused; the UI core may', () => {
  for (const markup of ['<p>x</p>\n<style>\n  p { color: red; }\n</style>', '<p style="color: red">x</p>', '<p style:color="red">x</p>']) {
    assert.match(problems(block, component('', markup), false)[0], /styles itself; only the UI core holds CSS/)
  }
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Card.svelte', component('', '<style>p {}</style>'), true), [])
})

test('state outside a hook\'s state class is refused', () => {
  assert.match(problems(block, component('  let open = $state(false)'), false)[0], /holds \$state; state lives in a hook/)
  assert.match(problems('apps/org/feats/invoice/src/app/state.svelte.ts', 'export class S {\n  x = $state(0)\n}\n', false)[0], /holds \$state/)
  assert.deepEqual(problems('apps/org/feats/invoice/src/hooks/IssueState.svelte.ts', 'export class IssueState {\n  lines = $state.raw([])\n}\n', false), [])
})

test('module-level mutable state in client code is refused', () => {
  assert.match(problems('apps/org/feats/invoice/src/hooks/useIssue.ts', 'let shared = null\nexport function useIssue() {}\n', false)[0], /module-level mutable state/)
  assert.match(problems(block, `<script module lang="ts">\n  let count = 0\n</script>\n${component('')}`, false)[0], /module-level mutable state/)
  assert.deepEqual(problems('apps/org/feats/invoice/src/hooks/useIssue.ts', 'const [get, set, has] = createContext()\nexport function useIssue() {\n  let x = 1\n}\n', false), [])
})

test('a const holding an empty, mutable container is refused too, wherever it sits and however deep it is indented', () => {
  for (const text of ['const seen = new Map()\n', 'const seen = new Set()\n', 'const cache: Record<string, string> = {}\n', 'const queued: string[] = []\n']) {
    assert.match(problems('apps/org/feats/invoice/src/hooks/useIssue.ts', text, false)[0], /module-level mutable state/)
  }
  assert.match(problems(block, `<script module lang="ts">\n      const seen = new Map()\n</script>\n${component('')}`, false)[0], /module-level mutable state/, 'however many spaces it is indented past the module block')
  // A static table, never mutated, and a container built inside a
  // function are no module-level state.
  assert.deepEqual(problems('apps/org/feats/invoice/src/hooks/useIssue.ts', 'const KINDS = { a: 1, b: 2 }\nexport function useIssue() {\n  const seen = new Map()\n  return seen\n}\n', false), [])
})

test('a slice\'s own models, and the shell\'s lib past its server, are read for module-level mutable state too; the shell\'s server keeps a pool or a cache on purpose', () => {
  assert.match(problems('apps/org/feats/invoice/src/models/invoice.ts', 'let seen = null\n', false)[0], /module-level mutable state/)
  assert.match(problems('apps/org/core/shells/web/src/lib/writes.ts', 'const seen = new Map()\n', false)[0], /module-level mutable state/)
  assert.deepEqual(problems('apps/org/core/shells/web/src/lib/server/db.ts', 'const pool = new Map()\n', false), [])
})

test('a client layer importing a server layer, a plugin\'s server barrel among them, is refused', () => {
  for (const spec of ['../../api/index.ts', '../../drivers/invoice.ts', '../handlers/issue.ts', '@cella/org-invoice/api', '@cella/plugin/task-event/server', '@cella/org-db', 'pg']) {
    assert.match(problems(block, component(`  import { x } from '${spec}'`), false)[0], /a server layer, from a client layer/)
  }
  assert.match(problems('apps/org/plugins/task-event/ts/src/bindings/plugs.ts', "import { owner } from '@cella/plugin/task-event/server'\n", false)[0], /a server layer, from a client layer/)
  // A laid-out client reaches its own api, its plugs and views, never
  // its server's.
  const laid = 'apps/org/feats/invoice/client/components/Lines.svelte'
  assert.deepEqual(problems(laid, component("  import { plugs } from '../api/plugs/index.ts'"), false), [])
  assert.match(problems(laid, component("  import { x } from '../../server/api/index.ts'"), false)[0], /a server layer, from a client layer/)
  const server = 'apps/org/feats/invoice/src/api/slice.ts'
  assert.deepEqual(problems(server, `import { command } from '@cella/org-db'\nimport { issue } from '../handlers/index.ts'\n`, false), [])
})

test('an effect outside a hook\'s state class is refused', () => {
  const effect = '  $effect(() => {\n    node?.scrollIntoView()\n  })'
  assert.match(problems(block, component(effect), false)[0], /runs an \$effect; an effect lives in a hook's state class/)
  assert.match(problems('apps/org/core/libs/ui/ts/src/components/Collection.svelte', component(effect), true)[0], /runs an \$effect/)
  assert.match(problems(block, component('  $effect.pre(() => {})'), false)[0], /runs an \$effect/)
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/hooks/ScrollState.svelte.ts', 'export class S {\n  constructor() {\n    $effect(() => {})\n  }\n}\n', true), [])
})

test('an effect that writes a $state field of its class is refused; a $derived holds it', () => {
  const hook = 'apps/org/core/libs/ui/ts/src/hooks/ViewsState.svelte.ts'
  const state = (effect) => `export class S {\n  list: string[] = $state([])\n  #seen = $state.raw(null)\n  count = $state(0)\n  plain = 0\n  constructor() {\n${effect}\n  }\n}\n`
  const refused = [
    ['    $effect(() => {\n      this.list = read()\n    })', 'list'],
    ['    $effect.pre(() => {\n      this.#seen ??= now()\n    })', '#seen'],
    ['    $effect(() => {\n      this.count++\n    })', 'count'],
    ['    $effect(() => {\n      ++this.count\n    })', 'count'],
    ['    $effect(() => {\n      const stop = start()\n      return () => {\n        stop()\n        this.list = []\n      }\n    })', 'list'],
  ]
  for (const [effect, field] of refused) {
    const found = problems(hook, state(effect), false)
    assert.equal(found.length, 1, `${effect}: ${found}`)
    assert.equal(found[0], `${hook}: writes the $state field ${field} in an $effect; derive it with $derived, or set what only the browser holds in onMount or afterNavigate`)
  }
  const kept = [
    '    $effect(() => {\n      void this.list\n      this.plain = 1\n      if (this.count === 2 || this.count >= 3) tally(this.count)\n    })',
    '    $effect(() => this.#tally($state.snapshot(this.list)))',
    "    onMount(() => {\n      this.list = read()\n    })\n    $effect(() => {\n      const doc = make()\n      return () => doc.free()\n    })",
  ]
  for (const effect of kept) {
    assert.deepEqual(problems(hook, state(effect), false), [], effect)
  }
})

test('legacy Svelte and SvelteKit forms are refused, wherever they are written', () => {
  const refused = [
    [component('', '<Button on:click={go}>Go</Button>'), /uses on:event; use an onevent attribute/],
    [component('', '<slot />'), /uses <slot>; use a snippet/],
    [component('', '<Form use:enhance></Form>'), /uses use:action; use \{@attach\}/],
    [component('', '{#each xs as x (x)}{@const y = x * 2}{y}{/each}'), /uses \{@const\}; use a declaration tag/],
    [component('', '{@html body}'), /uses \{@html\}; use text/],
    [component('', '<Row {...$$restProps}></Row>'), /uses \$\$props; use \$props\(\)/],
    [component('  export let data'), /uses export let; use \$props\(\)/],
    [component('  $: total = a + b'), /uses \$:; use \$derived/],
    [component("  import { createEventDispatcher } from 'svelte'"), /uses createEventDispatcher; use a callback prop/],
    [component("  import { page } from '$app/stores'"), /uses \$app\/stores; use \$app\/state/],
    [component("  import { x } from '$lib/x'"), /uses \$lib; use #lib/],
    [component("  import { A } from '$env/static/private'"), /uses \$env; use \$app\/env/],
    [component("  setContext('k', 1)"), /uses setContext, getContext or hasContext; use createContext in a hook/],
    [component('  const v = getContext(key)'), /uses setContext, getContext or hasContext/],
    [component('  if (hasContext(Symbol.for("k"))) {}'), /uses setContext, getContext or hasContext/],
    [component("  import { getContext as read } from 'svelte'"), /uses setContext, getContext or hasContext/],
    [component("  import { writable } from 'svelte/store'"), /uses svelte\/store; use \$state in a hook's state class/],
  ]
  for (const [text, message] of refused) {
    const found = problems(block, text, false)
    assert.equal(found.length, 1, `${text}: ${found}`)
    assert.match(found[0], message)
  }
  assert.match(problems('apps/org/core/shells/web/src/routes/theme/+server.ts', "import { invalidateAll } from '$app/navigation'\n", false)[0], /uses invalidateAll; use refreshAll/)
})

test('the forms that replace them pass, and prose that names them does not trip the check', () => {
  const modern = component(
    "  import { page } from '$app/state'\n  import { fromAction } from 'svelte/attachments'\n  import { createContext } from 'svelte'\n  let { data, children } = $props()\n  const pixels = canvas.getContext('2d')\n  // never on:click, use:enhance, $app/stores or setContext here",
    '<Button onclick={go}>Go</Button>\n<Form {@attach enhanced}></Form>\n{#each xs as x (x)}{const y = $derived(x * 2)}{y}{/each}\n{@render children()}\n<!-- not <slot />, not {@html} -->\nDecided on: the close',
  )
  assert.deepEqual(problems(block, modern, false), [])
})

test('a collection page renders the Collection alone', () => {
  const path = 'apps/org/core/shells/web/src/routes/[collection]/+page.svelte'
  const only = component("  import { Collection } from '@cella/org-ui'", '{#snippet loading()}<Skeleton title="x" />{/snippet}\n<svelte:boundary pending={loading}>\n  {#snippet failed(e)}<Failed error={e} />{/snippet}\n  {#if mounted}\n  <!-- one view -->\n  {#key data.name}\n    <Collection title="x" status={[a].filter((s) => s !== undefined)} />\n  {/key}\n  {/if}\n</svelte:boundary>')
  assert.deepEqual(problems(path, only, false), [])
  const beside = component("  import { Collection, Stats } from '@cella/org-ui'", '<Stats items={[]} />\n<Collection title="x" />\n<div>totals</div>')
  const found = problems(path, beside, false)
  assert.equal(found.length, 2, `${found}`)
  assert.match(found[0], /renders <Stats> beside the Collection/)
  assert.match(found[1], /renders <div> beside the Collection/)
})

test('an item page renders the Detail and its slices\' blocks alone', () => {
  const path = 'apps/org/core/shells/web/src/routes/[collection]/[id]/+page.svelte'
  const only = component("  import { Detail } from '@cella/org-ui'", '<svelte:boundary>\n  {#snippet failed(e)}<Failed error={e} />{/snippet}\n{#snippet header()}\n  <w.block data={d} />\n{/snippet}\n{#if page}\n  <Detail title="x">\n    {#each blocks as b}<b.block data={d} />{/each}\n  </Detail>\n{/if}\n</svelte:boundary>')
  assert.deepEqual(problems(path, only, false), [])
  const listing = component("  import { Collection, Detail } from '@cella/org-ui'", '<Detail title="x">\n  {#if scope}<Collection tab="tasks" />{/if}\n</Detail>')
  assert.deepEqual(problems(path, listing, false), [], 'a tab listing a collection scoped to the record draws the one Collection')
  const framed = component("  import { Frame, Properties } from '@cella/org-ui'", '<Frame title="x">\n  <Properties items={[]} />\n  <b.block data={d} />\n</Frame>')
  const found = problems(path, framed, false)
  assert.equal(found.length, 3, `${found}`)
  assert.match(found[0], /draws no <Detail>/)
  assert.match(found[1], /renders <Frame> beside the Detail/)
  assert.match(found[2], /renders <Properties> beside the Detail/)
})

test('browser storage is reached only from a hook\'s state class', () => {
  assert.match(problems(block, component("  const v = localStorage.getItem('cella-views')"), false)[0], /reaches browser storage/)
  assert.match(problems('apps/org/core/libs/ui/ts/src/components/Collection.svelte', component('  sessionStorage.clear()'), true)[0], /reaches browser storage/)
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/hooks/ViewsState.svelte.ts', "export class V {\n  read() {\n    try {\n      return localStorage.getItem('k')\n    } catch {\n      return null\n    }\n  }\n}\n", true), [])
})

test('reorder buttons with up and down arrows are refused; dragging reorders', () => {
  const arrows = component(
    "  import ArrowUp from 'phosphor-svelte/lib/ArrowUp'\n  import ArrowDown from 'phosphor-svelte/lib/ArrowDown'",
    '<li>{w.title}<button title="Move up" onclick={() => move(i, -1)}><Icon icon={ArrowUp} /></button><button onclick={() => move(i, 1)}><Icon icon={ArrowDown} /></button></li>',
  )
  const found = problems('apps/org/core/libs/ui/ts/src/components/Widgets.svelte', arrows, true)
  assert.equal(found.length, 2, `${found}`)
  assert.match(found[0], /reorders with ArrowUp buttons; items reorder by dragging/)
  const carets = component(
    "  import CaretUp from 'phosphor-svelte/lib/CaretUp'",
    '<li>{name}<button aria-label="Move {name} up" onclick={() => set(moved(items, at, -1))}><Icon icon={CaretUp} /></button></li>',
  )
  assert.match(problems('apps/org/core/libs/ui/ts/src/components/Arrange.svelte', carets, true)[0], /reorders with CaretUp buttons/, 'a caret moving a choice is an arrow too')
  const disclosure = component("  import CaretDown from 'phosphor-svelte/lib/CaretDown'", '<summary>Menu <Icon icon={CaretDown} /></summary>')
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Shell.svelte', disclosure, true), [])
  const sorted = component("  import { sortable } from '../attachments/sortable.ts'", '<ol {@attach sortable(drag, { list: "w", label, onmove })}><li data-drag-item="w" data-drag-index={0}><DragHandle label="Owed" /></li></ol>')
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Widgets.svelte', sorted, true), [])
})

test('a menu floated by hand is refused; the Popover opens it in the top layer', () => {
  const floated = component('', '<details><summary>Me</summary><div class="menu">…</div></details>\n<style>\n  .menu {\n    position: absolute;\n    z-index: 40;\n  }\n</style>')
  assert.match(problems('apps/org/core/libs/ui/ts/src/components/Shell.svelte', floated, true)[0], /floats its own layer/)
  const stretched = component('', '<a class="s">x</a>\n<style>\n  .s::after {\n    position: absolute;\n    inset: 0;\n  }\n</style>')
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Table.svelte', stretched, true), [], 'a stretched link is no layer')
  const under = component('', '<button class="b">x</button>\n<style>\n  .b::before {\n    position: absolute;\n    inset: 0;\n    z-index: -1;\n  }\n</style>')
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Button.svelte', under, true), [], 'a cell drawn under its own words floats over nothing')
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Popover.svelte', floated, true), [])
})

test('a rule that sets outline: none without the focus ring is refused, in a stylesheet or a <style> block', () => {
  const sheet = 'apps/org/core/libs/ui/ts/src/styles/base.css'
  const found = problems(sheet, 'input:focus,\nselect:focus {\n  outline: none;\n  border-color: var(--accent-border);\n}\n', true)
  assert.equal(found.length, 1, `${found}`)
  assert.match(found[0], /input:focus, select:focus sets outline: none and draws no ring/)
  assert.match(problems(sheet, '@media (hover: hover) {\n  .x { outline: 0 }\n}\n', true)[0], /\.x sets outline: none/)
  assert.match(problems('apps/org/core/libs/ui/ts/src/components/Grid.svelte', component('', '<input />\n<style>\n  input:focus {\n    outline: none;\n  }\n</style>'), true)[0], /input:focus sets outline: none/)
  assert.deepEqual(problems(sheet, ':focus-visible {\n  outline: none;\n  box-shadow: var(--focus);\n}\n.drop {\n  outline: 2px dashed transparent;\n}\n/* outline: none */\n', true), [], 'the ring, or an outline drawn, passes')
})

test('a route\'s server load or actions, or a universal load, is refused; an endpoint passes', () => {
  for (const file of ['+page.server.ts', '+layout.server.ts', 'sign-in/+page.server.ts', '[collection]/[id]/+layout.server.ts']) {
    const path = `apps/org/core/shells/web/src/routes/${file}`
    const found = problems(path, 'export const load = () => ({})\n', false)
    assert.equal(found.length, 1, `${found}`)
    assert.match(found[0], /is a route's server load or actions; read through a query/)
    assert.match(problems(path, 'export const actions = { default: () => {} }\n', false)[0], /server load or actions/)
  }
  for (const text of ['export const load = () => ({})\n', 'export async function load() {\n  return {}\n}\n', 'const load = () => ({})\nexport { load }\n']) {
    assert.match(problems('apps/org/core/shells/web/src/routes/settings/[page]/+page.ts', text, false)[0], /exports a load; read through a query/)
    assert.match(problems('apps/org/core/shells/web/src/routes/+layout.ts', text, false)[0], /exports a load/)
  }
  assert.deepEqual(problems('apps/org/core/shells/web/src/routes/+layout.ts', 'export const ssr = true\n', false), [], 'a route option is no load')
  assert.deepEqual(problems('apps/org/core/shells/web/src/routes/search/+server.ts', "export const GET = () => new Response('[]')\n", false), [])
  assert.deepEqual(problems('apps/org/core/shells/web/src/lib/server/load.ts', 'export const load = () => ({})\n', false), [], 'only a route file is a route')
})

test('never native components: a native select, date or time input, checkbox, radio or visible file input in the org app is refused by name; the UI core\'s pass', () => {
  for (const [markup, what] of [
    ['<select name="kind"></select>', /draws a native <select>; never native components: compose the UI core's Select/],
    ['<input name="due" type="date" required />', /draws a native date input; never native components/],
    ['<input type=datetime-local name="at">', /draws a native date input/],
    ['<input type="checkbox" checked aria-label="Done" />', /draws a native checkbox or radio; never native components: compose the UI core's Checkbox/],
    ['<input\n  role="switch"\n  type="checkbox"\n/>', /draws a native checkbox or radio/],
    ['<input type="radio" name="a" />', /draws a native checkbox or radio/],
    ['<input name="time" type="time" value="10:00" required />', /draws a native time input; never native components: compose the UI core's Field of type time/],
    ['<input {id} name={posted} type="file" {required} {accept} />', /draws a native file input; never native components: compose the UI core's Field of type file/],
    ['<input\n  onchange={(e) => took(e)}\n  type=file\n/>', /draws a native file input/],
  ]) {
    const found = problems(block, component('', markup), false)
    assert.equal(found.length, 1, `${markup}: ${found}`)
    assert.match(found[0], what)
  }
  // The UI core is held to it as any slice.
  assert.match(problems('apps/org/core/libs/ui/ts/src/components/Field.svelte', component('', '<select {id}></select>'), true)[0], /draws a native <select>/)
  const composed = component(
    "  import { Select, Checkbox, Field, Hidden } from '@cella/org-ui'",
    '<Select label="Kind" options={kinds} bind:value />\n<Checkbox label="Done" bind:checked />\n<Field label="Due" name="due" type="date" />\n<Hidden name="a" value="x" />\n<!-- <select> in a comment -->',
  )
  assert.deepEqual(problems(block, composed, false), [])
  // The file picker's own input, kept hidden for the form to post, passes.
  const picker = component('', '<input\n  bind:this={input}\n  type="file"\n  hidden\n  {name}\n  onchange={(e) => (e.currentTarget.value = "")}\n/>\n<Field label="Time" name="time" type="time" />')
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/FilePicker.svelte', picker, true), [])
  // A select in a script's string, or outside the org app, is not drawn here.
  assert.deepEqual(problems(block, component("  const html = '<select>'"), false), [])
  assert.deepEqual(problems('apps/site/src/components/Form.svelte', component('', '<select></select>'), false).filter((p) => /native/.test(p)), [])
})

test("a slice draws only the kit's components: a raw element and a class= are refused by file and line; the kit, a shell and a slice not yet moved pass", () => {
  const found = problems(block, component('', '<div class="card">Hi</div>'), false)
  assert.deepEqual(found, [
    `${block}:5: draws <div>, a raw element; a slice draws only the kit's components, composed from @cella/org-ui`,
    `${block}:5: draws a class=; a slice styles nothing, only the kit's own components do`,
  ])
  // composed of the kit's own components, with no class=, passes
  assert.deepEqual(problems(block, component('', '<Section title="Lines">\n  <Table />\n</Section>'), false), [])
  // the kit itself, the UI core, draws its own elements and classes
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Card.svelte', component('', '<div class="card" />'), true), [])
  // a shell's own root composes a slice's app; it is no slice itself
  assert.deepEqual(problems('apps/org/core/shells/web/src/routes/specimens/blocks/+page.svelte', component('', '<div class="block" />'), false), [])
  // core body's own editing chrome and a mention's card draw only the
  // kit's components now: the same markup there is refused like any
  // other slice's
  assert.deepEqual(problems('apps/org/core/libs/body/ts/src/components/Block.svelte', component('', '<div class="block" />'), false), [
    "apps/org/core/libs/body/ts/src/components/Block.svelte:5: draws <div>, a raw element; a slice draws only the kit's components, composed from @cella/org-ui",
    "apps/org/core/libs/body/ts/src/components/Block.svelte:5: draws a class=; a slice styles nothing, only the kit's own components do",
  ])
  assert.deepEqual(problems('apps/org/feats/motion/src/components/Card.svelte', component('', '<div class="card" />'), false), [
    "apps/org/feats/motion/src/components/Card.svelte:5: draws <div>, a raw element; a slice draws only the kit's components, composed from @cella/org-ui",
    "apps/org/feats/motion/src/components/Card.svelte:5: draws a class=; a slice styles nothing, only the kit's own components do",
  ])
  // a select, a datalist and a slot are the native-component, the
  // datalist and the legacy-form checks' to name; this one never
  // doubles on them
  assert.deepEqual(problems(block, component('', '<select></select>'), false), [`${block}: draws a native <select>; never native components: compose the UI core's Select`])
})

test("an <input> of a type the native-component check does not name, and a bare <option>, are raw elements too, refused by file and line; the types it does name, and an <option> inside a native <select>, are not doubled on", () => {
  // email, search, password, url, tel, color and range are none of the
  // native check's named types; nor is a bare input with no type at
  // all, which defaults to text
  for (const markup of [
    '<input type="email" name="a" />',
    '<input type="search" name="a" />',
    '<input type="password" name="a" />',
    '<input type="url" name="a" />',
    '<input type="tel" name="a" />',
    '<input type="color" name="a" />',
    '<input type="range" name="a" />',
    '<input type="text" name="a" />',
    '<input name="a" />',
  ]) {
    assert.deepEqual(problems(block, component('', markup), false), [
      `${block}:5: draws <input>, a raw element; a slice draws only the kit's components: compose the UI core's Field, or its Hidden for a hidden value`,
    ])
  }
  // a bare <option>, drawn with no enclosing <select>, is a raw element
  assert.deepEqual(problems(block, component('', '<option value="a">A</option>'), false), [
    `${block}:5: draws <option>, a raw element; a slice draws only the kit's components: compose the UI core's Select, which takes its options as data, never an <option>`,
  ])
  // the types the native-component check names are still only its to
  // refuse, never doubled by the general rule
  for (const markup of ['<input type="date" name="a" />', '<input type="checkbox" name="a" />', '<input type="file" name="a" />']) {
    assert.equal(problems(block, component('', markup), false).length, 1, markup)
  }
  // a hidden file input is the native check's own exemption, so it
  // names neither; a slice drawing one of its own, not through the
  // kit's FilePicker, is the general rule's to refuse like any other
  // raw <input>
  assert.deepEqual(problems(block, component('', '<input type="file" name="a" hidden />'), false), [
    `${block}:5: draws <input>, a raw element; a slice draws only the kit's components: compose the UI core's Field, or its Hidden for a hidden value`,
  ])
  // an <option> inside a native <select> is that <select>'s to name
  assert.deepEqual(problems(block, component('', '<select><option value="a">A</option></select>'), false), [
    `${block}: draws a native <select>; never native components: compose the UI core's Select`,
  ])
})

test('a plain text or number <input>, and a bare <option>, are refused too, by file and line: neither is any other rule\'s', () => {
  for (const markup of ['<input name="who" />', '<input type="text" name="who" />', '<input type="number" name="age" />']) {
    assert.deepEqual(problems(block, component('', markup), false), [`${block}:5: draws <input>, a raw element; a slice draws only the kit's components: compose the UI core's Field, or its Hidden for a hidden value`], markup)
  }
  assert.deepEqual(problems(block, component('', '<option value="a">a</option>'), false), [
    `${block}:5: draws <option>, a raw element; a slice draws only the kit's components: compose the UI core's Select, which takes its options as data, never an <option>`,
  ])
  // A select with a plain option in it is named once, by the select:
  // the option inside it is the select's, never doubled.
  assert.deepEqual(problems(block, component('', '<select name="kind"><option>a</option></select>'), false), [
    `${block}: draws a native <select>; never native components: compose the UI core's Select`,
  ])
  // An input of a type the native-input check already names passes
  // this rule, the other check's to refuse; a hidden value, and a
  // hidden file input not drawn through the kit's FilePicker, are this
  // rule's: the kit's Hidden draws the one, FilePicker the other.
  for (const markup of ['<input type="date" name="due" />']) {
    assert.deepEqual(problems(block, component('', markup), false).filter((p) => /raw element/.test(p)), [], markup)
  }
  for (const markup of ['<input type="hidden" name="a" />', '<input type="file" hidden />']) {
    assert.deepEqual(problems(block, component('', markup), false), [`${block}:5: draws <input>, a raw element; a slice draws only the kit's components: compose the UI core's Field, or its Hidden for a hidden value`], markup)
  }
})

test("a native datalist is refused anywhere in the tree, by file and line, the kit's own Field among it, since its combobox replaced it", () => {
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Other.svelte', component('', '<datalist id="x"></datalist>'), true), [
    "apps/org/core/libs/ui/ts/src/components/Other.svelte:5: draws a native <datalist>; never native components: compose the kit's combobox",
  ])
  assert.deepEqual(problems(block, component('', '<datalist id="x"></datalist>'), false), [
    `${block}:5: draws a native <datalist>; never native components: compose the kit's combobox`,
  ])
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Field.svelte', component('', '<datalist id="x"></datalist>'), true), [
    "apps/org/core/libs/ui/ts/src/components/Field.svelte:5: draws a native <datalist>; never native components: compose the kit's combobox",
  ])
})

test("a slice's tone is read from its feat's models/ map, never written as a literal, refused by file and line; Form's and Button's own tone, a design choice and not a status's, and a tone read from a map, pass", () => {
  assert.deepEqual(problems(block, component('', '<Value value={x} kind="badge" tone="accent" />'), false), [
    `${block}:5: draws tone="accent" on <Value>; a tone comes from its feat's models/ map, never a literal`,
  ])
  assert.deepEqual(problems(block, component('', '<Form action="x" submit="Go" tone="quiet" />\n<Button tone="primary">Go</Button>'), false), [])
  assert.deepEqual(problems(block, component('', '<Value value={x} tone={standingTone[x]} />'), false), [])
})

test('a literal tone inside an expression is refused too, by file and line, as a ternary\'s branch, a grouped or called expression or the bare expression itself; a literal used only to compare, to key a map or to pass a call its own argument, and Form\'s and Button\'s own, pass', () => {
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={cond ? 'accent' : undefined} />"), false), [
    `${block}:5: draws tone={cond ? 'accent' : undefined} on <Value>; a tone comes from its feat's models/ map, never a literal`,
  ])
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={'accent'} />"), false), [
    `${block}:5: draws tone={'accent'} on <Value>; a tone comes from its feat's models/ map, never a literal`,
  ])
  // Form's and Button's own tone is excepted even inside an expression
  assert.deepEqual(problems(block, component('', "<Form action=\"x\" submit=\"Go\" tone={pick ? 'quiet' : 'primary'} />"), false), [])
  // a literal compared against, or keying a map, still reads the tone
  // from the map it names
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={x === 'done' ? standingTone[x] : undefined} />"), false), [])
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={standingTone['done']} />"), false), [])
  // a literal inside a call's arguments, or indexing a map by an
  // expression that merely falls back to one, still reads the tone from
  // the call or the map, not from the literal itself
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={toneOf(x, 'strict')} />"), false), [])
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={standingTone[x.kind ?? 'none']} />"), false), [])
  // a template literal with no interpolation of its own is the bare
  // literal the quoted form already refuses
  assert.deepEqual(problems(block, component('', '<Value value={x} tone={`accent`} />'), false), [
    `${block}:5: draws tone={\`accent\`} on <Value>; a tone comes from its feat's models/ map, never a literal`,
  ])
  // templates that each interpolate are no literal, however many
  assert.deepEqual(problems(block, component('', '<Value value={x} tone={cond ? `${p}-accent` : `${p}-muted`} />'), false), [])
  // a grouping around a literal ternary, or around a bare literal, hides
  // nothing: only a call's own arguments and a map's index are stripped
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={(cond ? 'accent' : 'muted')} />"), false), [
    `${block}:5: draws tone={(cond ? 'accent' : 'muted')} on <Value>; a tone comes from its feat's models/ map, never a literal`,
  ])
  // an array literal is not a map's index: indexing into one still
  // reads a literal tone, not one from a feat's models/ map
  assert.deepEqual(problems(block, component('', "<Value value={x} tone={['accent','muted'][i]} />"), false), [
    `${block}:5: draws tone={['accent','muted'][i]} on <Value>; a tone comes from its feat's models/ map, never a literal`,
  ])
  // a ternary's branch is read whichever quoting it is written in
  assert.deepEqual(problems(block, component('', '<Value value={x} tone={cond ? `accent` : `${p}-muted`} />'), false), [
    `${block}:5: draws tone={cond ? \`accent\` : \`\${p}-muted\`} on <Value>; a tone comes from its feat's models/ map, never a literal`,
  ])
})

test('phosphor-svelte and Intl are the kit\'s; an import or a use outside it is refused by file and line, and the kit\'s own passes', () => {
  assert.deepEqual(problems(block, "import Plus from 'phosphor-svelte/lib/Plus'\n", false), [
    `${block}:1: imports phosphor-svelte/lib/Plus; icons are the kit's: compose @cella/org-ui's Icon`,
  ])
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/components/Icon.svelte', "import Plus from 'phosphor-svelte/lib/Plus'\n", true), [])
  assert.deepEqual(problems(block, "const f = new Intl.NumberFormat('en')\n", false), [`${block}:1: uses Intl; formats are the kit's: read its models/format.ts instead`])
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/models/format.ts', "const f = new Intl.NumberFormat('en')\n", true), [])
})

test('a create form drawn inline on a page is refused by name; New opens it in the Dialog', () => {
  const app = {
    path: 'apps/org/feats/task/src/app/index.ts',
    text: "import Body from './blocks/Body.svelte'\nimport Create from './blocks/Create.svelte'\nexport const app = { collections: { tasks: { view: { create: Create }, page: { blocks: [Body] } } } }\n",
  }
  const create = { path: 'apps/org/feats/task/src/app/blocks/Create.svelte', text: component('', '<Form action="create" submit="Create task" />') }
  const inline = { path: 'apps/org/feats/task/src/app/blocks/Body.svelte', text: component("  import Create from './Create.svelte'", '<Create rows={[]} about={null} />') }
  assert.deepEqual(inlineCreates([app, create, inline]), [
    'apps/org/feats/task/src/app/blocks/Body.svelte: draws Create.svelte, the create form apps/org/feats/task/src/app/index.ts declares, inline; a create form opens only in the Dialog behind New',
  ])
  assert.deepEqual(inlineCreates([app, create]), [], 'a create form only its app declares passes')

  const collection = 'apps/org/core/libs/ui/ts/src/components/Collection.svelte'
  const drawn = (markup) => [{ path: collection, text: component("  import Dialog from './Dialog.svelte'", markup) }]
  const each = '{#each creates as c (c)}<c.form />{/each}'
  assert.deepEqual(inlineCreates(drawn(`<Card title="New">${each}</Card>`)), [
    `${collection}: draws a collection's create forms outside its Dialog; New opens them in the one Dialog`,
  ])
  assert.deepEqual(inlineCreates(drawn(`<Dialog title="New">${each}</Dialog>\n<!-- {#each creates} -->`)), [], "the Dialog behind New holds them")
})

test('a Form with a Save submit drawn on a page is refused by name; a modal may end in Save', () => {
  const page = { path: 'apps/org/feats/report/src/app/blocks/Save.svelte', text: component('', '<Form action="save" submit="Save report">\n  <Field label="Title" name="title" />\n</Form>') }
  assert.deepEqual(pageSaves([page]), [`${page.path}: draws a Form submitting "Save report" on a page; a page holds no Save button, only a modal confirms`])

  const dialog = { path: 'apps/org/feats/document/src/app/blocks/Save.svelte', text: component('', '<Dialog title="New version">\n  <Form action="version" submit="Save version" />\n</Dialog>') }
  assert.deepEqual(pageSaves([dialog]), [], "the shared Dialog's own Form may end in Save")

  const propose = { path: 'apps/org/core/libs/ui/ts/src/components/Settings.svelte', text: component('', '<ProposeInstead>\n  <Form action="propose" submit="Save settings" />\n</ProposeInstead>') }
  assert.deepEqual(pageSaves([propose]), [], 'ProposeInstead holds one too')

  // A create form a collection declares is exempt throughout its file:
  // inlineCreates already refuses it drawn anywhere but in New's Dialog.
  const app = { path: 'apps/org/feats/report/src/app/index.ts', text: "import Save from './blocks/Save.svelte'\nexport const app = { collections: { reports: { view: { create: Save } } } }\n" }
  assert.deepEqual(pageSaves([app, page]), [], "a declared create form's own confirming button may be named Save")
  const fetched = { ...app, text: "const Save = lazy(() => import('./blocks/Save.svelte'))\nexport const app = { collections: { reports: { view: { create: Save } } } }\n" }
  assert.deepEqual(pageSaves([fetched, page]), [], 'one it fetches through lazy is declared as one it imports')
  const folded = { path: 'apps/org/feats/report/client/components/Save.svelte', text: page.text }
  const folder = { path: 'apps/org/feats/report/client/api/views/index.ts', text: "import Save from '../../components/Save.svelte'\nexport const app = { collections: { reports: { view: { create: Save } } } }\n" }
  assert.deepEqual(pageSaves([folder, folded]), [], 'a slice whose folders are its layers declares one in its client/api/views/')

  // A submit not starting with Save passes.
  const other = { path: 'apps/org/feats/project/src/app/blocks/Budget.svelte', text: component('', '<Form action="budget" submit="Set budget" inline />') }
  assert.deepEqual(pageSaves([other]), [])
})

test('a curated record icon overlapping a feature\'s or a collection\'s icon is refused', () => {
  const curated = { path: 'apps/org/core/libs/ui/ts/src/record-icons.ts', text: "import Rocket from 'phosphor-svelte/lib/Rocket'\nimport Briefcase from 'phosphor-svelte/lib/Briefcase'\nexport const recordIcons = [{ slug: 'rocket', name: 'Rocket', icon: Rocket }, { slug: 'briefcase', name: 'Briefcase', icon: Briefcase }]\n" }
  // icons.ts, the single list features and collections draw their icon
  // from, imports Briefcase for project's: the overlap the curated set
  // may never repeat.
  const icons = { path: 'apps/org/core/libs/ui/ts/src/icons.ts', text: "export { default as Briefcase } from 'phosphor-svelte/lib/Briefcase'\n" }
  assert.deepEqual(recordIconOverlap([curated, icons]), [
    `${curated.path}: curates Briefcase, which a feature's or a collection's icon already draws; pick another`,
  ])

  const none = { path: 'apps/org/core/libs/ui/ts/src/icons.ts', text: "export { default as X } from 'phosphor-svelte/lib/X'\n" }
  assert.deepEqual(recordIconOverlap([curated, none]), [], 'no overlap, no complaint')
  assert.deepEqual(recordIconOverlap([icons]), [], 'no curated file in the sources, nothing to check')
})

// The layout check: a record's overview is laid out by its page's layout,
// and every block on it but the body is a panel, a Panel.
const owner = (page, blocks = {}) => [
  {
    path: 'apps/org/feats/invoice/src/app/index.ts',
    text: `import type { App } from '@cella/org-ui'
import Body from './blocks/Body.svelte'
import Lines from './blocks/Lines.svelte'
import Postings from './blocks/Postings.svelte'
export const app: App = {
  name: 'invoice',
  collections: {
    invoices: {
      view: { title: 'Invoices', columns: [] },
      page: ${page},
    },
  },
}
`,
  },
  { path: 'apps/org/feats/invoice/src/app/blocks/Body.svelte', text: component('', '<div data-body></div>\n<Editor />') },
  { path: 'apps/org/feats/invoice/src/app/blocks/Lines.svelte', text: blocks.lines ?? component('', '<Panel title="Lines">\n  <Table />\n</Panel>') },
  { path: 'apps/org/feats/invoice/src/app/blocks/Postings.svelte', text: component('', '<Section title="Postings">\n  <Table />\n</Section>') },
]
const extension = (blocks, text) => [
  {
    path: 'apps/org/grafts/invoice-project/src/app/index.ts',
    text: `import type { App } from '@cella/org-ui'
import Project from './blocks/Project.svelte'
export const app: App = { name: 'invoice-project', extends: { invoices: { page: { blocks: ${blocks} } } } }
`,
  },
  { path: 'apps/org/grafts/invoice-project/src/app/blocks/Project.svelte', text },
]
const tabs = "tabs: [{ id: 'overview', label: 'Overview' }, { id: 'postings', label: 'Postings' }]"

test('a panel draws only Panels at its top level, past control blocks, declarations and snippets', () => {
  assert.deepEqual(loose(component('', '{#if x}\n  {const y = $derived(1)}\n  <Panel title="A">\n    <Table />\n    {y}\n  </Panel>\n{:else}\n  <Panel title="B" />\n{/if}\n{#each xs as x (x)}<Panel title={x}><input type="text"><p>{x}</p></Panel>{/each}')), [])
  assert.deepEqual(loose(component('', '{#snippet open()}<Button>x</Button>{/snippet}\n<Panel title="A" actions={open}>\n  <Row />\n</Panel>')), [], 'a snippet it defines is no part of what it draws')
  assert.deepEqual(loose(component('', '<Section title="Lines">\n  <Table />\n</Section>')), ['<Section>'])
  assert.deepEqual(loose(component('', '<Panel title="A" />\nloose words\n{@render more()}\n<p title={a > b ? "x" : "y"}>x</p>')), ['text', '{@render}', '<p>'])
  assert.deepEqual(loose(component('', '<Inlay name="A" />')), ['<Inlay>'], 'the retired Inlay is no panel')
})

test('an escaped quote inside an expression closes nothing, so the scanner still finds the tag past it', () => {
  assert.deepEqual(loose(component('', '<p title={"\\""}>x</p>\nmore loose text')), ['<p>', 'text'])
})

test("a button in a Panel's body is refused; its footer's actions, and a bare form's fields in its body, pass", () => {
  const pressed = (markup) => panels(block, component('', markup))
  assert.match(pressed('<Panel title="A">\n  <Table />\n  <Row end><Button href="/x">Open</Button></Row>\n</Panel>')[0], /draws a button in a Panel's body/)
  assert.match(pressed('<Panel title="A">\n  <Form action="vote" submit="Consent" inline />\n</Panel>')[0], /draws a button in a Panel's body/, "a form drawing its own button")
  assert.match(pressed('<Panel title="A">\n  <Form action="vote" button submit="Consent" />\n</Panel>')[0], /draws a button in a Panel's body/, 'a form that is its button belongs in the footer')
  assert.deepEqual(pressed('<Panel title="A">\n  <Table />\n  {#snippet actions()}<Button href="/x">Open</Button><Form action="vote" button submit="Consent" />{/snippet}\n  {#snippet help()}Why{/snippet}\n</Panel>'), [])
  assert.deepEqual(pressed('{#snippet open()}<Button href="/x">Open</Button>{/snippet}\n<Panel title="A" actions={open}>\n  <Form id="f" action="charge" bare><Field label="Project" name="project" /></Form>\n  {#snippet actions()}<Button type="submit" form="f">Move</Button>{/snippet}\n</Panel>'), [])
  assert.deepEqual(pressed('<Section title="A"><Button>Go</Button></Section>'), [], 'outside a panel a button stands where it is drawn')
})

test('the retired Inlay, a quiet Note for an empty state and a Sheet of totals are refused by name', () => {
  assert.match(panels(block, component("  import { Inlay } from '@cella/org-ui'", '<Inlay name="A" />'))[0], /draws an Inlay or a Widget, which the Panel replaced/)
  assert.match(panels(block, component('', '<Note text="Nothing yet" quiet />'))[0], /empty state as a quiet Note; draw Empty/)
  assert.deepEqual(panels(block, component('', '<Note text="Closed" subtle />\n<Empty text="Nothing yet" />')), [])
  assert.match(panels(block, component('', "<Sheet columns={['']} rows={totals} />"))[0], /Sheet of one unnamed column as a list of totals/)
  assert.deepEqual(panels(block, component('', '<Sheet columns={data.columns} rows={data.rubrics} />\n<Table columns={lines} rows={rows} {totals} />')), [])
})

test("a sum or a count among a slice's properties is refused; its figures hold it", () => {
  const app = 'apps/org/feats/project/src/app/index.ts'
  const page = (body) => `export const app = { collections: { projects: { page: { ${body} } } } }\n`
  assert.match(figures(app, page("properties: (p) => [{ label: 'Budget', value: p.budget, kind: 'money' }],"))[0], /lists a sum or a count among its properties/)
  assert.match(figures(app, page("properties: (t) => (t ? [{ label: 'Hours', value: t.hours, kind: 'number' }] : []),"))[0], /declare it in figures/)
  assert.match(figures(app, page("properties: (p) => [{ label: 'Milestones', value: p.done, group: 'Figures' }],"))[0], /lists a sum or a count/)
  assert.deepEqual(figures(app, page("properties: (p) => [{ label: 'Due', value: p.due, kind: 'date' }],\n        figures: (p) => [{ label: 'Budget', value: p.budget, kind: 'money' }],")), [])
  assert.deepEqual(figures('apps/org/feats/project/src/app/blocks/Budget.svelte', "properties: (p) => [{ kind: 'money' }]"), [], 'only an app module declares properties')
  assert.match(figures(app, page("properties: p => [{ label: 'Budget', value: p.budget, kind: 'money' }],"))[0], /lists a sum or a count among its properties/, 'an unparenthesised param is still caught')
})

test("an embed plug on a page an app extends is refused; a feat offers one on its own page", () => {
  const graft = 'apps/org/grafts/document-motion/src/app/index.ts'
  assert.match(plugs(graft, "export const app = { name: 'document-motion', extends: { documents: { page: { embed: { label: 'Motion', block: Card } } } } }\n")[0], /offers an embed plug on a page it extends/)
  assert.deepEqual(plugs('apps/org/feats/motion/src/app/index.ts', "export const app = { collections: { motions: { page: { embed: { label: 'Motion', block: Card } } } }, extends: { meetings: { page: { blocks: [Tabled] } } } }\n"), [])
  assert.deepEqual(plugs("apps/org/feats/motion/src/app/blocks/Card.svelte", "extends: { embed: 1 }"), [], "only an app module declares plugs")
  assert.match(plugs(graft, "export const app = mounted('document-motion', [], [extend(motions, { columns: [] }), extend(documents, { page: { embed: { label: 'Motion', block: Card } } })])\n")[0], /offers an embed plug on a page it extends/, 'an extension by its handle is read too')
  assert.deepEqual(plugs(graft, "const motionPage = page(motions, { embed: { label: 'Motion', block: Card } })\nexport const extensions = [extend(meetings, { page: { blocks: [Tabled] } })]\n"), [])
})

test('a panels page opens on its panels, its body a Notes panel, and each block on its overview is a Panel', () => {
  assert.deepEqual(layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, layout: 'panels', body: Body, blocks: [Lines, { tab: 'postings', block: Postings }] }`)), [])
  assert.deepEqual(layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, body: Body, blocks: [Lines] }`)), [], 'panels is the layout unset')
  const loosely = layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, layout: 'panels', body: Body, blocks: [{ tab: 'overview', block: Postings }] }`))
  assert.equal(loosely.length, 1)
  assert.match(loosely[0], /Postings\.svelte: is placed on the invoices page's overview by invoice and draws <Section> outside a panel; draw it in one Panel/)
  const fetched = owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, layout: 'panels', body: Body, blocks: [{ tab: 'overview', block: Postings }] }`)
  fetched[0] = { ...fetched[0], text: fetched[0].text.replace("import Postings from './blocks/Postings.svelte'", "const Postings = lazy(() => import('./blocks/Postings.svelte'))") }
  assert.match(layouts(fetched)[0], /Postings\.svelte: is placed on the invoices page's overview by invoice and draws <Section> outside a panel/, 'a block fetched through lazy is read as one imported')
  assert.deepEqual(layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, layout: 'panels', body: Body, blocks: [Body] }`)).length, 1, 'the body placed among the blocks is no panel')
})

test('a panels page without a panel is refused, and so is a body page without a body', () => {
  const none = layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, layout: 'panels', body: Body, blocks: [{ tab: 'postings', block: Postings }] }`))
  assert.deepEqual(none, [
    "apps/org/feats/invoice/src/app/index.ts: invoice's invoices page opens on its panels and has none, so its overview opens on its notes alone; give it a panel summarising the record, or lay it out as 'body' if it is a record of words",
  ])
  const filled = layouts([...owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, body: Body }`), ...extension('[Project]', component('', '<Panel title="Project" />'))])
  assert.deepEqual(filled, [], "an extension's panel is the page's panel too")
  const bodiless = layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, layout: 'body', blocks: [Lines] }`))
  assert.equal(bodiless.length, 1)
  assert.match(bodiless[0], /invoices page opens on its body and declares none/)
  assert.deepEqual(layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, layout: 'body', body: Body, blocks: [Lines] }`)), [], 'a body page puts its panels after its body')
})

test("an extension's block on the overview is a panel too; in another tab it may be anything", () => {
  const page = `{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, body: Body, blocks: [Lines] }`
  const section = component('', '<Section title="Project" />')
  assert.match(layouts([...owner(page), ...extension('[Project]', section)])[0], /Project\.svelte: is placed on the invoices page's overview by invoice-project and draws <Section> outside a panel/)
  assert.match(layouts([...owner(page), ...extension("[{ tab: 'overview', block: Project }]", section)])[0], /by invoice-project and draws <Section>/, 'named by the tab the owner opens on')
  assert.deepEqual(layouts([...owner(page), ...extension("[{ tab: 'postings', block: Project }]", section)]), [])
})

test('a block the layout check cannot read on the overview is refused', () => {
  const spread = layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, body: Body, blocks: [...[Lines].map((block) => block)] }`))
  assert.match(spread[0], /that is not a component's name or a \{ tab, block \} naming one/)
  const elsewhere = layouts(owner(`{ eyebrow: 'Invoice', title: (i) => i.label, ${tabs}, body: Body, blocks: [Missing] }`))
  assert.match(elsewhere[0], /places Missing on the invoices page's overview, which the layout check cannot read/)
})

test('a write that blocks the UI is refused: a form or page held by its waiting state, or aria-busy set the moment it leaves', () => {
  const kit = 'apps/org/core/libs/ui/ts/src/components/Send.svelte'
  const held = problems(kit, component('', '<fieldset disabled={form.pending}><button aria-busy={state.saving}>Send</button></fieldset>\n<main inert={busy}></main>'), true)
  assert.equal(held.length, 3, held.join('\n'))
  assert.match(held[0], /Send\.svelte:5: holds the UI by disabled=\{form\.pending\} while a write waits; nothing blocks/)
  assert.match(held[1], /sets aria-busy=\{state\.saving\} the moment its write leaves; a write is pending only past 100 ms: attach the kit's pending/)
  assert.match(held[2], /holds the UI by inert=\{busy\}/)
  // Paced by the kit's attachment, disabled for what is not a wait, or a
  // Button told its write is under way: each passes.
  const paced = component('', '<button {@attach pending(form.pending)} disabled={rich.blank}>Send</button>\n<div aria-busy={navigating.to !== null}></div>')
  assert.deepEqual(problems(kit, paced, true), [])
  assert.deepEqual(problems(block, component(`  import { Button } from '@cella/org-ui'`, '<Button busy={state.saving}>Save</Button>'), false), [])
})

test("a slice's request outside the kit's write path is refused; the kit and core's libraries may make one", () => {
  const hook = 'apps/org/feats/invoice/src/hooks/IssueState.svelte.ts'
  for (const call of ["await fetch('/invoice/issue', { method: 'POST' })", 'navigator.sendBeacon(url, body)', 'new XMLHttpRequest()']) {
    const found = problems(hook, `export class IssueState {\n  issue = async () => {\n    ${call}\n  }\n}\n`, false)
    assert.equal(found.length, 1, found.join('\n'))
    assert.match(found[0], /IssueState\.svelte\.ts:3: requests by (fetch|sendBeacon|XMLHttpRequest) outside the kit; a slice reads through its queries and writes through the kit's write path/)
  }
  assert.match(problems('apps/org/plugins/task-meeting/ts/src/app/Tab.svelte', component("  const go = () => fetch('/x')"), false)[0], /requests by fetch outside the kit/)
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/hooks/ViewsState.svelte.ts', "export class V {\n  read = () => fetch('/x')\n}\n", true), [])
  assert.deepEqual(problems('apps/org/core/libs/body/ts/src/hooks/LiveState.svelte.ts', "export const save = () => fetch('/x', { method: 'POST' })\n", false), [])
})

test("a write sent to a row of its page by a bare writes.send is refused, naming it and intend; a board's drop through intend passes", () => {
  const kit = 'apps/org/core/libs/ui/ts/src/components/Collection.svelte'
  // The drop as it was: posted, and its outcome shown in the shell alone.
  const dropped = problems(kit, component("  async function move(id: string, write: string, to: string) {\n    await writes.shown(writes.send(write, [['to', to]], id))\n  }"), true)
  assert.equal(dropped.length, 1, dropped.join('\n'))
  assert.match(dropped[0], /Collection\.svelte:3: sends a write no element draws, write to a row of its page by a bare writes\.send, its answer read by nothing but the shell's outcome.*post it through the row's intend/)
  // A slice's hook, a state class's private writes, and one fired with
  // no await, each refused.
  const hook = 'apps/org/feats/task/client/hooks/LaneState.svelte.ts'
  assert.match(problems(hook, "export class LaneState {\n  move = async (id: string) => {\n    await this.#writes.send('move', [['to', 'done']], id)\n  }\n}\n", false)[0], /LaneState\.svelte\.ts:3: sends a write no element draws, 'move' to a row/)
  assert.match(problems(hook, "export class LaneState {\n  move = (id: string) => {\n    this.writes.send('move', [], id, undefined, route)\n  }\n}\n", false)[0], /sends a write no element draws/)
  // Through the card's intent, its answer read, handed to a caller, a
  // write to a record of another collection, one naming no item, a
  // comment and WriteState itself: each passes.
  const passing = [
    "  const go = () => writes.intend(held, to, () => writes.send(write, [['to', to]], id, undefined, route))",
    "  async function keep() {\n    const answer = await writes.shown(writes.send(write, [['to', to]], id))\n  }",
    "  const save = (write: string, fields: [string, string][]) => writes.send(write, fields, id, collection())",
    "  async function keep() {\n    await writes.shown(writes.send('view', [['name', n]], shell.lens.id, 'circles'))\n  }",
    "  async function propose() {\n    await writes.shown(writes.send(action, fields))\n  }",
    "  // await writes.shown(writes.send(write, [['to', to]], id))",
  ]
  for (const script of passing) {
    assert.deepEqual(problems(kit, component(script), true), [], script)
  }
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/src/hooks/WriteState.svelte.ts', "export class WriteState {\n  async go(id: string) {\n    await this.send('x', [], id)\n    await writes.send('x', [], id)\n  }\n}\n", true), [])
  assert.deepEqual(problems('apps/org/core/libs/ui/ts/_tests/move.test.ts', "await writes.send('x', [], 'a')\n", true), [])
})

test('an amount shown with no currency named is refused; one naming its record\'s, its document\'s or the base passes; the UI core is exempt', () => {
  const block = 'apps/org/feats/invoice/src/app/blocks/Payments.svelte'
  const app = 'apps/org/grafts/contact-invoice/src/app/index.ts'
  const refused = [
    [app, "columns: [{ key: 'owed', label: 'Owes', kind: 'money', value: (r) => r.owed }]"],
    [app, "figures: (b) => [{ label: 'Owes', value: b.owed, kind: 'money' as const }]"],
    [block, '<script lang="ts">\n  const totals = [{ label: \'Paid\', value: data.paid, kind: \'money\' }]\n</script>'],
    [block, '<Cell value={a} kind="money" />'],
    [block, '<Bars points={p} format="money" />'],
    [block, '<Sheet columns={c} rows={r} />'],
    [block, '<p>{money(data.total)}</p>'],
  ]
  for (const [path, text] of refused) {
    assert.equal(moneyless(path, text, false).length, 1, text)
  }
  const named = [
    [app, "columns: [{ key: 'owed', label: 'Owes', kind: 'money', currency: (r) => r.currency, value: (r) => r.owed }]"],
    [app, "figures: (b) => [{ label: 'Owes', currency: base, value: b.owed, kind: 'money' as const }]"],
    [block, '<Cell value={a} kind="money" currency={data.currency} />'],
    [block, '<Sheet columns={c} rows={r} currency={base} />'],
    [block, '<p>{money(data.total, data.currency)}</p>'],
    [block, 'export function money(minor: number, currency: string = base) {}'],
  ]
  for (const [path, text] of named) {
    assert.deepEqual(moneyless(path, text, false), [], text)
  }
  assert.deepEqual(moneyless('apps/org/core/libs/ui/ts/src/components/Sheet.svelte', '<Cell value={a} kind="money" />', true), [])
})

test('a tab named by a string is refused, naming the string and the handle to import; one importing its handle passes', () => {
  const graft = 'apps/org/grafts/project-task/client/api/views/index.ts'
  const named = tabKeys(graft, "import { projects } from '@cella/org-project/bindings'\nexport const app = mounted('project-task', [], [extend(projects, { page: { scoped: [{ tab: 'tasks', collection: tasks }], blocks: [{ tab: 'tasks', block: Tasks }] } })])\n")
  assert.equal(named.length, 2)
  assert.match(named[0], /^apps\/org\/grafts\/project-task\/client\/api\/views\/index\.ts:2: names the tab tasks by a string; name it by its handle, `<tabs>\.tasks`, imported from the bindings of the feat whose page declares it by `tabs\(\{ … \}\)`/)
  assert.deepEqual(
    tabKeys(graft, "import { projects, projectsTabs } from '@cella/org-project/bindings'\nexport const app = mounted('project-task', [], [extend(projects, { page: { scoped: [{ tab: projectsTabs.tasks, collection: tasks }], blocks: [{ tab: projectsTabs.tasks, block: Tasks }] } })])\n"),
    [],
  )
  assert.deepEqual(tabKeys('apps/org/grafts/project-task/client/components/Tasks.svelte', "tab: 'tasks'"), [], 'only an app module or the collections a feat shares name tabs')
})

test("a page's tabs declared as literals are refused, naming the handles to declare them by; its handles pass", () => {
  const views = 'apps/org/feats/project/client/api/views/index.ts'
  const literal = tabKeys(views, "const projectPage = page(projects, {\n  tabs: [{ id: 'overview', label: 'Overview' }, { id: 'budget', label: 'Budget' }],\n})\n")
  assert.equal(literal.length, 2)
  assert.match(literal[1], /views\/index\.ts:2: declares the tab budget as a literal; declare its page's tabs by their handles, `tabs\(\{ budget: 'Budget', … \}\)` in the feat's bindings, and list them, `tabs: \[<tabs>\.budget, …\]`/)
  assert.deepEqual(tabKeys(views, 'const projectPage = page(projects, {\n  tabs: [projectsTabs.overview, projectsTabs.budget],\n})\n'), [])
  assert.deepEqual(tabKeys('apps/org/feats/project/client/api/collections.ts', "export const projectsTabs = tabs({ overview: 'Overview', budget: 'Budget' })\n"), [])
})

// Immediate intent: an invoice's page, whose header draws Status, and an
// invoice-transaction graft extending it with Books, whose server serves
// void as invoice's own op and post as its own.
const intended = ({ owner = '', graft = '', status = '<Form action="send" submit="Mark sent" />', books = '<Form action="void" submit="Void" />\n<Form action="post" submit="Post" />' } = {}) => [
  {
    path: 'apps/org/feats/invoice/client/api/views/index.ts',
    text: `import { collection, lazy, page } from '@cella/org-ui'\nconst Status = lazy(() => import('../../components/Status.svelte'))\nexport const invoices = collection('invoices', {})\nconst invoicePage = page(invoices, { actions: Status${owner} })\n`,
  },
  { path: 'apps/org/feats/invoice/client/components/Status.svelte', text: component("  import { Form } from '@cella/org-ui'", status) },
  { path: 'apps/org/feats/invoice/client/components/Row.svelte', text: component("  import { Form } from '@cella/org-ui'", '<Form action="cancel" submit="Cancel" />') },
  { path: 'apps/org/feats/invoice/shared/models/evolve.ts', text: 'export function evolve() {}\n' },
  {
    path: 'apps/org/grafts/invoice-transaction/client/api/views/index.ts',
    text: `import { extend, lazy } from '@cella/org-ui'\nimport { invoices } from '@cella/org-invoice/bindings'\nconst Books = lazy(() => import('../../components/Books.svelte'))\nexport const extensions = [extend(invoices, { page: { blocks: [Books]${graft} } })]\n`,
  },
  { path: 'apps/org/grafts/invoice-transaction/client/components/Books.svelte', text: component("  import { Form } from '@cella/org-ui'", books) },
  {
    path: 'apps/org/grafts/invoice-transaction/server/api/index.ts',
    text: "export const slice = { collections: { invoices: { actions: {\n  void: plural('invoice:invoice:void', read, voided),\n  post: plural('invoice-transaction:entry:post', read, posted),\n} } } }\n",
  },
]

test("a form on a record's page whose write no page predicts is refused, naming the slice, the form and the evolve to predict it by", () => {
  const unpredicted = intents(intended({ books: '' }))
  assert.deepEqual(unpredicted, [
    "apps/org/feats/invoice/client/components/Status.svelte:5: invoice's form send on the invoices page posts a write no page predicts, so its result waits for the server; declare its page's `intends` by invoice's evolve (apps/org/feats/invoice/shared/models/evolve.ts), or mark the form `creates` where it makes a record no page shows before it stands",
  ])
  assert.deepEqual(intents(intended({ owner: ', intends: intended', books: '' })), [], 'its page predicts it')
  assert.deepEqual(intents(intended({ status: '<Form creates action="item" submit="Add item" />', books: '' })), [], 'a create predicts nothing')
  const drawn = intents(intended({ owner: '', status: "<script lang=\"ts\">\n  import Row from './Row.svelte'\n</script>\n<Row />", books: '' }))
  assert.match(drawn[0], /Row\.svelte:5: invoice's form cancel on the invoices page posts a write no page predicts/, 'a form a placed block draws is read too')
})

test("a graft's form is predicted by its extension's intends, or by its owner's page where it posts the owner's own command", () => {
  const graft = intents(intended({ owner: ', intends: intended' }))
  assert.equal(graft.length, 1, graft.join('\n'))
  assert.match(graft[0], /Books\.svelte:6: invoice-transaction's form post on the invoices page posts a write no page predicts, so its result waits for the server; declare its extension of the invoices page's `intends` by invoice-transaction's evolve \(apps\/org\/grafts\/invoice-transaction\/shared\/models\)/)
  assert.deepEqual(intents(intended({ owner: ', intends: intended', graft: ', intends: posted' })), [], "its extension predicts its own write")
  const ownerless = intents(intended({ status: '', books: '<Form action="void" submit="Void" />' }))
  assert.match(ownerless[0], /invoice-transaction's form void on the invoices page posts a write no page predicts/, "the owner's command, where the owner's page predicts nothing")
  assert.deepEqual(intents(intended({ owner: ', intends: intended', books: '<Form action="approve" submit="Approve" />' })), [], 'a write its server serves not is the owner\'s')
})

test("a verdict's form is marked `verdict` and needs no prediction; one unmarked, or marked and posting none, is refused", () => {
  const labels = {
    path: 'apps/org/feats/invoice/shared/models/commands.ts',
    text: "export const actions = {\n  'invoice:invoice:send': confluent({ power: 'send-invoice', atomic: false }),\n  'invoice:invoice:void': ordered({ power: 'void-invoice', atomic: true, verdict: true }),\n}\n",
  }
  const sources = (status, books = '') => [...intended({ status, books }), labels]
  assert.deepEqual(intents(sources('<Form verdict action="void" submit="Void" />')), [], 'a marked verdict predicts nothing, and its page declares no intends')
  assert.deepEqual(intents(sources('<Form action="void" submit="Void" />')), [
    "apps/org/feats/invoice/client/components/Status.svelte:5: invoice's form void on the invoices page posts a verdict, invoice's void, marked `verdict` on its label, which no page predicts; mark the form `verdict`, so its button is pending until the notary answers",
  ])
  assert.deepEqual(intents(sources('<Form verdict action="send" submit="Mark sent" />')), [
    "apps/org/feats/invoice/client/components/Status.svelte:5: invoice's form send on the invoices page is marked `verdict` and posts no verdict; take the mark off, or mark its command `verdict` on its label where its guard judges what the browser cannot see",
  ])
  assert.deepEqual(intents(sources('', '<Form verdict action="void" submit="Void" />')), [], "a graft's form posting the owner's verdict, which its server serves as the owner's own op")
  assert.match(intents(sources('', '<Form action="void" submit="Void" />'))[0], /Books\.svelte:5: invoice-transaction's form void on the invoices page posts a verdict, invoice's void/, "the owner's verdict, posted by a graft")
})

test('a slice pending in tools/intends.mjs is not yet held, and one whose forms all predict, or that draws none, is refused there', () => {
  assert.deepEqual(intents(intended({ owner: ', intends: intended' }), new Set(['invoice-transaction'])), [], 'its own write is held off while it is pending')
  assert.deepEqual(intents(intended({ owner: ', intends: intended', graft: ', intends: posted' }), new Set(['invoice-transaction'])), [
    'tools/intends.mjs: invoice-transaction is pending and every form it draws is predicted; take it out of pending, a list that only shrinks',
  ])
  assert.deepEqual(intents(intended({ owner: ', intends: intended', books: '' }), new Set(['invoice-transaction', 'motion-proposal'])), [
    "tools/intends.mjs: invoice-transaction is pending and draws no form on a record's page; take it out of pending, a list that only shrinks",
    "tools/intends.mjs: motion-proposal is pending and draws no form on a record's page; take it out of pending, a list that only shrinks",
  ])
})

test("a slice's hooks module exporting anything but a use* hook, a class or a type is refused by file and line; those pass", () => {
  const hook = 'apps/org/feats/invoice/core/ts/client/hooks/useIssue.ts'
  const refused = [
    ['export const lines = 3', /useIssue\.ts:1: exports lines from a hooks module; a slice's hooks export only their use\* hooks as values, and their state classes as types/],
    ['export function issue() {}', /exports issue from a hooks module/],
    ['export async function useLater() {}\nexport default useIssue', /useIssue\.ts:2: exports a default/],
    ["const kept = 1\nexport { kept, useIssue, type Kept }", /useIssue\.ts:2: exports kept from/],
    ["export * from './IssueState.svelte.ts'", /exports everything of another module/],
  ]
  for (const [text, reason] of refused) {
    const found = hooked(hook, text)
    assert.equal(found.length, 1, `${text}\n${found.join('\n')}`)
    assert.match(found[0], reason)
  }
  const passing = [
    "import { IssueState } from './IssueState.svelte.ts'",
    '// export const lines = 3, said in a comment',
    'export function useIssue(): IssueState {\n  return new IssueState()\n}',
    'export const useLines = () => 3',
    'export class IssueState {}',
    'export type Line = { key: number }\nexport interface Lines {}\nexport type { IssueState }',
  ].join('\n')
  assert.deepEqual(hooked(hook, passing), [])
  // The UI core's and core's libraries' hooks share helpers, and are not read.
  assert.deepEqual(hooked('apps/org/core/ui/ts/src/hooks/drafts.svelte.ts', 'export const kept = new Map()'), [])
  assert.deepEqual(hooked('apps/org/core/body/ts/src/hooks/dom.ts', 'export function caret() {}'), [])
})

test('a component importing a state class as a value, or a default or a namespace of a hooks module, is refused by file and line; its use* hook and a type pass', () => {
  const block = 'apps/org/feats/document/core/ts/client/components/Draft.svelte'
  const found = hooked(block, component([
    "  import { LazyState } from '../hooks/LazyState.svelte.ts'",
    "  import Issue from '../hooks/useIssue.ts'",
    "  import * as hooks from '../hooks/useQuote.ts'",
    "  import { useLazy, LazyState as Lazy } from '../hooks/useLazy.ts'",
  ].join('\n')))
  assert.equal(found.length, 4, found.join('\n'))
  assert.match(found[0], /Draft\.svelte:2: imports LazyState from a hooks module as a value; a component reaches a state class only through its use\* hook, and names it only as a type/)
  assert.match(found[1], /Draft\.svelte:3: imports Issue from/)
  assert.match(found[2], /Draft\.svelte:4: imports hooks from/)
  assert.match(found[3], /Draft\.svelte:5: imports LazyState from/)
  const passing = component([
    "  import { useLazy } from '../hooks/useLazy.ts'",
    "  import type { LazyState } from '../hooks/LazyState.svelte.ts'",
    "  import { useQuote, type QuoteState } from '../hooks/useQuote.ts'",
    "  import { Note } from '@cella/org-ui'",
  ].join('\n'))
  assert.deepEqual(hooked(block, passing), [])
  // A hook makes its state class, so the layer imports it as a value.
  assert.deepEqual(hooked('apps/org/feats/document/core/ts/client/hooks/useLazy.ts', "import { LazyState } from './LazyState.svelte.ts'\nexport function useLazy() {\n  return new LazyState()\n}"), [])
})

test("a state class's method is refused by file and line, an async, a private and a static one among them; a constructor, accessors and arrow fields pass", () => {
  const hook = 'apps/org/grafts/motion-proposal/ts/src/hooks/BallotState.svelte.ts'
  const text = [
    'export class BallotState {',
    '  order = $state<string[]>([])',
    '  constructor(first: () => string) {',
    '    if (first()) {',
    '      this.move(0, 1)',
    '    }',
    '  }',
    '  get top(): string | undefined {',
    '    return this.order[0]',
    '  }',
    '  set top(v: string | undefined) {}',
    '  move(from: number, to: number): void {',
    '    this.order.splice(to, 0, ...this.order.splice(from, 1))',
    '  }',
    '  async send() {}',
    '  #write<T>(t: T) {}',
    '  static of(order: string[]) {',
    '    return new BallotState(() => order[0])',
    '  }',
    '  drop = () => {',
    '    this.order = []',
    '  }',
    '  rows = $derived(',
    '    compute(this.order)',
    '  )',
    '  #send = async (write: string) => {}',
    '}',
  ].join('\n')
  const found = hooked(hook, text)
  assert.equal(found.length, 4, found.join('\n'))
  assert.match(found[0], /BallotState\.svelte\.ts:12: declares BallotState\.move as a method; a state class's methods are arrow fields, move = \(…\) => …, so a callback keeps its this/)
  assert.match(found[1], /:15: declares BallotState\.send as a method/)
  assert.match(found[2], /:16: declares BallotState\.#write as a method/)
  assert.match(found[3], /:17: declares BallotState\.of as a method/)
  // Outside a slice's hooks, a class is no state class.
  assert.deepEqual(hooked('apps/org/feats/motion/core/ts/shared/models/ballot.ts', 'export class Ballot {\n  move() {}\n}'), [])
})
