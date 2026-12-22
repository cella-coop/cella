// The docs shell (index.md): Starlight on Astro, built static into dist/,
// wearing the brand by its fonts, tokens and Starlight roles. Its sidebar
// holds the guide's sections in the order a member meets them, each
// listing the pages of its directory under src/content/docs.
import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'

const section = (label, directory) => ({ label, items: [{ autogenerate: { directory } }] })

export default defineConfig({
  output: 'static',
  integrations: [
    starlight({
      title: 'Cella',
      customCss: ['@cella/brand/fonts.css', '@cella/brand/tokens.css', '@cella/brand/starlight.css'],
      components: { SiteTitle: './src/components/SiteTitle.astro' },
      sidebar: [
        section('Starting', 'starting'),
        section('Deciding together', 'deciding'),
        section('The books', 'books'),
        section('Work and people', 'work'),
        section('The features a coop installs', 'features'),
      ],
    }),
  ],
  devToolbar: { enabled: false },
})
