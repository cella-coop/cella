// What the site's text holds (content.config.ts, lib/text.ts): what every
// page shares, a page's frontmatter, a post's, and the photos the pages'
// components place.
import { z } from 'astro/zod'

export const STATUSES = ['error', 'warning', 'success', 'info', 'help'] as const
export type Status = (typeof STATUSES)[number]

const link = z.object({ label: z.string(), href: z.string() })

// What every page shares: the site's title and description, the header's
// links and its call to action, the theme toggle's label, the footer, the blog's labels, the
// forms' words, and the credit under a photo, whose {name} is the
// photographer's, linked to their profile, and whose {unsplash} is
// `unsplash`, linked to the photo.
export const site = z.object({
  title: z.string(),
  description: z.string(),
  // A page's tab title, whose {page} is the page's and {site} the site's.
  titled: z.string(),
  nav: z.array(link).default([]),
  // The header's one call to action, at the bar's end after its links:
  // its label and where it leads. None, the bar has none.
  cta: link.optional(),
  // Where Cella is elsewhere, each an icon in the bar's far right corner:
  // its label, read out and shown on hover, its address, its Phosphor
  // icon, and whether the account is the site's own (`me`), linked with
  // rel="me" so its profile can verify the site (a Mastodon account does).
  social: z.array(link.extend({ icon: z.string(), me: z.boolean().default(false) })).default([]),
  // The fediverse account a shared page credits as its author
  // (`@name@server`), Mastodon's fediverse:creator.
  fediverse: z.string().optional(),
  // The address people write to, shown in the footer and wherever a page
  // places `<Email />`, hidden from harvesters (src/lib/email.ts).
  email: z.string().optional(),
  // The narrow screen's menu button's label, read aloud.
  menu: z.string(),
  theme: z.object({ toggle: z.string() }),
  // The footer: the brand's line, the home page's link's label before the
  // header's links it repeats, and the note that the site shows prototype
  // work.
  footer: z.object({
    line: z.string(),
    home: z.string(),
    disclaimer: z.string(),
  }),
  // `by` is the word before a post's authors, and `updated` the one before
  // the day it last changed, where that is a later day than it was published.
  // `contents` heads the list of a post's headings beside its prose, and
  // `draft` stands where a draft post's date would.
  // `history` heads a post's versions, `version` comes before the time of
  // the older one being read, and `latest` links that one to the post as
  // it is now. `back` once labelled a post's link to the index, which no
  // post places now; it stays optional so a `site.toml` that still holds
  // it builds.
  blog: z.object({
    empty: z.string(),
    by: z.string(),
    updated: z.string(),
    contents: z.string(),
    draft: z.string(),
    history: z.string(),
    version: z.string(),
    latest: z.string(),
    back: z.string().optional(),
  }),
  // The compact sign-up for news: the field's label read aloud and its
  // placeholder, the box a coop that might pilot ticks, the button, and
  // what it says once sent or failed. A form's words are needed only
  // where a page places it, which refuses to build without them.
  signup: z
    .object({
      label: z.string(),
      placeholder: z.string(),
      pilot: z.string(),
      submit: z.string(),
      done: z.string(),
      failed: z.string(),
    })
    .optional(),
  // The contact form: its fields' labels and placeholders, the boxes for
  // the newsletter and the pilot, the button, and what it says once sent
  // or failed.
  contact: z.object({
    name: z.string(),
    namePlaceholder: z.string(),
    email: z.string(),
    emailPlaceholder: z.string(),
    note: z.string(),
    notePlaceholder: z.string(),
    list: z.string(),
    pilot: z.string(),
    submit: z.string(),
    done: z.string(),
    failed: z.string(),
  }).optional(),
  // The mark under a diagram, which says it was made by a model.
  diagram: z.object({ mark: z.string() }),
  photo: z.object({ credit: z.string(), unsplash: z.string() }),
})

// A page's frontmatter: its tab title, its description for search and
// sharing, and whether it is `unlisted`, kept from search engines and
// never linked from the header, for a page sent by its address alone.
// Everything else on it is its body, the components it places.
export const page = z.object({
  title: z.string(),
  description: z.string().optional(),
  unlisted: z.boolean().default(false),
  // a draft page shows in the dev server alone: a build leaves it out,
  // its links with it, and the blog's its posts too
  draft: z.boolean().default(false),
})

// A vendored photo engraved in one of the five inks, inside a cluster of
// cells: its name, its caption, what it shows, read aloud, and its ink
// where the page's turn should not choose it.
export type Figure = {
  photo: string
  caption?: string
  alt?: string
  ink?: Status
}
export type Link = z.infer<typeof link>
export type Social = Link & { icon: string; me: boolean }

// A post: its title, its summary, its authors, a `date` only where it
// backdates the day git says it was published (lib/history.ts), and its cover,
// a vendored photo engraved and cut into cells beside its title, as a
// page's hero holds one: `photo`, with its `caption`, its `alt` and its
// `ink` where the blog's turn should not choose it. A draft post shows in
// the dev server and is left out of the build. A field it does not know is
// refused, so a misspelt one is named, never silently dropped.
export const post = z
  .object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date().optional(),
    authors: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    photo: z.string().optional(),
    caption: z.string().optional(),
    alt: z.string().optional(),
    ink: z.enum(STATUSES).optional(),
  })
  .strict()
