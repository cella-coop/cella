+++
title = "Docs"
updated = 2026-12-23
+++

`apps/docs` (`@cella/docs`) is cella's docs shell, for the people who
use it: a [Starlight](https://starlight.astro.build) site on Astro,
built static, that wears the brand from `@cella/brand` ([the
brand](../../packages/brand/index.md)). It stands outside the feat
tree, as the site and the brand do: it holds no feat, writes no SQL
and depends on no package of the repository but the brand, which
`cella check feats` enforces.

## What it wears

- **The brand's styles.** Its `customCss` lists `@cella/brand/fonts.css`,
  `@cella/brand/tokens.css` and `@cella/brand/starlight.css`, as the
  brand's [wearing it](../../packages/brand/index.md#wearing-it) says a
  docs shell does: the brand's faces, its roles in both themes, and
  those roles mapped onto Starlight's own, its headings in the display
  face. It has no theme of its own.
- **The brand's themes.** Starlight's theme switch, light, dark or the
  system's, writes the `data-theme` on the root the tokens read, so a
  page wears the brand's light or dark roles as the reader picks.
- **The brand's lockup**, inline in the header so its name takes the
  theme's ink by `currentColor`, linking the docs' home
  (`src/components/SiteTitle.astro`, which stands in for Starlight's
  site title); and the brand's `favicon.svg`, which `public/favicon.svg`
  links to rather than copies.

## The sections

Its pages are Markdown or MDX under `src/content/docs/`, one directory
to a section. The sidebar holds the sections in the order a member
meets them, each listing the pages of its directory:

| Section | Directory | What it holds |
|---|---|---|
| Starting | `starting/` | the welcome, the concepts, and core: signing in, circles, policies, attachments and fields |
| Deciding together | `deciding/` | motions, proposals, meetings, and installing a feature by motion |
| The books | `books/` | accounts, the journal, bills, invoices, expenses, returns and reports |
| Work and people | `work/` | membership, employment, timesheets, payslips, projects, tasks, contacts, documents, files and imports |
| The features a coop installs | `features/` | one table of every feat, what it is for, whether it is builtin, and its page |

A section's `index.md` introduces it and links its pages; each page sets
its place in the sidebar by `sidebar.order`. A page about a feature is
that feat's page: it names it in its frontmatter's `feats`, a field the
docs' content schema adds to Starlight's (`src/content.config.ts`), as
`feats: [expense]`, and says, for a member, what the feature is for,
what they see and do on its pages, who may do it, and what is refused
and why, in the guard's own words. Every feat of `apps/org/feats` has
one, and a row of the features table linking it, which `cella check
docs` holds. The home page, `src/content/docs/index.mdx`, names cella
and links each section, and writes nothing more.

No public address serves it yet: it runs on a developer's machine, by
the commands below.

## Whose words

The guide's pages, everything under `src/content/docs/`, are agents'
words: an agent writes them from what main holds, and they say what main
does, never what is planned. A version of them lands through the merge
queue by the reviewer's pass, as any doc does, and never waits on the
operator's approve; the operator reads the pages after merge and says
what to change, and what they say is planned as a change.

A page names the feats it describes in its frontmatter's `feats`, so a
change to a feat finds its pages: the change that alters a feat updates
each page naming it, in the same change, as it updates the feat's own
`index.md`. Review holds that; no tool sees whether a page still tells
the truth.

*Accepted*, ruled and not yet built: the framing pages, the welcome, the
concepts and the coop's story, become the operator's own words, as the
site's text is ([whose words](../site/index.md#whose-words)). Until
then agents write them too.

## Running it

| Command | What |
|---|---|
| `cella docs dev [--port PORT]` | Astro's dev server on `http://localhost:4322` by default, a port of its own beside the site's 4321, reloading on every change to its pages and to the brand's generated files |
| `cella docs build` | the static docs into `apps/docs/dist`, their pages, their search index and the brand's fonts and images, ready for any static host |
| `cella check docs` | the docs' check: the spelling check over `apps/docs`, `astro check`, a build into a temporary directory, then the link check (`tools/docs-links.mjs`), which fails on an internal link of a built page that reaches no page or file of the build, naming the page's source and the link, then the feats check (`tools/docs-feats.mjs`), which fails on a feat of `apps/org/feats` that no page names in its `feats`, on one whose page no row of the features table links, and on a page naming in its `feats` a feat that is neither the org's nor core's, each saying what fixes it; a part of `cella check`, and run by the gates apart from the org's check, as the site's is ([gates](../org/core/shells/cli/index.md#gates)) |

`dist/` and Astro's `.astro/` are ignored by git.
