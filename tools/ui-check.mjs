// ui check: the client layers' rules, which the feat check runs over every
// package's sources.
//
// - Only the UI core (`<app>/core/libs/ui/ts`) holds CSS: no other `.svelte`
//   file has a <style> block or a style attribute, so no page or block
//   styles itself.
// - State lives in hooks: `$state` appears only in a state class under
//   `hooks/`, a `*.svelte.ts` file, which a `use*` hook puts in context.
// - Client code keeps no module-level mutable state: it would be shared by
//   every request the server renders. No top-level `let` or `var`, and no
//   top-level `const` holding an empty, mutable container (`new Map()`,
//   `[]`, `{}`), in a hook, an app, a component or a models module, the
//   shell's own lib past its server, or a component's `<script module>`.
// - The client layers import no server layer: no `.svelte` file and no
//   module under `app/`, `hooks/` or `components/`, or a laid-out
//   package's `client/`, imports a package's `api`, its `drivers`,
//   `handlers` or `interfaces`, its `server/`, `@cella/*-db` or `pg`.
// - Effects live in hooks too: `$effect` only in a hook's state class; a
//   component derives, attaches or handles an event instead. An effect
//   writes no `$state` field of its class, which a `$derived` holds
//   instead, or, where only the browser holds it, `onMount` or
//   `afterNavigate` sets; the check sees the writes in the effect's own
//   body, not those of a method it calls.
// - Focus keeps its ring: no rule in a stylesheet or a <style> block sets
//   `outline: none` without drawing `--focus` as its box-shadow, so
//   whatever the keyboard reaches shows where it is.
// - Svelte 5 and SvelteKit 3 only: none of the legacy forms below, which
//   still compile but are what code written from older knowledge reaches
//   for, and no `{@html}`, which would render text as markup.
// - Never native components: no `.svelte` file in the org app draws the
//   browser's own select, date or time field, checkbox, radio or file
//   field (`<select>`, an `<input>` of type date, datetime-local, month,
//   week, time, checkbox, radio or file); it composes the UI core's
//   Select, date, time and file Field and Checkbox, which are on-brand and
//   accessible in every browser alike. A file input carrying `hidden` is
//   allowed: the file picker keeps one inside, unseen, for the form to
//   post.
// - Money names its currency: a slice's money column, figure, property
//   or total (`kind: 'money'`) names `currency`, a tag drawing money
//   (`kind="money"`, `format="money"`, a `Sheet`) passes one, and
//   `money()` takes one: its record's or document's, or `base` by name
//   where it is base-only, so no amount of another currency reads as the
//   base.
// - No route loads or acts: no `+page.server.ts` or `+layout.server.ts`
//   under a package's `src/routes/`, and no `load` in a `+page.ts` or
//   `+layout.ts`; a page reads through queries and writes through forms,
//   and what stays on a route's server is a `+server.ts` endpoint.
// - A create form opens only in New's Dialog: no component imports a
//   create form a slice's app declares (`create:` in its `app/index.ts`),
//   so no page or block draws one inline, and the UI core draws a
//   collection's `creates` only inside its one Dialog. A form a block
//   draws on its own page that creates a record of another kind no tool
//   sees; review holds it.
// - No page draws a Save button: a `Form` whose `submit` starts with
//   Save is drawn only inside the shared `Dialog` or `ProposeInstead`;
//   a page's own Save is refused by name, wherever it is drawn.
// - A record's overview is laid out by its page's layout (`layouts`):
//   every block on it, its owner's or an extension's, the body alone
//   excepted, is a panel, drawing only `Panel`s at its top level; a
//   `panels` page shows a panel, and a `body` page declares its body.
// - Panels are one system (`panels`): a `Button`, or a `Form` drawing
//   its own button, inside a `Panel`'s body is refused, since its key
//   actions are its footer's (`actions`), a bare form's submit among
//   them by the form's id; the retired `Inlay` and `Widget` are refused
//   by name; an empty state is `Empty`, never a `Note` drawn `quiet`; a
//   list of totals is a `Table`'s `totals`, never a `Sheet` of one
//   unnamed column (`columns={['']}`).
// - A computed figure is no property (`figures`): a slice's `properties`
//   holding a `money` or `number` value is refused; it declares it in
//   `figures`, a `Stat` on the overview's Figures panel.
// - Every form shows its result at once (`intents`): a `Form` a slice
//   draws on a record's page posts a write the page predicts, by the
//   `intends` of the page it is drawn on, its own, or of the extension
//   drawing it, or, where it posts the owner's own command, of the
//   owner's page; a create, marked `creates`, predicts nothing, and a
//   verdict, marked `verdict` on its label and its form, nothing: a
//   verdict's form unmarked, or one marked posting none, is refused. A
//   slice tools/intends.mjs lists is not yet held, a list that only
//   shrinks.
// - No graft joins the editor to what it embeds (`plugs`): an `embed`
//   plug is a feat's own, on its own collection's page, and one in an
//   app's `extends`, a graft's or a root's extension of another's page,
//   is refused.
// - A tab is named by its handle (`tabKeys`): a page's tabs are its
//   owner's `tabs({ … })`, in its bindings, and a block or a scoped
//   collection names one by importing it, `<tabs>.<id>`; a `tab:` set to
//   a string and a page's tabs listed as `{ id, label }` literals are
//   refused, naming the string and the handle to name it by.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative, sep } from 'node:path'
import { pages, resolved } from './tabs.mjs'
import { code } from './layers.mjs'

const client = /(^|\/)(src\/(app|hooks|components|bindings)|client)\//
// Where module-level state would be shared the same way, but reached by
// no import rule of its own: a slice's own models, framework-free but
// still read for the life of the process, and the shell's lib, never
// its own `server/`, which legitimately keeps a pool or a cache for it.
const sharing = /(^|\/)src\/(app|hooks|components|models)\/|(^|\/)(client|shared)\/|(^|\/)shells\/web\/src\/lib\/(?!server\/)/
const server = /(^|\/)(server|api|drivers|handlers|interfaces)(\/|\.ts$|$)/

