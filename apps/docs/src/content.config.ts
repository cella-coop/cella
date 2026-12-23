import { defineCollection } from 'astro:content'
import { z } from 'astro/zod'
import { docsLoader } from '@astrojs/starlight/loaders'
import { docsSchema } from '@astrojs/starlight/schema'

// A guide page names the feats it describes, so a change to a feat finds
// its page, and `cella check docs` holds every feat of the org app to one
// (tools/docs-feats.mjs).
export const collections = {
  docs: defineCollection({
    loader: docsLoader(),
    schema: docsSchema({ extend: z.object({ feats: z.array(z.string()).optional() }) }),
  }),
}
