import base from '../astro.config.mjs'
import { defineConfig } from 'astro/config'
import { pageOf, sections } from '../src/lib/sections.ts'

// the fixture's MDX reads as a post, so its pull quotes are placed and
// its bands numbered as a post's
const named = (path) => (/\/apps\/site\/test\/[^/]+\.mdx$/.test(path) ? 'blog' : pageOf(path))

export default defineConfig({
  ...base,
  vite: { ...base.vite, plugins: [sections(named)] },
  integrations: [...base.integrations, {
    name: 'figure-fixture',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        injectRoute({ pattern: '/test/figures', entrypoint: './test/figures.astro' })
        injectRoute({ pattern: '/test/aside', entrypoint: './test/aside.astro' })
        injectRoute({ pattern: '/test/pullquote', entrypoint: './test/pullquote.astro' })
      },
    },
  }],
})