// Legacy forms and what replaces each: in a component's markup, in its
// scripts, and in any source.
const markup = [
  [/\son:[a-z]+[=\s>|]/, 'on:event', 'an onevent attribute'],
  [/<slot[\s/>]/, '<slot>', 'a snippet and {@render}'],
  [/\suse:[\w$]/, 'use:action', '{@attach}, or fromAction over a legacy action'],
  [/\{@const\s/, '{@const}', 'a declaration tag, {const x = $derived(…)}'],
  [/\{@html\s/, '{@html}', 'text, which Svelte escapes'],
  [/\$\$(props|restProps|slots)\b/, '$$props', '$props()'],
]
const scripts = [
  [/^\s*export\s+let\s/m, 'export let', '$props()'],
  [/^\s*\$:/m, '$:', '$derived'],
  [/\bcreateEventDispatcher\b/, 'createEventDispatcher', 'a callback prop'],
]
const anywhere = [
  [/(?<![.\w$])(setContext|getContext|hasContext)\s*\(|import\s*\{[^}]*\b(setContext|getContext|hasContext)\b[^}]*\}\s*from\s*['"]svelte['"]/, 'setContext, getContext or hasContext', 'createContext in a hook'],
  [/['"]svelte\/store['"]/, 'svelte/store', "$state in a hook's state class"],
  [/['"]\$app\/stores['"]/, '$app/stores', '$app/state'],
  [/['"]\$lib[/'"]/, '$lib', '#lib with the file extension'],
  [/['"]\$env\//, '$env', '$app/env, declared in src/env.ts'],
  [/\binvalidateAll\b/, 'invalidateAll', 'refreshAll'],
]

const legacy = (path, text) => {
  const out = []
  const found = (rules, source) => {
    for (const [re, form, instead] of rules) {
      if (re.test(source)) {
        out.push(`${path}: uses ${form}; use ${instead}`)
      }
    }
  }
  if (path.endsWith('.svelte')) {
    found(markup, text.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, ''))
    found(scripts, [...text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n'))
  } else if (/\.svelte\.ts$/.test(path)) {
    found(scripts, text)
  }
  found(anywhere, text)
  return out
}

// The `$state` fields of a state class that an `$effect` writes in its own
// body, its teardown with it: `this.x = …`, `this.#x ??= …`, `this.x++`.
const effected = (text) => {
  const fields = new Set([...text.matchAll(/^\s*(#?[\w$]+)\s*(?::[^=\n]+)?=\s*\$state(?:\.raw)?\s*[(<]/gm)].map((m) => m[1]))
  const written = new Set()
  for (const m of text.matchAll(/\$effect(?:\.pre)?\s*\(/g)) {
    let depth = 1
    let end = m.index + m[0].length
    for (; end < text.length && depth > 0; end++) {
      depth += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0
    }
    const body = text.slice(m.index + m[0].length, end)
    const writes = [...body.matchAll(/\bthis\.(#?[\w$]+)\s*(?:(?:[-+*/%&|^]|\*\*|<<|>>>?|&&|\|\||\?\?)?=(?!=)|\+\+|--)/g), ...body.matchAll(/(?:\+\+|--)\s*this\.(#?[\w$]+)/g)]
    for (const [, name] of writes) {
      if (fields.has(name)) {
        written.add(name)
      }
    }
  }
  return [...written]
}

const imports = (text) => [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1])

const style = (text) => {
  const markup = text.replace(/<script[\s\S]*?<\/script>/g, '')
  return /<style[\s>]/.test(markup) || /\sstyle\s*=/.test(markup) || /\sstyle:[\w-]+/.test(markup)
}

// The selectors of a stylesheet's rules, or a component's <style> blocks',
// that set `outline: none` and draw no ring: each innermost block, past
// comments.
const ringless = (path, text) => {
  const css = path.endsWith('.css') ? text : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /(^|[;{\s])outline\s*:\s*(none|0)\s*(!important\s*)?(;|$)/.test(body) && !/box-shadow\s*:[^;]*var\(--focus\)/.test(body))
    .map(([, selector]) => selector.trim().replace(/\s+/g, ' '))
}

// The brace depth at each position of `text`, so a match's own depth
// says whether it sits at the top level, whatever it is indented.
// Braces alone, never parens or brackets: a statement sits only inside
// a block's `{…}`, and counting the others too would be thrown off by
// one inside a regular expression or a type. A pattern whose own brace
// count is uneven, as one matching `{power: …}` in a wording, throws
// this off too, the same blind spot `effected` already carries for
// its parens; no file today pairs one with a declaration behind it.
const depths = (text) => {
  const out = new Array(text.length)
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    out[i] = depth
    const c = text[i]
    if (c === '{') {
      depth++
    } else if (c === '}') {
      depth--
    }
  }
  return out
}

// A `let` or `var`, or a `const` holding an empty, mutable container
// (`new Map()`, `new Set()`, `[]`, `{}`): shared by every request a
// server renders once it sits at a module's top level, however deep
// the line itself is indented.
const declares = /^\s*(export\s+)?(let|var)\s|^\s*(export\s+)?const\s+[\w$]+\s*(?::[^=\n]+)?=\s*(new\s+(Map|Set|WeakMap|WeakSet)\s*\(\s*\)|\[\s*\]|\{\s*\})(?![\w$(])/gm

export const mutable = (path, text) => {
  const scope = path.endsWith('.svelte') ? text.match(/<script[^>]*\smodule[^>]*>([\s\S]*?)<\/script>/)?.[1] : text
  if (!scope) {
    return false
  }
  const depth = depths(scope)
  return [...scope.matchAll(declares)].some((m) => depth[m.index] === 0)
}

// A shell's collection page renders the UI core's one Collection and
// nothing beside it: what a collection shows is configured on it, never a
// page's own markup. The tags its markup opens, past control blocks; the
// boundary its content sits in, with the UI core's Skeleton and Failed in
// its snippets, is the page's frame, as on an item's page.
const collectionPage = /(^|\/)shells\/web\/src\/routes\/\[collection\]\/\+page\.svelte$/
// A shell's item page renders the UI core's one Detail, and in it only
// the blocks its slices declare (`b.block`) and, in a tab listing a
// collection scoped to the record, the one Collection: no page frames a
// record itself.
const itemPage = /(^|\/)shells\/web\/src\/routes\/\[collection\]\/\[id\]\/\+page\.svelte$/
// The boundary a page's queries are awaited in, and what it draws while
// they load and when one throws.
const bounded = new Set(['svelte:boundary', 'Skeleton', 'Failed'])
const tags = (text) =>
  [...text.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<([A-Za-z][\w.:-]*)/g)].map((m) => m[1])

// The browser's own controls, which the UI core's replace: in an org
// app's markup, past its scripts, styles and comments.
const org = /^apps\/org\//
const natives = [[/<select[\s>/]/, 'a native <select>', "the UI core's Select"]]
// An `<input>`'s types that are the browser's own controls; a file input
// may be drawn `hidden`, as the file picker's own.
const inputs = [
  [/^(date|datetime-local|month|week)$/, 'a native date input', "the UI core's Field of type date"],
  [/^time$/, 'a native time input', "the UI core's Field of type time"],
  [/^(checkbox|radio)$/, 'a native checkbox or radio', "the UI core's Checkbox, or a button group"],
  [/^file$/, 'a native file input', "the UI core's Field of type file", 'hidden'],
]

// A slice: outside the kit (`ui`, `core/libs/ui/ts`) and outside a shell's
// own root, `apps/<app>/core/shells/<shell>/`, the node's root a
// shell alone imports a slice's app from. A path `kitBound` lists is a
// slice a stream has not yet moved to the kit; the rules below do not
// yet refuse it, and the list shrinks as each stream lands, never
// grows (the operator, 19 Nov: a slice draws only components with no
// exemption, but the streams that make it so land one at a time).
const shellRoot = /^apps\/[^/]+\/core\/shells\/[^/]+\//
const kitBound = new Set([
  // empty: every slice now draws only the kit's components; a path
  // is added here only with the stream that clears it named beside it.
])
const isSlice = (path, ui) => !ui && !shellRoot.test(path) && !kitBound.has(path)

// The tag names the native-component, the datalist and the legacy-form
// checks above already name for every occurrence, so the general rule
// below never refuses the same element twice: a `<select>` is always
// one of the native check's (`natives`), a `<datalist>` always the
// datalist check's, and a `<slot>` always the legacy-form check's. An
// `<input>` and an `<option>` are not in this set: the native check
// names only some of an input's types (`nativeInput`, below), and
// nothing names a bare `<option>` at all, so the general rule below
// judges each occurrence of those two instead.
const alreadyNative = new Set(['select', 'datalist', 'slot'])

// Whether a `<input …>` tag, read whole, is one the native-component
// check above already names (one of `inputs`'): every type in it but a
// hidden file input, which the check itself leaves unnamed, since the
// file picker keeps one inside, unseen, for the form to post; a slice
// drawing one of its own, not through the kit's FilePicker, is the
// general rule's to refuse like any other type. Every other type is the
// general rule's too: a plain text or number (Field's own default where
// none is given), an email, search, password, url, tel, color or range,
// and a `type="hidden"` value, which the kit's own Hidden draws, same as
// every other value a slice posts with its form.
function nativeInput(tag) {
  const type = tag.match(/\stype\s*=\s*["']?([\w-]+)/)?.[1]?.toLowerCase() ?? ''
  const hidden = /\shidden(?=[\s/>=])/.test(tag)
  return inputs.some((rule) => rule[0].test(type) && !(rule[3] === 'hidden' && hidden))
}

// What covers a raw element the generic message does not already name:
// an `<input>`, the kit's own Field, or its Hidden for a hidden value; a
// bare `<option>`, Select's own, which takes its options as data, never
// an element.
const covers = {
  input: "the UI core's Field, or its Hidden for a hidden value",
  option: "the UI core's Select, which takes its options as data, never an <option>",
}

// The 1-based line a position in `text` falls on.
const lineAt = (text, at) => text.slice(0, at).split('\n').length

// `markupOf`, its script, style and comment blocks blanked rather than
// cut, so a position found in what is left still lands on its own
// line in the file the refusal names.
const blank = (s) => s.replace(/[^\n]/g, ' ')
const linedMarkup = (text) => text.replace(/<script[\s\S]*?<\/script>/g, blank).replace(/<style[\s\S]*?<\/style>/g, blank).replace(/<!--[\s\S]*?-->/g, blank)

// A native <datalist>, anywhere in the tree: the UI core's own Field drew
// one for a free-text choice until its own combobox replaced it (the
// library plan, 19 Nov); nothing is kept now, the set empty but in place
// for the next one the rule would otherwise need to grow back.
const datalistKept = new Set()

// Each `<input>` tag drawn, read whole past a `>` in a `{…}` expression or
// a quoted value, as an arrow's, its expressions emptied to `{}`, with the
// index it starts at in `drawn`, to find the same tag again in another
// reading of the same markup.
function inputTags(drawn) {
  const out = []
  for (const m of drawn.matchAll(/<input\b/g)) {
    let tag = ''
    let depth = 0
    let quote = null
    for (let i = m.index; i < drawn.length; i++) {
      const c = drawn[i]
      if (depth > 0) {
        depth += c === '{' ? 1 : c === '}' ? -1 : 0
        tag += depth === 0 ? '}' : ''
        continue
      }
      if (quote) {
        quote = c === quote ? null : quote
      } else if (c === '"' || c === "'") {
        quote = c
      } else if (c === '{') {
        depth = 1
      }
      tag += c
      if (!quote && c === '>') {
        break
      }
    }
    out.push({ tag, index: m.index })
  }
  return out
}
const markupOf = (text) => text.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '')

// A route's server load or actions, and a universal load.
const routed = /(^|\/)src\/routes\/(.*\/)?\+(page|layout)(\.server)?\.ts$/
const loads = /^\s*export\s+(const|let|var|(async\s+)?function)\s+load\b|^\s*export\s*\{[^}]*\bload\b[^}]*\}/m

// Whether a `tone={…}` expression still holds a string literal once a
// literal used only to compare (`x === 'a'`), to index a map
// (`tones['a']`, `tones?.['a']`) or to pass a call its own arguments
// (`toneOf(x, 'a')`) is read out of it first, since each still reads
// the tone from elsewhere, a map's, a call's or a comparison's, never
// a grouping or an array literal standing for itself: a `[…]` or a
// `(…)` is stripped only where it indexes or calls what sits right
// before it, an identifier, a `]`, a `)`, or, for an index, `?.`. What
// is left, as a ternary's own branch (`cond ? 'accent' : undefined`),
// the bare expression itself, quoted, or a backtick template that
// holds no `${…}` of its own, is the literal the quoted form already
// refuses.
const stripNested = (text, pattern) => {
  let prev
  do {
    prev = text
    text = text.replace(pattern, '$1')
  } while (text !== prev)
  return text
}
const literalTone = (expr) => {
  const stripped = stripNested(
    stripNested(
      expr
        .replace(/[=!]==?\s*(["'])[^"']*\1/g, '')
        .replace(/(["'])[^"']*\1\s*[=!]==?/g, ''),
      /([\w$\])]|\?\.)\s*\[[^[\]]*\]/g,
    ),
    /([\w$\])])\s*\([^()]*\)/g,
  )
  return /(["'])[^"']*\1/.test(stripped) || (stripped.match(/`[^`]*`/g) ?? []).some((t) => !t.includes('${'))
}

// A write answers with immediate intent (architecture's immediate
// intent): nothing holds the UI while a write waits, and its pending
// state shows only past 100 ms, which the kit's `pending` attachment
// paces. So no element anywhere is `disabled` or `inert` by a write's
// waiting state, and none sets `aria-busy` by it directly, the moment
// the write leaves; and a slice writes only through the kit's write
// path, `Form` and `useWrites`, never by a request of its own. A waiting
// state is read by its name, `pending`, `busy`, `saving`, `posting`,
// `sending`, `submitting`, `proposing` or `writing`: a flag named
// otherwise is not seen.
const waiting = /\b(pending|busy|saving|posting|sending|submitting|proposing|writing)\b/
const sliceSource = /^apps\/[^/]+\/(feats|grafts|plugins|core\/feats|core\/grafts)\//
export function holding(path, text) {
  const out = []
  if (path.endsWith('.svelte')) {
    const lined = linedMarkup(text)
    for (const m of lined.matchAll(/\s(disabled|inert|aria-busy)=\{/g)) {
      const open = m.index + m[0].length - 1
      const inner = lined.slice(open + 1, ending(lined, open, '}')).trim()
      if (!waiting.test(inner)) {
        continue
      }
      const at = `${path}:${lineAt(lined, m.index + 1)}`
      out.push(
        m[1] === 'aria-busy'
          ? `${at}: sets aria-busy={${inner}} the moment its write leaves; a write is pending only past 100 ms: attach the kit's pending(${inner})`
          : `${at}: holds the UI by ${m[1]}={${inner}} while a write waits; nothing blocks: the write shows its intent at once through the kit's write path`,
      )
    }
  }
  if (sliceSource.test(path) && (path.endsWith('.svelte') || client.test(path))) {
    for (const m of text.matchAll(/\b(fetch|sendBeacon)\s*\(|\bXMLHttpRequest\b/g)) {
      out.push(`${path}:${lineAt(text, m.index)}: requests by ${m[1] ?? 'XMLHttpRequest'} outside the kit; a slice reads through its queries and writes through the kit's write path, @cella/org-ui's Form or useWrites`)
    }
  }
  return out
}

// A write to a row the page draws answers with immediate intent too
// (architecture's immediate intent): a board's drop is drawn at once in
// the column it entered, through the card's own intent. So no slice or
// kit component sends a write to a record of its page, a `send` naming
// its item and no other collection, by a bare `writes.send`: one whose
// answer, as a statement, nothing reads but the shell's outcome
// (`writes.shown`), so the row shows nothing until the server answers and
// a refusal only snaps it back. A `send` handed to `intend` or to a
// caller, or whose answer is read, is not bare; `WriteState` itself
// defines it. A call spread over a name other than `writes` is not seen.
const kitSource = /^apps\/[^/]+\/core\/libs\/ui\/ts\/src\//
const bare = /^[ \t]*(?:await\s+)?(?:(?:this\.#?)?writes\.shown\(\s*)?(?:this\.#?)?writes\.send\(/gm
// A call's arguments, split at its own commas.
const argumentsOf = (inner) => {
  const out = []
  let depth = 0
  let from = 0
  let quote = null
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i]
    if (quote) {
      quote = c === quote && inner[i - 1] !== '\\' ? null : quote
    } else if (c === '"' || c === "'" || c === '`') {
      quote = c
    } else if ('([{'.includes(c)) {
      depth++
    } else if (')]}'.includes(c)) {
      depth--
    } else if (c === ',' && depth === 0) {
      out.push(inner.slice(from, i).trim())
      from = i + 1
    }
  }
  const last = inner.slice(from).trim()
  return last ? [...out, last] : out
}
export function unread(path, text) {
  if (!(sliceSource.test(path) || kitSource.test(path)) || /(^|\/)_tests\//.test(path) || path.endsWith('/WriteState.svelte.ts')) {
    return []
  }
  if (!(path.endsWith('.svelte') || path.endsWith('.ts'))) {
    return []
  }
  const plain = uncommented(text)
  const out = []
  for (const m of plain.matchAll(bare)) {
    const open = m.index + m[0].length - 1
    const args = argumentsOf(plain.slice(open + 1, closing(plain, open)))
    const [write, , id, collection] = args
    if (!id || id === 'undefined' || (collection && collection !== 'undefined')) {
      continue
    }
    out.push(
      `${path}:${lineAt(plain, m.index + m[0].length - m[0].trimStart().length)}: sends a write no element draws, ${write} to a row of its page by a bare writes.send, its answer read by nothing but the shell's outcome, so the row shows nothing until the server answers; post it through the row's intend (WriteState's intend, as a board's drop does by useMoves), drawn at once and returned with its reason if refused`,
    )
  }
  return out
}

// A slice's hooks layer (architecture.md, "Hooks"): its modules export
// only `use*` hooks as values, and the state classes those hooks make,
// which a module outside the layer names only as types; a class in it
// declares no method but its constructor and accessors, each other an
// arrow field, so a component hands one on as a callback and it keeps
// its `this`. The UI core's and core's libraries' hooks share helpers
// too, and are not read. A method whose return type holds a brace is
// not seen.
const hookModule = /\/hooks\/[^/]+\.ts$/
const hookName = /^use[A-Z\d]/
const uncommented = (text) => text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:'"`\w\\])(\/\/[^\n]*)/g, (_, lead, rest) => lead + blank(rest))
const closing = (text, open) => {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    depth += text[i] === '(' ? 1 : text[i] === ')' ? -1 : 0
    if (depth === 0) {
      return i
    }
  }
  return text.length
}
export function hooked(path, text) {
  if (!sliceSource.test(path)) {
    return []
  }
  const out = []
  const source = uncommented(text)
  const at = (i) => `${path}:${lineAt(source, i)}`
  const layer = hookModule.test(path)
  if (layer) {
    const exported = (i, name) => out.push(`${at(i)}: exports ${name} from a hooks module; a slice's hooks export only their use* hooks as values, and their state classes as types`)
    for (const m of source.matchAll(/^[ \t]*export\s+(default\b|\*|\{[^}]*\}|(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(function\*?|class|const|let|var|enum|type|interface|namespace)\s+([\w$]+))/gm)) {
      const [, clause, kind, name] = m
      if (clause === 'default' || clause === '*') {
        exported(m.index, clause === '*' ? 'everything of another module' : 'a default')
      } else if (clause.startsWith('{')) {
        for (const item of clause.slice(1, -1).split(',').map((s) => s.trim()).filter((s) => s && !s.startsWith('type '))) {
          const as = item.split(/\s+as\s+/).pop()
          if (!hookName.test(as)) {
            exported(m.index, as)
          }
        }
      } else if (!['class', 'type', 'interface'].includes(kind) && !(['function', 'const'].includes(kind) && hookName.test(name))) {
        exported(m.index, name)
      }
    }
    const depth = depths(source)
    for (const c of source.matchAll(/\bclass\s+([\w$]+)[^{]*\{/g)) {
      const open = c.index + c[0].length - 1
      const inner = depth[open] + 1
      let end = open + 1
      while (end < source.length && !(source[end] === '}' && depth[end] === inner)) {
        end++
      }
      for (const m of source.slice(0, end).matchAll(/^[ \t]*(?:(?:static|private|protected|public|readonly|override|async)\s+)*(?:\*\s*)?(#?[\w$]+)\s*(?:<[^>\n]*>)?\s*\(/gm)) {
        const paren = m.index + m[0].length - 1
        if (m.index <= open || depth[paren] !== inner || ['constructor', 'get', 'set'].includes(m[1])) {
          continue
        }
        if (!/^\s*(:[^={;]*)?\{/.test(source.slice(closing(source, paren) + 1))) {
          continue
        }
        out.push(`${at(paren)}: declares ${c[1]}.${m[1]} as a method; a state class's methods are arrow fields, ${m[1]} = (…) => …, so a callback keeps its this`)
      }
    }
  }
  for (const m of source.matchAll(/^[ \t]*import\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    const [, typed, clause, spec] = m
    if (typed || !/^\.\.?\//.test(spec) || !/(^|\/)hooks\//.test(spec) || (layer && spec.startsWith('./'))) {
      continue
    }
    const whole = clause.replace(/\{[^}]*\}/, '').replace(/,/g, ' ').trim()
    const named = (clause.match(/\{([^}]*)\}/)?.[1] ?? '').split(',').map((s) => s.trim()).filter((s) => s && !s.startsWith('type ')).map((s) => s.split(/\s+as\s+/)[0])
    const refused = [...(whole ? [whole.replace(/^\*\s+as\s+/, '')] : []), ...named.filter((name) => !hookName.test(name))]
    for (const name of refused) {
      out.push(`${at(m.index + m[0].indexOf(name))}: imports ${name} from a hooks module as a value; a component reaches a state class only through its use* hook, and names it only as a type`)
    }
  }
  return out
}

// The problems of one source file. `path` is relative to the repository;
// `ui` says whether it sits in the UI core.
export function problems(path, text, ui) {
  const out = []
  const svelte = path.endsWith('.svelte')
  const layer = svelte || client.test(path)
  if (svelte && !ui && style(text)) {
    out.push(`${path}: styles itself; only the UI core holds CSS, so compose its components`)
  }
  if (/\$state(\.raw)?\s*[(<]/.test(text) && !(path.endsWith('.svelte.ts') && /(^|\/)hooks\//.test(path))) {
    out.push(`${path}: holds $state; state lives in a hook's state class, hooks/*.svelte.ts`)
  }
  if (/\b(localStorage|sessionStorage|indexedDB)\b/.test(text) && !(path.endsWith('.svelte.ts') && /(^|\/)hooks\//.test(path))) {
    out.push(`${path}: reaches browser storage; a viewer's preference is kept by a hook's state class, behind try and catch`)
  }
  if (/\$effect(\.pre)?\s*\(/.test(text) && !(path.endsWith('.svelte.ts') && /(^|\/)hooks\//.test(path))) {
    out.push(`${path}: runs an $effect; an effect lives in a hook's state class, and a component derives, attaches or handles an event`)
  }
  for (const field of effected(text)) {
    out.push(`${path}: writes the $state field ${field} in an $effect; derive it with $derived, or set what only the browser holds in onMount or afterNavigate`)
  }
  out.push(...legacy(path, text))
  out.push(...holding(path, text))
  out.push(...unread(path, text))
  const route = path.match(routed)
  if (route && route[4]) {
    out.push(`${path}: is a route's server load or actions; read through a query and write through a form in src/lib/remote, redirect in the server hook, or serve a +server.ts endpoint`)
  } else if (route && loads.test(text)) {
    out.push(`${path}: exports a load; read through a query in src/lib/remote, awaited under a boundary`)
  }
  if (svelte && org.test(path)) {
    const drawn = markupOf(text)
    const found = new Set(natives.filter(([re]) => re.test(drawn)))
    for (const { tag } of inputTags(drawn)) {
      const type = tag.match(/\stype\s*=\s*["']?([\w-]+)/)?.[1]?.toLowerCase() ?? ''
      const hidden = /\shidden(?=[\s/>=])/.test(tag)
      for (const rule of inputs) {
        if (rule[0].test(type) && !(rule[3] === 'hidden' && hidden)) {
          found.add(rule)
        }
      }
    }
    for (const [, what, instead] of [...natives, ...inputs].filter((r) => found.has(r))) {
      out.push(`${path}: draws ${what}; never native components: compose ${instead}`)
    }
  }
  for (const selector of ringless(path, text)) {
    out.push(`${path}: ${selector} sets outline: none and draws no ring; draw box-shadow: var(--focus) with it, or leave focus to :focus-visible`)
  }
  // An up or down arrow or caret on a control that moves something is a reorder
  // button, which dragging replaces.
  for (const spec of imports(text)) {
    if (/^phosphor-svelte\/lib\/(Arrow(Fat|Line)?|Caret)(Up|Down)$/.test(spec) && /move/i.test(text.replace(/<script[\s\S]*?<\/script>/g, ''))) {
      out.push(`${path}: reorders with ${spec.split('/').pop()} buttons; items reorder by dragging, with the UI core's sortable`)
    }
  }
  // A menu floated by hand, absolutely positioned over a stacking order,
  // is clipped by whatever scrolls around it; the UI core's Popover puts
  // it in the top layer. A layer drawn under its own element's content,
  // at a z-index below zero, as a button's cell, floats over nothing.
  if (svelte && !path.endsWith('/Popover.svelte')) {
    for (const [, body] of text.replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/\{([^{}]*)\}/g)) {
      if (/position:\s*absolute/.test(body) && /z-index:\s*[^-\s]/.test(body)) {
        out.push(`${path}: floats its own layer with position: absolute and z-index; open it in the UI core's Popover`)
        break
      }
    }
  }
  if (collectionPage.test(path)) {
    for (const tag of new Set(tags(text).filter((t) => t !== 'Collection' && !bounded.has(t)))) {
      out.push(`${path}: renders <${tag}> beside the Collection; configure the collection's view instead`)
    }
  }
  if (itemPage.test(path)) {
    const drawn = tags(text)
    if (!drawn.includes('Detail')) {
      out.push(`${path}: draws no <Detail>; every record opens on the UI core's one record page`)
    }
    // Core's embed socket wraps it and draws nothing of its own.
    for (const tag of new Set(drawn.filter((t) => t !== 'Detail' && t !== 'Collection' && t !== 'EmbedSocket' && !t.includes('.') && !bounded.has(t)))) {
      out.push(`${path}: renders <${tag}> beside the Detail; a record's page is the Detail and its slices' blocks`)
    }
  }
  if ((layer || sharing.test(path)) && mutable(path, text)) {
    out.push(`${path}: keeps module-level mutable state, which every request the server renders would share`)
  }
  if (layer) {
    for (const spec of imports(text)) {
      const relative = spec.startsWith('.')
      // A laid-out client's own api, its plugs and views, is no server's.
      const own = relative && /(^|\/)client\//.test(normalize(join(dirname(path), spec)).split(sep).join('/'))
      if ((relative && !own && server.test(spec)) || (!relative && (/\/api$/.test(spec) || /^@cella\/plugin\/[\w-]+\/server$/.test(spec) || /^@cella\/[\w-]+-db$/.test(spec) || spec === 'pg'))) {
        out.push(`${path}: imports ${spec}, a server layer, from a client layer`)
      }
    }
  }
  // A slice draws only the kit's components: no element of its own,
  // past what the checks above already name, and no class=, which
  // only the kit's own components style.
  if (svelte && isSlice(path, ui)) {
    const lined = linedMarkup(text)
    const named = new Set()
    const inputsAt = new Map(inputTags(lined).map(({ tag, index }) => [index, tag]))
    for (const m of lined.matchAll(/<([A-Za-z][\w.:-]*)/g)) {
      const name = m[1]
      if (!/^[a-z]/.test(name) || name.includes('.') || name.startsWith('svelte') || alreadyNative.has(name) || named.has(name)) {
        continue
      }
      // An `<input>` whose type the native check already names
      // (`nativeInput`, above) is its to refuse, not this rule's;
      // every other type (email, a hidden value, a bare text or
      // number, …) is a raw element here.
      if (name === 'input' && nativeInput(inputsAt.get(m.index) ?? '')) {
        continue
      }
      // An `<option>` nested in a native `<select>` is that `<select>`'s
      // to refuse, already named once; a bare `<option>` drawn on its
      // own, with no enclosing `<select>`, is a raw element here.
      if (name === 'option' && enclosedIn(lined, m.index, 'select')) {
        continue
      }
      named.add(name)
      out.push(`${path}:${lineAt(lined, m.index)}: draws <${name}>, a raw element; a slice draws only the kit's components${covers[name] ? `: compose ${covers[name]}` : ', composed from @cella/org-ui'}`)
    }
    const classed = lined.match(/\sclass\s*=\s*["{]|\sclass:[\w$-]+/)
    if (classed) {
      out.push(`${path}:${lineAt(lined, classed.index)}: draws a class=; a slice styles nothing, only the kit's own components do`)
    }
  }
  // A native <datalist>, anywhere in the tree but where `datalistKept`
  // still allows one.
  if (svelte && !datalistKept.has(path)) {
    const lined = linedMarkup(text)
    for (const m of lined.matchAll(/<datalist[\s>]/g)) {
      out.push(`${path}:${lineAt(lined, m.index)}: draws a native <datalist>; never native components: compose the kit's combobox`)
    }
  }
  // A tone is read from its feat's models/ map, never written as a
  // literal in a slice's markup, quoted on the tag itself or inside an
  // expression (a ternary's branch, as `tone={cond ? 'accent' : x}`);
  // Form's and Button's own tone, a design choice and not a status's,
  // is excepted.
  if (svelte && isSlice(path, ui)) {
    const lined = linedMarkup(text)
    for (const m of lined.matchAll(/<([A-Za-z][\w.:-]*)/g)) {
      if (m[1] === 'Form' || m[1] === 'Button') {
        continue
      }
      const end = ending(lined, m.index, '>')
      const tag = lined.slice(m.index, end + 1)
      const quoted = tag.match(/\stone\s*=\s*(["'])([^"']*)\1/)
      if (quoted) {
        out.push(`${path}:${lineAt(lined, m.index)}: draws tone="${quoted[2]}" on <${m[1]}>; a tone comes from its feat's models/ map, never a literal`)
        continue
      }
      const expr = tag.match(/\stone\s*=\s*\{/)
      if (expr) {
        const open = m.index + expr.index + expr[0].length - 1
        const close = ending(lined, open, '}')
        const inner = lined.slice(open + 1, close)
        if (literalTone(inner)) {
          out.push(`${path}:${lineAt(lined, m.index)}: draws tone={${inner.trim()}} on <${m[1]}>; a tone comes from its feat's models/ map, never a literal`)
        }
      }
    }
  }
  // phosphor-svelte and Intl are the kit's: an icon or a format drawn
  // outside it.
  if (!ui) {
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"](phosphor-svelte(?:\/[^'"]+)?)['"]/g)) {
      out.push(`${path}:${lineAt(text, m.index)}: imports ${m[1]}; icons are the kit's: compose @cella/org-ui's Icon`)
    }
    for (const m of text.matchAll(/\bIntl\b/g)) {
      out.push(`${path}:${lineAt(text, m.index)}: uses Intl; formats are the kit's: read its models/format.ts instead`)
    }
  }
  return out
}

// The create forms the slices' apps and their shared collections
// (`client/api/collections.ts`) declare, by the file each is, and the
// app that declares it: `create: Name`, `Name` imported from a component,
// or fetched from one through `lazy`.
const declared = (sources) => {
  const out = new Map()
  for (const { path, text } of sources) {
    if (!/(^|\/)((src\/app|client\/api\/views)\/index|client\/api\/collections)\.ts$/.test(path)) {
      continue
    }
    const from = new Map([...text.matchAll(/^(?:import\s+([\w$]+)\s+from\s+|const\s+([\w$]+)\s*=\s*lazy\(\(\)\s*=>\s*import\()['"](\.[^'"]+\.svelte)['"]/gm)].map((m) => [m[1] ?? m[2], m[3]]))
    for (const [, name] of text.matchAll(/\bcreate:\s*([\w$]+)/g)) {
      if (from.has(name)) {
        out.set(normalize(join(dirname(path), from.get(name))), path)
      }
    }
  }
  return out
}

// Whether `{#each creates` at `at` sits inside a `<Dialog>` of the markup.
const inDialog = (markup, at) => {
  const before = markup.slice(0, at)
  return (before.match(/<Dialog[\s>]/g) ?? []).length > (before.match(/<\/Dialog>/g) ?? []).length
}

// Whether `at` sits inside an unclosed `<tag>` of the markup; a
// self-closing `<tag … />` opens nothing.
const enclosedIn = (markup, at, tag) => {
  const before = markup.slice(0, at)
  const opens = [...before.matchAll(new RegExp(`<${tag}\\b[^>]*?(/?)>`, 'g'))].filter((m) => m[1] !== '/').length
  const closes = (before.match(new RegExp(`</${tag}>`, 'g')) ?? []).length
  return opens > closes
}

// A `Form` whose `submit` starts with Save, drawn anywhere but inside
// the shared `Dialog` or `ProposeInstead`: a page holds no Save button,
// only a modal confirms. A declared create form is exempt throughout
// its file: `inlineCreates` already refuses it drawn anywhere but in
// the Dialog behind New, wherever its own confirming button is named.
// `sources` are every file's `{ path, text }`.
export function pageSaves(sources) {
  const out = []
  const forms = declared(sources)
  for (const { path, text } of sources) {
    if (!path.endsWith('.svelte') || forms.has(path)) {
      continue
    }
    const markup = text.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '')
    for (const m of markup.matchAll(/<Form\b[^>]*\bsubmit\s*=\s*(["'])(Save[^"']*)\1/g)) {
      if (!enclosedIn(markup, m.index, 'Dialog') && !enclosedIn(markup, m.index, 'ProposeInstead')) {
        out.push(`${path}: draws a Form submitting "${m[2]}" on a page; a page holds no Save button, only a modal confirms`)
      }
    }
  }
  return out
}

// A create form drawn anywhere but in New's Dialog: a component importing
// one a slice's app declares, and a UI core component drawing a
// collection's `creates` outside its Dialog. `sources` are every file's
// `{ path, text }`, paths relative to the repository; `ui` says whether a
// path sits in the UI core.
export function inlineCreates(sources, ui = (path) => /(^|\/)core\/libs\/ui\/ts\//.test(path)) {
  const out = []
  const forms = declared(sources)
  for (const { path, text } of sources) {
    if (!path.endsWith('.svelte')) {
      continue
    }
    for (const spec of imports(text)) {
      const file = spec.startsWith('.') && normalize(join(dirname(path), spec))
      if (file && forms.has(file)) {
        out.push(`${path}: draws ${file.split('/').pop()}, the create form ${forms.get(file)} declares, inline; a create form opens only in the Dialog behind New`)
      }
    }
    if (ui(path)) {
      const markup = text.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '')
      for (const m of markup.matchAll(/\{#each\s+creates\b/g)) {
        if (!inDialog(markup, m.index)) {
          out.push(`${path}: draws a collection's create forms outside its Dialog; New opens them in the one Dialog`)
          break
        }
      }
    }
  }
  return out
}

// The elements that hold nothing, which no closing tag follows.
const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

// Where a `{…}` or a tag opened at `at` ends: its closing brace or `>`,
// past nested braces and quoted strings, an escaped quote inside one
// closing nothing.
function ending(markup, at, close) {
  let depth = 0
  let quote = null
  for (let i = at; i < markup.length; i++) {
    const c = markup[i]
    if (quote) {
      if (c === '\\') {
        i++
      } else if (c === quote) {
        quote = null
      }
    } else if (c === '"' || c === "'" || c === '`') {
      quote = c
    } else if (c === '{') {
      depth++
    } else if (c === '}') {
      depth--
      if (close === '}' && depth === 0) {
        return i
      }
    } else if (c === '>' && close === '>' && depth === 0) {
      return i
    }
  }
  return markup.length
}

// The package a module of a slice sits in, its folder.
const packageOf = (file) => file.replace(/\/(client|src)\/.*$/, '')

// Whether a slice's `<action>` posts the command of the page's owner:
// its server serves no write by that name, so the owner's does, or it
// serves it as the owner's own op, as a graft's handler wraps the
// owner's command with its posting.
function ownersCommand(sources, dir, action, owner) {
  const named = new RegExp(`(?:^|[\\s{,])${action.replace(/[^\w$]/g, '\\$&')}\\s*:\\s*[\\w$.]+\\(\\s*['"]([a-z][a-z-]*):`, 'g')
  const ops = sources.filter(({ path }) => path.startsWith(`${dir}/server/`) || path.startsWith(`${dir}/src/api/`)).flatMap(({ text }) => [...text.matchAll(named)].map((m) => m[1]))
  return ops.every((slice) => slice === owner)
}

// The verbs of the commands a slice, by its folder, marks `verdict` on
// their labels in its `shared/models/commands.ts`, as
// `'<slice>:<noun>:<verb>': ordered({ …, verdict: true })`.
function verdicts(texts, dir) {
  const text = texts.get(`${dir}/shared/models/commands.ts`) ?? ''
  return new Set([...text.matchAll(/['"][a-z][\w-]*:[\w-]+:([\w-]+)['"]\s*:\s*(?:confluent|bounded|ordered)\(([^\n]*)\)/g)].filter((m) => /\bverdict\s*:\s*true\b/.test(m[2])).map((m) => m[1]))
}

// Immediate intent (`intents`): a `Form` a slice draws on a record's
// page, in a block or the header's actions it places there, by its own
// page or its extension of another's, or in a component one of those
// draws, posts a write the page shows at once: the page it is drawn on
// declares `intends` where the page is its own, the extension drawing it
// declares it, or, where it posts the page owner's own command, the
// owner's page does. A create (`creates`), whose record no page shows
// before it stands, predicts nothing; a form behind New is a create, and
// is no block of a page. A verdict, a command its slice marks `verdict`
// on its label, predicts nothing either: its form is marked `verdict`,
// and one unmarked, or marked and posting none, is refused. A slice
// `pending` names (tools/intends.mjs) is not yet held, and one listed
// whose forms all predict, or that draws none, is refused, so the list
// only shrinks. `sources` are every file's
// `{ path, text }`, paths relative to the repository.
export function intents(sources, pending = new Set()) {
  const out = []
  const texts = new Map(sources.map((s) => [s.path, s.text]))
  const apps = resolved(sources.filter(({ path }) => /(^|\/)((src\/app|client\/api\/views)\/.*|client\/api\/collections)\.ts$/.test(path) && !/\.(svelte|d)\.ts$/.test(path)).map(({ path, text }) => pages(path, text)))
  const owners = new Map(apps.flatMap((p) => p.owned).map((o) => [o.collection, o]))
  // Every component a placed one draws, itself among them, by its file.
  const drawn = (file) => {
    const seen = new Set()
    const next = [file]
    while (next.length) {
      const f = next.pop()
      if (seen.has(f) || !texts.has(f)) {
        continue
      }
      seen.add(f)
      for (const spec of imports(texts.get(f))) {
        if (spec.startsWith('.') && spec.endsWith('.svelte')) {
          next.push(normalize(join(dirname(f), spec)))
        }
      }
    }
    return [...seen]
  }
  const drawing = new Set()
  const held = new Map()
  const mismatched = new Set()
  const check = (placer, own) => {
    const owner = owners.get(placer.collection)
    const dir = packageOf(placer.file)
    const names = [...placer.blocks.map((b) => b.name), placer.actions].filter(Boolean)
    const files = new Set(names.flatMap((name) => {
      const spec = placer.imports.get(name)
      return spec?.startsWith('.') ? drawn(normalize(join(dirname(placer.file), spec))) : []
    }))
    for (const path of files) {
      const lined = linedMarkup(texts.get(path))
      for (const m of lined.matchAll(/<Form\b/g)) {
        const tag = lined.slice(m.index, ending(lined, m.index, '>') + 1)
        const action = tag.match(/\saction\s*=\s*(["'])([^"']*)\1/)?.[2]
        // A verdict's form is marked so, and a form marked so posts one:
        // the command its slice serves, or the owner's where it serves
        // none by that name.
        const poster = own || !owner || action === undefined || !ownersCommand(sources, dir, action, owner.slice) ? placer.slice : owner.slice
        const posts = action !== undefined && verdicts(texts, poster === placer.slice ? dir : packageOf(owner.file)).has(action)
        const marked = flag(tag, 'verdict')
        if (posts !== marked) {
          const at = `${path}:${lineAt(lined, m.index)}: ${placer.slice}'s form ${action ?? '(its action not a literal)'} on the ${placer.collection} page`
          mismatched.add(
            posts
              ? `${at} posts a verdict, ${poster}'s ${action}, marked \`verdict\` on its label, which no page predicts; mark the form \`verdict\`, so its button is pending until the notary answers`
              : `${at} is marked \`verdict\` and posts no verdict; take the mark off, or mark its command \`verdict\` on its label where its guard judges what the browser cannot see`,
          )
          continue
        }
        if (marked || flag(tag, 'creates')) {
          continue
        }
        drawing.add(placer.slice)
        const predicted = placer.intends || (!own && owner?.intends && action !== undefined && ownersCommand(sources, dir, action, owner.slice))
        if (predicted) {
          continue
        }
        const evolve = texts.has(`${dir}/shared/models/evolve.ts`) ? `${dir}/shared/models/evolve.ts` : `${dir}/shared/models`
        const where = own ? 'its page' : `its extension of the ${placer.collection} page`
        const refusal = `${path}:${lineAt(lined, m.index)}: ${placer.slice}'s form ${action ?? '(its action not a literal)'} on the ${placer.collection} page posts a write no page predicts, so its result waits for the server; declare ${where}'s \`intends\` by ${placer.slice}'s evolve (${evolve}), or mark the form \`creates\` where it makes a record no page shows before it stands`
        held.set(placer.slice, [...(held.get(placer.slice) ?? []), refusal])
      }
    }
  }
  for (const o of owners.values()) {
    check(o, true)
  }
  for (const e of apps.flatMap((p) => p.extended)) {
    check(e, false)
  }
  out.push(...mismatched)
  for (const [slice, refusals] of held) {
    if (!pending.has(slice)) {
      out.push(...refusals)
    }
  }
  for (const slice of pending) {
    if (!drawing.has(slice)) {
      out.push(`tools/intends.mjs: ${slice} is pending and draws no form on a record's page; take it out of pending, a list that only shrinks`)
    } else if (!held.has(slice)) {
      out.push(`tools/intends.mjs: ${slice} is pending and every form it draws is predicted; take it out of pending, a list that only shrinks`)
    }
  }
  return out
}

// What a component draws at its top level that is not a panel: every tag,
// text or expression outside a `<Panel>`, past its scripts, styles,
// comments, control blocks, declarations and the snippets it defines.
export function loose(text) {
  const markup = markupOf(text)
  const out = new Set()
  let depth = 0
  let snippets = 0
  for (let i = 0; i < markup.length; ) {
    const c = markup[i]
    const top = depth === 0 && snippets === 0
    if (c === '{') {
      const end = ending(markup, i, '}')
      const inner = markup.slice(i + 1, end).trim()
      if (depth === 0 && /^#snippet\b/.test(inner)) {
        snippets++
      } else if (depth === 0 && /^\/snippet\b/.test(inner)) {
        snippets--
      } else if (top && !/^[#:/]/.test(inner) && !/^const\s/.test(inner)) {
        out.add(`{${inner.split(/[\s(]/)[0]}}`)
      }
      i = end + 1
      continue
    }
    const tag = c === '<' && markup.slice(i).match(/^<(\/?)([A-Za-z][\w.:-]*)/)
    if (tag) {
      const end = ending(markup, i, '>')
      if (tag[1]) {
        depth--
      } else {
        if (top && tag[2] !== 'Panel') {
          out.add(`<${tag[2]}>`)
        }
        if (markup[end - 1] !== '/' && !voids.has(tag[2])) {
          depth++
        }
      }
      i = end + 1
      continue
    }
    if (top && !/\s/.test(c)) {
      out.add('text')
    }
    i++
  }
  return [...out]
}

// The layout check: a record's overview, its first tab, is laid out by
// its page's layout, `body` or `panels`, `panels` unset. On it every
// block, its owner's or an extension's, is a panel, a component drawing
// only `Panel`s at its top level, the record's body alone excepted; a
// `body` page declares its body, and a `panels` page shows a panel, its
// owner's or an extension's. `sources` are every file's `{ path, text }`,
// paths relative to the repository.
export function layouts(sources) {
  const out = []
  const texts = new Map(sources.map((s) => [s.path, s.text]))
  const apps = resolved(sources.filter(({ path }) => /(^|\/)((src\/app|client\/api\/views)\/.*|client\/api\/collections)\.ts$/.test(path) && !/\.(svelte|d)\.ts$/.test(path)).map(({ path, text }) => pages(path, text)))
  const owners = new Map(apps.flatMap((p) => p.owned).map((o) => [o.collection, o]))
  const overview = (o, b) => b.tab === null || b.tab === o?.tabs?.[0]
  const fix = "draw it in one Panel, or several, each with a title and its key actions in its footer; put what is too big to summarise in a tab"
  const check = (who, collection, file, imports, b) => {
    if (b.name === null) {
      out.push(`${file}: ${who} places a block on the ${collection} page's overview that is not a component's name or a { tab, block } naming one, which the layout check reads; name it`)
      return
    }
    const spec = imports.get(b.name)
    const path = spec?.startsWith('.') && normalize(join(dirname(file), spec))
    const text = path && texts.get(path)
    if (!text) {
      out.push(`${file}: ${who} places ${b.name} on the ${collection} page's overview, which the layout check cannot read; import it from the slice's own .svelte file`)
      return
    }
    const found = loose(text)
    if (found.length) {
      out.push(`${path}: is placed on the ${collection} page's overview by ${who} and draws ${found.join(', ')} outside a panel; ${fix}`)
    }
  }
  for (const o of owners.values()) {
    const layout = o.layout ?? 'panels'
    if (layout !== 'body' && layout !== 'panels') {
      out.push(`${o.file}: ${o.slice}'s ${o.collection} page declares its layout other than as 'body' or 'panels', which the layout check reads`)
      continue
    }
    for (const b of o.blocks.filter((b) => overview(o, b))) {
      check(o.slice, o.collection, o.file, o.imports, b)
    }
  }
  const extended = apps.flatMap((p) => p.extended)
  for (const e of extended) {
    for (const b of e.blocks.filter((b) => overview(owners.get(e.collection), b))) {
      check(e.slice, e.collection, e.file, e.imports, b)
    }
  }
  for (const o of owners.values()) {
    const layout = o.layout ?? 'panels'
    const panels = [...o.blocks.filter((b) => overview(o, b)), ...extended.filter((e) => e.collection === o.collection).flatMap((e) => e.blocks.filter((b) => overview(o, b)))]
    if (layout === 'panels' && !panels.length) {
      out.push(
        `${o.file}: ${o.slice}'s ${o.collection} page opens on its panels and has none, so its overview opens on its notes alone; give it a panel summarising the record, or lay it out as 'body' if it is a record of words`,
      )
    }
    if (layout === 'body' && !o.body) {
      out.push(`${o.file}: ${o.slice}'s ${o.collection} page opens on its body and declares none; declare its body, or lay it out as 'panels' with a panel summarising the record`)
    }
  }
  return out
}

// The markup between `open` and its closing tag, past nested tags of the
// same name; a self-closing tag holds nothing.
function inside(markup, at, name) {
  const end = ending(markup, at, '>')
  if (markup[end - 1] === '/') {
    return ''
  }
  let depth = 1
  const re = new RegExp(`<(/?)${name}\\b`, 'g')
  re.lastIndex = end
  for (let m = re.exec(markup); m; m = re.exec(markup)) {
    const close = ending(markup, m.index, '>')
    if (m[1]) {
      depth--
    } else if (markup[close - 1] !== '/') {
      depth++
    }
    if (depth === 0) {
      return markup.slice(end + 1, m.index)
    }
  }
  return markup.slice(end + 1)
}

// Markup with the snippets named `names` taken out, their own nested
// snippets with them.
function without(markup, names) {
  let out = ''
  let i = 0
  const open = new RegExp(`\\{#snippet\\s+(${names.join('|')})\\b`, 'g')
  for (let m = open.exec(markup); m; m = open.exec(markup)) {
    out += markup.slice(i, m.index)
    let depth = 0
    const marks = /\{(#|\/)snippet\b/g
    marks.lastIndex = m.index
    let end = markup.length
    for (let n = marks.exec(markup); n; n = marks.exec(markup)) {
      depth += n[1] === '#' ? 1 : -1
      if (depth === 0) {
        end = ending(markup, n.index, '}') + 1
        break
      }
    }
    i = end
    open.lastIndex = end
  }
  return out + markup.slice(i)
}

// The tags named `name` a markup opens, each read whole.
const opened = (markup, name) => [...markup.matchAll(new RegExp(`<${name}\\b`, 'g'))].map((m) => markup.slice(m.index, ending(markup, m.index, '>') + 1))
const flag = (tag, name) => new RegExp(`\\s${name}(?=[\\s/>=])`).test(tag)

// Panels as one system, in a component's markup: no button in a panel's
// body, the retired names, an empty state drawn as a quiet note, a list of
// totals drawn as a sheet of one unnamed column.
export function panels(path, text) {
  const out = []
  if (!path.endsWith('.svelte')) {
    return out
  }
  const markup = markupOf(text)
  for (const m of markup.matchAll(/<Panel\b/g)) {
    const body = without(inside(markup, m.index, 'Panel'), ['actions', 'help'])
    const pressed = opened(body, 'Button').length > 0 || opened(body, 'Form').some((t) => !flag(t, 'bare'))
    if (pressed) {
      out.push(`${path}: draws a button in a Panel's body; its key actions are its footer's, in its actions snippet, a bare form's submit among them by the form's id`)
      break
    }
  }
  if (/<(Inlay|Widget)\b/.test(markup) || /import\s*\{[^}]*\bInlay\b[^}]*\}\s*from\s*['"]@cella\/org-ui['"]/.test(text)) {
    out.push(`${path}: draws an Inlay or a Widget, which the Panel replaced; draw a Panel`)
  }
  if (opened(markup, 'Note').some((t) => flag(t, 'quiet'))) {
    out.push(`${path}: draws an empty state as a quiet Note; draw Empty`)
  }
  if (opened(markup, 'Sheet').some((t) => /\scolumns=\{\[\s*(['"])\1\s*\]\}/.test(t))) {
    out.push(`${path}: draws a Sheet of one unnamed column as a list of totals; a Sheet is a financial statement, and totals are a Table's totals`)
  }
  return out
}

// A slice's `properties` holding a computed figure, in an app module: the
// body of each `properties:` arrow, read to its close.
export function figures(path, text) {
  if (!/(^|\/)(src\/app|client\/api\/views)\/.*\.ts$/.test(path) || /\.(svelte|d)\.ts$/.test(path)) {
    return []
  }
  for (const m of text.matchAll(/\bproperties:\s*(\(|[A-Za-z_$][\w$]*\s*=>)/g)) {
    let start
    if (m[1] === '(') {
      let i = m.index + m[0].length
      for (let depth = 1; i < text.length && depth > 0; i++) {
        depth += text[i] === '(' ? 1 : text[i] === ')' ? -1 : 0
      }
      start = text.indexOf('=>', i) + 2
    } else {
      // An unparenthesised single param, as `p => […]`: the arrow is
      // already in this match, so the body starts right after it.
      start = m.index + m[0].length
    }
    let end = start
    for (let depth = 0, began = false; end < text.length; end++) {
      const c = text[end]
      if ('([{'.includes(c)) {
        depth++
        began = true
      } else if (')]}'.includes(c)) {
        depth--
      }
      if ((began && depth === 0) || depth < 0 || (!began && c === ',')) {
        break
      }
    }
    if (/\bkind:\s*['"](money|number)['"]|\bgroup:\s*['"]Figures['"]/.test(text.slice(start, end + 1))) {
      return [`${path}: lists a sum or a count among its properties; a computed figure is no property of the drawer: declare it in figures, a Stat on the overview`]
    }
  }
  return []
}

// An amount shown with no currency named: a money figure, property,
// total or column (an object of `kind: 'money'`) with no `currency`
// beside it, a tag drawing money (`kind="money"`, `format="money"`)
// or a `Sheet`, all money, with no `currency`, or the kit's `money(minor)` with no currency
// argument. Each names its record's or document's currency, or the base
// by name where it is base-only (architecture.md, "Money"), so none
// shows an amount of another currency as the base. The UI core, which
// threads the currency through, is exempt.
export function moneyless(path, text, ui) {
  if (ui || !/\.(svelte|ts)$/.test(path) || /\.d\.ts$/.test(path) || /(^|\/)(_tests|_e2e)\//.test(path)) {
    return []
  }
  const out = []
  const at = (i) => text.slice(0, i).split('\n').length
  // The object literal enclosing `i`: back to its unmatched `{`, on to its close.
  const literal = (i) => {
    let a = i
    for (let depth = 0; a >= 0; a--) {
      const c = text[a]
      if ('}])'.includes(c)) depth++
      else if ('{[('.includes(c)) {
        if (depth === 0) break
        depth--
      }
    }
    let b = i
    for (let depth = 0; b < text.length; b++) {
      const c = text[b]
      if ('{[('.includes(c)) depth++
      else if ('}])'.includes(c)) {
        if (depth === 0) break
        depth--
      }
    }
    return text.slice(a, b + 1)
  }
  for (const m of text.matchAll(/\bkind:\s*['"]money['"]/g)) {
    if (!/\bcurrency\b/.test(literal(m.index))) {
      out.push(`${path}:${at(m.index)}: a money value names no currency; give it \`currency\`, its record's or document's, or \`base\` where it is base-only`)
    }
  }
  for (const m of (path.endsWith('.svelte') ? text : '').matchAll(/<(?:[A-Z][\w.]*\b[^<>]*?\b(?:kind|format)="money"|Sheet\s)[^<>]*>/g)) {
    if (!/\bcurrency\b/.test(m[0])) {
      out.push(`${path}:${at(m.index)}: a money ${m[0].match(/^<([\w.]+)/)[1]} names no currency; pass \`currency\`, its record's or document's, or \`base\` where it is base-only`)
    }
  }
  for (const m of text.matchAll(/(?<![\w.$]|function\s)money\(/g)) {
    let i = m.index + m[0].length
    let comma = false
    for (let depth = 0; i < text.length; i++) {
      const c = text[i]
      if ('([{'.includes(c)) depth++
      else if (')]}'.includes(c)) {
        if (depth === 0) break
        depth--
      } else if (c === ',' && depth === 0) comma = true
    }
    if (!comma) {
      out.push(`${path}:${at(m.index)}: money() names no currency; pass its record's or document's, or \`base\` where it is base-only`)
    }
  }
  return out
}

// An `embed` plug inside an app's `extends`: core's editor has one embed
// socket, which a feat plugs into from its own collection's page, so no
// graft joins the editor to what it embeds (architecture.md, "Embeds").
export function plugs(path, text) {
  if (!/(^|\/)(src\/app|client\/api\/views)\/.*\.ts$/.test(path) || /\.(svelte|d)\.ts$/.test(path)) {
    return []
  }
  // Each extension, an `extends: { … }` or an `extend(<handle>, { … })`,
  // to the bracket that closes it.
  for (const m of text.matchAll(/\bextends:\s*\{|\bextend\(/g)) {
    const [open, close] = m[0].endsWith('(') ? ['(', ')'] : ['{', '}']
    let end = m.index + m[0].length - 1
    for (let depth = 0; end < text.length; end++) {
      depth += text[end] === open ? 1 : text[end] === close ? -1 : 0
      if (depth === 0) {
        break
      }
    }
    if (/\bembed:/.test(text.slice(m.index, end))) {
      return [`${path}: offers an embed plug on a page it extends; a plug is a feat's own, on its own collection's page, so no graft joins the editor to what it embeds`]
    }
  }
  return []
}

// A tab named by a string in a slice's client app, where it names it by
// its handle, `<tabs>.<id>`, as `tabs({ … })` in the owner's bindings
// makes it: a block's or a scoped collection's `tab: '<id>'`, and a page's
// tabs declared as `{ id, label }` literals, each by its line
// (architecture.md, "IV. Composition").
export function tabKeys(path, text) {
  if (!/(^|\/)((src\/app|client\/api\/views)\/.*|client\/api\/collections)\.ts$/.test(path) || /\.(svelte|d)\.ts$/.test(path)) {
    return []
  }
  const out = []
  const line = (at) => text.slice(0, at).split('\n').length
  for (const m of text.matchAll(/\btab:\s*(['"`])([^'"`]*)\1/g)) {
    out.push(
      `${path}:${line(m.index)}: names the tab ${m[2]} by a string; name it by its handle, \`<tabs>.${m[2]}\`, imported from the bindings of the feat whose page declares it by \`tabs({ … })\` (architecture.md, "IV. Composition")`,
    )
  }
  for (const m of text.matchAll(/\btabs:\s*\[/g)) {
    const end = text.indexOf(']', m.index)
    for (const t of text.slice(m.index, end).matchAll(/\{\s*id:\s*(['"`])([^'"`]*)\1\s*,\s*label:\s*(['"`])([^'"`]*)\3/g)) {
      out.push(
        `${path}:${line(m.index + t.index)}: declares the tab ${t[2]} as a literal; declare its page's tabs by their handles, \`tabs({ ${t[2]}: '${t[4]}', … })\` in the feat's bindings, and list them, \`tabs: [<tabs>.${t[2]}, …]\` (architecture.md, "IV. Composition")`,
      )
    }
  }
  return out
}

// A phosphor-svelte icon a module import names, by its default export's
// path, `phosphor-svelte/lib/<Name>`.
const phosphorIcon = (spec) => spec.match(/^phosphor-svelte\/lib\/([A-Za-z]+)$/)?.[1]
const recordIconsFile = /(^|\/)core\/libs\/ui\/ts\/src\/record-icons\.ts$/

// The curated record icons (`core/libs/ui/ts/src/record-icons.ts`) overlap no
// icon a feature or a collection already draws: every other source's
// phosphor-svelte imports, by name, refuse any the curated file also
// imports. `sources` are every file's `{ path, text }`, paths relative to
// the repository.
export function recordIconOverlap(sources) {
  const out = []
  const curated = sources.find(({ path }) => recordIconsFile.test(path))
  if (!curated) {
    return out
  }
  const picked = new Set(imports(curated.text).map(phosphorIcon).filter(Boolean))
  const used = new Set()
  for (const { path, text } of sources) {
    if (path === curated.path) {
      continue
    }
    for (const spec of imports(text)) {
      const name = phosphorIcon(spec)
      if (name && picked.has(name)) {
        used.add(name)
      }
    }
  }
  for (const name of [...used].sort()) {
    out.push(`${curated.path}: curates ${name}, which a feature's or a collection's icon already draws; pick another`)
  }
  return out
}

const walk = (repo, dir, out = []) => {
  for (const name of readdirSync(join(repo, dir))) {
    const path = join(dir, name)
    if (['node_modules', 'build', '.svelte-kit'].includes(name)) {
      continue
    }
    if (statSync(join(repo, path)).isDirectory()) {
      walk(repo, path, out)
    } else if (/\.(svelte|ts|css)$/.test(name)) {
      out.push(path)
    }
  }
  return out
}

// Every package's code, its `src/` or a laid-out package's `client/`,
// `server/` and `shared/`; a package is in the UI core when it sits at
// `<node>/core/libs/ui/ts`. `unpredicted` are the slices the checked
// repository's tools/intends.mjs lists pending.
export function checkUi(repo, dirs, unpredicted = new Set()) {
  const out = []
  const sources = []
  const core = new Set()
  for (const dir of dirs) {
    const ui = dir.split(sep).slice(-4).join('/') === 'core/libs/ui/ts'
    for (const file of code(join(repo, dir)).flatMap((c) => (existsSync(join(repo, dir, c)) ? walk(repo, join(dir, c)) : []))) {
      const path = relative(repo, join(repo, file))
      const text = readFileSync(join(repo, file), 'utf8')
      out.push(...problems(path, text, ui))
      out.push(...panels(path, text))
      out.push(...figures(path, text))
      out.push(...moneyless(path, text, ui))
      out.push(...plugs(path, text))
      out.push(...tabKeys(path, text))
      out.push(...hooked(path, text))
      sources.push({ path, text })
      if (ui) {
        core.add(path)
      }
    }
  }
  out.push(...inlineCreates(sources, (path) => core.has(path)))
  out.push(...pageSaves(sources))
  out.push(...recordIconOverlap(sources))
  out.push(...layouts(sources))
  out.push(...intents(sources, unpredicted))
  return out
}
