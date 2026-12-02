import { fileURLToPath } from 'node:url'
import adapter from '@sveltejs/adapter-node'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

// The repository root: the feats' packages are linked from it, outside
// this package, and Vite serves their sources.
const repo = fileURLToPath(new URL('../../../../..', import.meta.url))

export default defineConfig({
  plugins: [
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
  // One stylesheet for every page, as the kit's CSS is one design system:
  // a component a route fetches as it draws it (`lazy`) is already
  // styled as the server renders it, never restyled once its module
  // comes.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'styles', test: /\.svelte\?svelte&type=style/ }] },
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
