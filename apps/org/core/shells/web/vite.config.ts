import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import adapter from '@sveltejs/adapter-node'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

// The repository root: the feats' packages are linked from it, outside
// this package, and Vite serves their sources.
const repo = fileURLToPath(new URL('../../../../..', import.meta.url))

// The curated record icons (`record-icons.ts`), each fetched as a record
// first wears it, so never held with the icons every page loads.
const curated = new Set(
  [...readFileSync(new URL('../../libs/ui/ts/src/record-icons.ts', import.meta.url), 'utf8').matchAll(/import\('phosphor-svelte\/lib\/(\w+)'\)/g)].map((m) => m[1]),
)

// The weights `Icon` draws (`weights.ts`), of the six each Phosphor icon
// holds.
const drawn = new Set(
  [...(readFileSync(new URL('../../libs/ui/ts/src/weights.ts', import.meta.url), 'utf8').match(/weights = \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]),
)

// A Phosphor icon's paths in one weight: from its `{#if weight === "bold"}`
// or `{:else if weight === "fill"}` to the next branch.
const branch = /\{(?:#if|:else if) weight === "(\w+)"\}([\s\S]*?)(?=\{:else)/g

export default defineConfig({
  plugins: [
    // Each Phosphor icon holds its paths in six weights and draws the one
    // asked for; the app asks for three (`weights.ts`). Every icon keeps
    // those three alone, on the server and in the browser, so a page's
    // icons weigh half what they would, each drawn as before: a kept
    // weight's paths are Phosphor's own, untouched. An icon not shaped so,
    // six weights each in its branch, fails the build rather than keeping
    // them all or drawing none.
    {
      name: 'cella:phosphor-weights',
      enforce: 'pre',
      transform(code, id) {
        if (!/\/phosphor-svelte\/lib\/\w+\.svelte$/.test(id) || !code.includes('<svg')) return
        const branches = [...code.matchAll(branch)]
        const weights = branches.map((b) => b[1])
        if (drawn.size === 0 || weights.length !== 6 || [...drawn].some((w) => !weights.includes(w))) {
          throw new Error(`${id}: a Phosphor icon holds six weights, ${[...drawn].join(', ')} among them; this one holds ${weights.join(', ') || 'none'}`)
        }
        const kept = branches.filter((b) => drawn.has(b[1])).map((b, i) => `{${i === 0 ? '#if' : ':else if'} weight === "${b[1]}"}${b[2]}`)
        const first = branches[0]
        const last = branches[branches.length - 1]
        const cut = code.slice(0, first.index) + kept.join('') + code.slice(last.index + last[0].length)
        // What is left is the drawn weights alone, each with its paths
        // as Phosphor wrote them, and all but them as it was.
        const left = [...cut.matchAll(branch)]
        const same = (a: RegExpMatchArray[], b: RegExpMatchArray[]) => a.length === b.length && a.every((x, i) => x[1] === b[i][1] && x[2] === b[i][2])
        if (!same(left, branches.filter((b) => drawn.has(b[1]))) || cut.slice(0, first.index) !== code.slice(0, first.index) || !cut.endsWith(code.slice(last.index + last[0].length))) {
          throw new Error(`${id}: cutting its weights to ${[...drawn].join(', ')} changed what it draws in them`)
        }
        return { code: cut, map: null }
      },
    },
    // Remote functions and async Svelte, both experimental: svelte and the
    // kit are pinned to exact versions in package.json.
    sveltekit({
      adapter: adapter(),
      compilerOptions: { experimental: { async: true } },
      experimental: { remoteFunctions: true },
    }),
    // loro-crdt's package.json lists its `browser` export before its
    // `import` one, so a plain `import 'loro-crdt'` resolves, in the
    // browser, to its `browser` build: WebAssembly loaded by a
    // synchronous XMLHttpRequest, which blocks the main thread for as
    // long as the fetch and the compile take. Reached eagerly, before
    // the page is interactive, that block is paid before anything
    // depends on the main thread staying free; reached by `import()`
    // once a body or a draft mounts, as lazy-editor's loading does, the
    // same block now falls wherever the browser happens to be in its
    // own turn, a keystroke or a dialog's own among them, which
    // Firefox, slow to compile WebAssembly synchronously, loses to.
    // Every import of bare `loro-crdt` in the browser is rewritten here
    // to its `bundler` entry instead, the one the server's own
    // `import.meta.url` fetch already resolves to for SSR: WebAssembly
    // loaded by `fetch`, asynchronously, off the main thread's own turn.
    {
      name: 'cella:loro-crdt-bundler',
      enforce: 'pre',
      resolveId(source, importer, options) {
        if (source === 'loro-crdt' && !options.ssr) {
          return this.resolve('loro-crdt/bundler', importer, { skipSelf: true, ...options })
        }
      },
    },
  ],
  server: {
    fs: { allow: [repo] },
  },
  // How the browser's script is split. A route loads what it draws: each
  // slice's components, the curated record icons and the body's editor
  // are fetched as a page draws them (`lazy`), each in chunks of its own.
  // What every page loads, the kit whole, the icons the app draws but those,
  // and each slice's client side, the sidebar's and the pages'
  // declarations, is held in a few chunks rather than one for each set of
  // routes that shares a module, which would be a hundred small fetches
  // on every page queued ahead of its stylesheet. Every component's
  // stylesheet is one, linked by every page, as the kit's CSS is one
  // design system: a component a route fetches as it draws it is already
  // styled as the server renders it, never restyled once its module
  // comes.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'styles', test: /\.svelte\?svelte&type=style/, priority: 3 },
            { name: 'icons', test: (id: string) => /\/phosphor-svelte\/lib\//.test(id) && !curated.has(id.match(/\/lib\/(\w+)\.svelte/)?.[1] ?? ''), priority: 2 },
            { name: 'kit', test: /\/apps\/org\/core\/(ui|actions|sign)\/ts\/src\/|\/packages\/brand\//, priority: 1 },
            { name: 'slices', test: /\/apps\/org\/.*\/(src\/app|client\/api\/views)\/[^/]+\.ts$/, priority: 1 },
          ],
        },
      },
    },
  },
  // Phosphor ships Svelte sources only, so SSR bundles it rather than
  // importing it from node_modules. Loro loads its WebAssembly beside its
  // own files, and pg is plain Node, so the server imports both at run time
  // instead; the feats' packages, linked in, are bundled as source. So is
  // the brand, which SSR would otherwise import once from node_modules and
  // keep, so that a change to it reached the server only on a restart.
  ssr: {
    noExternal: ['phosphor-svelte', '@cella/brand'],
    external: ['loro-crdt', 'pg'],
  },
  // In the browser, Loro's bundler build imports its WebAssembly as an ES
  // module, which Vite serves as is; pre-bundling it would split the glue
  // from the module.
  optimizeDeps: { exclude: ['loro-crdt'] },
})
