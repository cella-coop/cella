+++
title = "Site"
updated = 2026-12-31
+++

`apps/site` (`@cella/site`) is cella's landing site: an
[Astro](https://astro.build) site, built static, that wears the brand
from `@cella/brand` ([the brand](../../packages/brand/index.md)). It
stands outside the feat tree, as the brand does: it holds no feat,
writes no SQL and depends on no package of the repository but the
brand and its diagrams, `@cella/diagrams`
([diagrams](../../packages/diagrams/index.md)), which `cella check
feats` enforces.

It is served at `https://cella.coop` by the workshop's production
host, from a release build of what cella's main holds, and of nothing
else ([how it lands](#how-it-lands)).

## The pages

The site is home, blog, about and contact: one page for each file
under `pages/` in the text, and one for each post of the blog.

| Route | File | What |
|---|---|---|
| `/` | `src/pages/index.astro` | the `home` page: whatever its file places |
| `/<name>` | `src/pages/[page].astro` | every other page but `blog`: whatever its file places |
| `/blog/` | `src/pages/blog/index.astro` | what the `blog` page's file places, then the posts newest first, one to a row, the whole card its link: where it names a cover, an avatar ([figures](#figures)) of its photo engraved small (`/cover/<name>-600.png`, its lines drawn for a card's size, as a portrait's are, so they never beat into moiré), its panel holding its date, title and summary, laid over its foot corner, on the right and the left in turn, mostly under it on a narrow screen; else its words alone. A post's ink is its own `ink`, or else its place in the order the posts were published, oldest first, in the five inks' turn (`postInk` in `src/lib/place.ts`), so it never changes as posts follow it, no two posts in a row share one, and the post's own page wears the same |
| `/blog/<name>/` | `src/pages/blog/[post].astro` | one post: its title as the hero, the day it was published over it and its summary under it with its authors' byline, `By` and their names, and `Updated` and the day it last changed where that is a later day ([a post's dates](#the-text)), its history in the left gutter where it changed since its publication ([a post's versions](#a-posts-versions)), its body, and, where it has two headings or more, its contents (`src/components/Contents.astro`): its `#` and `##` headings in the gutter left of its prose, headed by `blog.contents`, each a link to its section, fixed there, its pane 4rem short of the prose's text, on a screen 1456px wide or more, the one being read marked in the post's ink, shown once the hero has passed under it and standing on a pane of the header's glass while a band passes under it; a post's bands span the screen as a page's do, their words kept to the prose's column at its left edge; its asides stand in the gutter right of its prose ([asides](#asides)) |
| `/blog/<name>/<stamp>/` | `src/pages/blog/[post]/[version].astro` | an older version of a post, as a commit after its publication held it, rendered as the post is and marked older, kept from search engines ([a post's versions](#a-posts-versions)) |

Every page wears `src/layouts/Page.astro` over `src/layouts/Base.astro`:

- **the header**, sticky, on a pane of glass with the paper's grain in
  it, near white in the light theme and near black in the dark, seen
  through and borderless: the brand's lockup linking home, the `site`
  entry's links, the current page's marked, its call to action, `cta`,
  and the theme toggle, an icon alone in the bar's far corner. The call
  to action is a row of one `Action` cell after the links, solid in the
  coral on every page, sized to the bar: a finger's 44px tall and
  lighter than a section's; with no `cta` the bar has none. On a narrow
  screen the links fold into a menu under Phosphor's `list` icon, a
  `<details>`, which opens and closes with no script; a small one closes
  it too on a press outside it or Escape. The call to action stays in
  the bar beside the menu, and on a phone narrows with the bar's gaps.
- **the page's body**, whatever its file places, in the order it places
  them ([the layout](#the-layout)); words it writes outside a section,
  as a post's prose, keep to a readable column at the sections' left
  edge. A post's prose is the site's standard prose, in the body face, Inter, at the flow's size and weight.
  A list in a page's words is indented: its markers sit inside the
  column and its text hangs past them, a nested list one step further;
  the designed lists below are untouched.
  A link in a page's words, one with no class of its own, keeps the
  words' own colour over an underline in the info ink, the brand's blue,
  and turns blue whole on hover; the bar's, a cell, a card and a credit
  keep their own.
- **the footer**, on the page's own paper and its grid: the lockup
  and the site's closing line, in the subtle ink and broken where it
  writes `\n`, the header's links in a row, the home
  page's first, and under them the note that the site shows prototype
  work, not yet a product.

## The layout

A page is one MDX file, and its body places the site's components by
name, with no import, the prose between them markdown, its headings a
level down, `#` an h2, `##` an h3 and `###` an h4, as the page's title,
its hero's heading, is its one h1 (`src/components/figures.ts`). Each
is set in the display face, tight, clearly over the prose's text and
well under a section's heading at every width: at full width an h2 is
2.85rem, an h3 2.15rem and an h4 1.65rem, and as the screen narrows
and a section's heading shrinks towards its 2.1rem, they shrink with
it, to 1.8rem, 1.55rem and 1.3rem, and stay under it
(`src/layouts/Base.astro`):

```mdx
+++
title = "About"
+++

<Hero eyebrow="Project status" heading="An early-stage project" photo="white-red-and">

Cella is currently in an early prototyping phase.

<Actions>
  <Action href="/contact" primary>Get in touch</Action>
</Actions>

</Hero>

<Section heading="Team" photo="aerial-shot-of" caption="Many trees, one canopy" ghost>

Cella is made by …

</Section>

<Band ink="help" icon="heart" eyebrow="We want you" heading="*Looking for*\ncofounders">

A one-member cooperative is sad! …

<Signup />

</Band>
```

| Component | What |
|---|---|
| `Hero` | the page's top: its `eyebrow`, its `heading`, the page's one `h1`, its body as a lede, and its `photo`, engraved in the page's first ink, overhanging the section after it |
| `Section` | a section: its `eyebrow`, `heading` and body, a lede unless `prose` sets it as reading text, beside its `photo`, engraved in the page's next ink, with its `caption` and its `alt`, or beside the diagram its `diagram` names, drawn on the paper in the status tones, never both; `ink` sets the photo's ink where the turn should not |
| `Band` | a band of a strong ink, `ink` one of the five (`success` unset: deep sage; `error` the coral), its edges cut as a cell's, holding what a section may beside the diagram its `diagram` names, or over the engraved Phosphor icon its `icon` names, never a photo; with `quote` its body set large over its `cite`, or its heading where it names no cite, a quote needing neither |
| `List`, `Item` | a list, laid out by its `layout` and counted where `numbered` ([the lists](#the-lists)) |
| `Actions`, `Action` | a row of links as a row of cells, `primary` the solid one |
| `Signup`, `ContactForm` | the compact sign-up and the contact form ([the forms](#the-forms)), their words the site's |
| `Diagram`, `Photo`, `Icon`, `Figure` | a figure in the prose ([its figures](#its-figures)) |
| `PullQuote` | words of the prose pulled into a quote band the build places ([pull quotes](#pull-quotes)) |

A `Section` and a `Band` are told where they stand at build, before the
file is compiled (`src/lib/sections.ts`, a Vite transform of the
source, never the file): the page's top-level `Hero`, `Section` and
`Band`, each written at the start of a line, learn their page, and each
`Section` and `Band` its place among them, the ink of its photo's turn,
and, where it asks with `ghost`, its numeral. So a page lays itself out
by the order it is written in: down the page the sections trade sides,
the hero's figure on the right and the first section's on the left,
words alone keeping to their column on their side, a band's diagram and
its icon as a figure; the photos take the five inks in turn, coral,
sage, blue, amber and purple, home's hero the coral and every other
page starting a step on for each place it
holds in the header's links, so no two pages open alike, a post as its
blog (`src/lib/place.ts`). A figure bleeds past the column to the
screen's edge on its outer side, its caption toward that edge, a gutter
in from it and at most 5rem past the column. A section
that asks with `ghost` is numbered among those that do, 01 on, as a
ghost numeral: the display face's thinnest weight, huge and faint behind
the section's words, out toward the screen's edge on their outer side, a
gutter in from it and at most 6rem past the column. A heading may mark its closing part with stars,
`*like this*`, set thin, and break its line where it writes `\n`; it
never breaks a hyphenated word at its hyphen. At 56rem and wider the
hero's words take three fifths of the width and its figure the rest, as
the figure bleeds past the edge and overhangs; the hero's heading is
sized by its column, so its longest word fits and a short one never
stands on a line alone.

Under 56rem a section stacks, whatever it holds: its words over its
figure, a band's words over its diagram or its icon, the icon smaller.
A section's words are a container (`container-type: inline-size`), so
what they hold lays itself out by their column's width, not the
screen's: a list's two columns fold to one, a ruled list sets each
title over its words, the contact form's name over its email, and a
portrait keeps a third of the column. Everything a finger presses, a
link of the header, the menu, the footer or a credit, a cell, a tick,
is at least 44px tall.

A section's ink is set on it, so what its body places, its actions, its
forms and its ticks, takes it, and a band hands its lists the four other
inks. Its anchor is its heading's words, lowercased and joined by dashes,
or its `id`. A component placed wrongly fails the build, saying what is
wrong, where, and what would fix it (`src/lib/refuse.ts`): a band with
neither a diagram nor an icon, or both, or a photo; a section with a
diagram or an icon; a diagram or a photo the site does not have.

A component reads the same however its source is laid out: an
`Action`'s label written on its own line, which MDX makes a paragraph,
is unwrapped, and an `Item`'s words set alike either way, so a
formatter may lay the file out as it likes ([formatting](#formatting)).

## The lists

A `List` holds `Item`s (`List.astro`, `Item.astro`), each its `title`,
after it, where it names `href`, a small Phosphor icon linking out in a
new tab, `link` its name (`arrow-square-out` unset), in the muted ink
until hovered and read aloud as the title,
under it its `subtitle` where it names one, a person's role set as a label,
and its words as markdown, under the list's `heading` where it names one,
which names a group, as a team's advisors after its members: well clear
of what stands before it and close over its own items, so two lists in
one section read as two groups. A list takes the inks in a turn drawn
from its words, or from its `seed`; the lists of one section share one
turn, each after the first starting where those before it end, so the
section's items never repeat an ink before all five have shown: at
build, `chain` in `src/lib/sections.ts` gives them the section's seed
and each its `start`, the count of the items written before it. The
list is laid out by its `layout`:

| Layout | What |
|---|---|
| `column` | cells down the page, each beside its title and words; the default |
| `row` | cells side by side, each over its words, as many to a row as fit |
| `grid` | cells in two columns, each beside its words, one in a narrow column |
| `ruled` | no cells: a title and its words in two columns every row shares, a rule under each; in a narrow column the title over its words |
| `steps` | no cells: a large thin numeral in the item's ink over its title and words, in two columns, one in a narrow column |

The items take the five inks in turn however many there are, four on a
band, which leaves its own out. Each list's turn starts where and runs
in the order its own seed draws (`shuffled` in `src/lib/place.ts`): its
`seed`, or, unset, one from its items' words, never their tags, so the
dev server and a build agree; a list that wants another order is given
a `seed`. A cell is the brand's, seeded by the
item's place or its title, and holds the item's number where the list
is `numbered`, its Phosphor `icon` (the regular weight) in the paper,
or a person's portrait, `photo` ([the people](#the-people)); else it is
bare. On a wide screen, a section whose list stands side by side,
`row`, `grid` or `steps`, or that holds a form, gives its words half
the width beside its figure.

## Bands and actions

A band's edges are a rounded outline in its own box (`src/lib/edge.ts`,
which `Block.astro`, the layout every section shares, clips the band
by), a few long edges meeting at wide turns rounded by the brand's own
corner, its corners at the screen's sides standing past it. Each band's
bends are its own, drawn from its seed by the brand's seeded `rng` and
the same on every build: its top rises to a crest and its foot dips to
a trough, each somewhere along the width and well apart from the other,
so no two bands lean alike. The outline is a CSS `shape()` whose top
edge is measured down from the band's top and its foot's up from its
foot, each as deep as the band's height makes it but never deeper than
`--reach`: past any wide band's height, so a wide band is cut as its
outline stretched over it, and 28rem under 56rem, where a band stacks
and grows tall, so its edges never sink into its words. A browser with
no `shape()` clips the band by the same outline as an SVG clip path,
which stretches with it.

A band is a strong ink, its words and its diagram light on it: the
sage a deep shade of the success ink's hue, `--band-a`, and the coral
the error's, `--band-b`, each with its light ink, `--band-a-ink` and
`--band-b-ink`, mixed from the brand's inks in `Base.astro` and deep
enough for light text in either theme. It draws the diagram its
`diagram` names, from `@cella/diagrams`
([its language](../../packages/diagrams/index.md#the-language)), light
on its colour, its glyphs' rings and its labels' halos the band's own,
under it the mark every diagram wears, on the band's outer side. Its
diagram keeps 22rem beside its words on a wide screen, and a diagram
drawn under 440px wide sets its labels larger in its own units, so they
still read.

A band may hold, instead, the Phosphor icon its `icon` names
(`BandGlyph.astro`, `src/lib/glyph.ts`): the filled glyph engraved as a
photo is, cut from rippled lines that swell and thin down it, their
phase the band's own by its seed; large and faint in the band's light
ink, behind its words, which then take their column as a section's
alone would; running off the band's far side and turned away in
perspective, the turn mirrored as the bands trade sides; on a narrow
screen, fainter still, at the band's foot.

A row of `Action`s is a row of cells (`Actions.astro`): side by side,
their tops and feet aligned, each pair sharing a slanted edge cut by one
gutter and the row's two ends bulging, the `primary` one solid in the
section's ink and the rest a wash of it; on a band, the band's light ink
and a veil of it. The cells' shape is the brand's (`actions.ts`), which
the shell's buttons wear too. A small script draws the cells once the row is laid
out and again when it changes size; before it, and with no script, each
link is a plain rounded fill. A hovered or focused cell swells a little.

The page is the panel, an off-white in the light theme, under a wide
grid of the text's ink at a breath of strength, 15rem squares (9rem on
a phone) with a short plus where its lines cross, and the panel's grain. Every value is the brand's: its
roles, its five inks `--p0` to `--p4`, mixed for the grid, the glass and
the bands, so a change of `house.json` restyles the site with `cella
brand` and nothing else. Headings are the display face, Urbanist; the
rest is the text face, Inter. The favicon is the brand's.

The layout sets the theme the visitor chose before the first paint,
from `localStorage`; with none it follows the system's, as the tokens
do. The toggle shows a moon in the light theme and a sun in the dark,
both Phosphor duotone; a press wears the other theme and remembers it,
and a press back to the system's theme forgets the choice.

## Figures

A section's figure is a vendored photo ([photos](#photos)) as a **line
engraving** in one of the five inks, cut into a **cluster** of the
brand's cells (`src/components/Engraving.astro`): a `Hero`'s or a
`Section`'s `photo`, `caption`, `alt` and `ink`, the ink the page's turn
unset.

The engraving (`src/lib/engrave.ts`) is rippled horizontal lines that
swell with the tone, a hairline even in the lights, as a burin leaves,
and never quite meet in the shadows, cut at 1600 pixels. The browser
shrinks a mask by sampling it, so a pattern near its pixel pitch beats
into moiré: the lines keep a pitch of 8 pixels, over four on a desktop
figure; a line covers at most 0.86 of it, so a gap survives the shrink;
and its edge is soft over 0.3 of it, a profile with little above its
own frequency to alias. No crossing hatch, which wove a lattice with
the lines. It is cut once, at build,
into a mask whose alpha is the ink's coverage, an eight-level palette
PNG of a few hundred kilobytes, its own file
`/engraving/<photo>-1600.png` made by the static endpoint
`src/pages/engraving/[key].png.ts` and cached by the browser as any
image; kept in the site's ignored `.astro/engraving/` by the photo's
modification time and a version `engrave.ts` bumps when it changes how
one is cut, so the dev server, a restart and a build each reuse it. The
page lays the mask over the print's paper, `--print-paper`, washed with
a sixth of the ink, and colours it `--print-<status>-deep`, so a change
of ink is CSS, the same in either theme, as a print is a physical thing.

The cluster is the brand's (`cluster` in
[the brand](../../packages/brand/index.md)): a power diagram whose cells
follow a power law, a few large and a long tail of small toward the rim
and a tail that points back to the words, its edge a lobed blob, never
the box. Its largest cells hold the photo's **focus**
(`src/lib/focus.ts`), what the photo is of: each region whole and
centred in one, the cells shrinking away from it. The focus is the
sidecar's where it names one ([photos](#photos)); otherwise it is found
at build, in tiers, by the detectors of Human (`@vladmandic/human`),
their weights shipped in its package and run on TensorFlow's WASM
backend, offline and with no native build: the faces in the photo with
the people no face was found on, then its hands at work, then its
people alone, and last the peaks of its **interest**
(`src/lib/interest.ts`), a 64-cell-wide grid, 0 to 1, of the energy of
its edges, its local contrast, how like skin its colour is and how far
its colour stands from the photo's own, weighed toward its middle,
blurred broad and normalised, a peak that would overlap a stronger one
left out. A face the detector is unsure of counts only on skin and held
by a person found round it, so a cup, a watch or a map is no face; a
person whose box runs off the photo's top has no head in it. What is
found is kept in the ignored `.astro/focus/` and `.astro/interest/` by
the photo's modification time and a version, as the engravings are,
then laid over the figure's box as the photo covers it. A figure holds
the best tier its box shows one of the leads of, a face, a hand, a
person or a peak: a region shows when its middle lies inside the box by
a quarter of its radius, and one a third the size of the largest shown
is left to the small cells, as a crowd behind the subject is. So a cut
that loses a photo's faces to its edges holds its hands, a face is
never cut by a gutter, and the plain background breaks small. The figure's SVG
(`src/components/Cut.astro`) clips the print by the cluster and shows
the box only from its highest cell to its lowest, so no bare paper
stands between the cells and the caption. Each
section's cluster is seeded by its page's and its own name, so it is
the same on every build. A figure that bleeds left is cut twice, the
second cut bleeding right: stacked under its words under 56rem, it has
no words beside it to point its tail to, so it wears the second cut and
bleeds right, as the hero does. Under the figure, at the screen's
edge on the side it bleeds to, a gutter in from it, and quiet, its
caption in the display face over the credit Unsplash asks for, dimmer
still, a small spaced label: the `site` entry's photo
credit, the photographer's name linked to their profile and "Unsplash"
to the photo's page.

An **avatar** (`src/components/Avatar.astro`, `src/lib/avatar.ts`) is a
photo and its words as one figure: the engraving cut into a lobed
cluster of the brand's cells round its focus, the brand's ordinary
cluster, and laid over its foot corner (the brand's `avatar`) a panel
round its slot's words, a raised surface washed with the photo's ink:
one convex cell of six to eight sides, its top and its foot level so
the words never read crooked, every corner obtuse, about a third of a
pitch clear of the words all round. The bounds of the cluster and the
panel overlap by about a third of the panel's (the brand's `OVERLAP`,
0.36), and the
avatar's box is the bounds of both. Every cell is cut a gutter clear of
the panel, as the cells keep a gutter from each other, so the cells
meet the panel along its edge as they meet each other; what the cut
leaves too small or too thin is left out. The panel stands at the
cluster's foot corner on `side`, `right` unset: while the avatar is at
least 40rem wide, 0.6 of its width by 0.6 of its height over the
cluster's corner, two squares corner to corner; where it is narrower,
three quarters of its width and the height that makes the same
overlap, so it stands mostly under the cluster and the column still
holds its words. The brand lays
the panel at the foot right, and the avatar mirrors the cells, never the
photo, mirroring its focus into the brand's way round so the focus is
seated clear of the panel on either side. The words' sizes follow the
avatar's width, as the panel does, so they fit it at any width, within
least sizes that stay legible. The photo lies whole under the cells,
covering the cluster's box, slid as far as it overhangs to put its focus
up and away from the panel's corner. It is seeded by `seed`, so it is
the same on every build.

## The forms

A section's body places a form by its name, `<Signup />` or
`<ContactForm />`, its words the `site` entry's `[signup]` and
`[contact]`:

- **the sign-up** (`Signup.astro`), compact, as the home page's Join
  band holds it: the email field and the button as one row of cells,
  the field plain ink and the button the section's, and a box a coop
  that might pilot ticks, in line with the field's words. It posts to
  Listmonk's public form on the site's own domain,
  `PUBLIC_SIGNUP_URL` (`/subscription/form`), naming the lists by
  their ids: the newsletter always, `PUBLIC_SIGNUP_LIST`, and the
  pilot's where its box is ticked, `PUBLIC_PILOT_LIST`. Listmonk sends a
  confirmation before anyone is on a list (double opt-in). The lists,
  their ids and Listmonk live on the production host
  (`hosts/prod/production/` in the workshop).
- **the contact form** (`ContactForm.astro`), as the contact page holds
  it: a name and an email side by side, one over the other in a narrow
  column, a note, a box for the
  newsletter, ticked at first, and one for the pilot, sent as `list` and
  `pilot`, and the button, one cell in the section's ink. Its fields are
  plain rounded fills of the text's ink over the paper. It posts to
  `PUBLIC_CONTACT_URL` (`/message`), the production host's contact
  endpoint, which keeps the message, mails it to the inbox and
  subscribes its sender to the lists its boxes tick. It carries a
  trap, `website`, a field set off the page and out of the tab order,
  so no person fills it and a bot does, and sends with its fields
  `held`, the seconds the page was open: the endpoint drops a message
  that fills the trap and holds one sent unstamped or within a few
  seconds, answering a bot as it answers a person. A form sends its
  fields URL-encoded, as an HTML form does.

A tick box is `Check.astro`: a rounded square outlined in ink, filled
with the button's ink and ticked once checked. On a band, cells, fields
and ticks take the band's light ink. Each form posts itself in the page
(`src/lib/send.ts`), so the page stays put: once sent it clears and
says what came of it, failed it says so; with no endpoint set, as in
the dev server, it sends nothing and only shows what it would say. So
a release refuses a form that posts nowhere, naming what to set or
telling the page to drop it, rather than tell a visitor it sent.

Outside production a form sends no mail to an address outside
cella.coop: a sign-up or a message reaches Listmonk or the contact
endpoint, which mail it, so a test from the dev server, a preview or a
local build given an endpoint would mail a stranger. The release alone
is production, which it says by `PUBLIC_SITE_SCOPE=production` beside
its endpoints, never by the host the page is served from. Every other
build refuses, before anything leaves, a send whose email field holds an
address whose domain is not cella.coop, a subdomain's among them, and
says so in the form's status, naming the address and the fix: an
address such as `hello+test@cella.coop`. That message is the build's,
never shown in production, and no text of the site's.

## The address

The site's email address, `email` in `site.toml`, shows in the footer
under the site's line and wherever a page places `<Email />`
(`Email.astro`, `src/lib/email.ts`). People see it whole and can copy
it; the page's source never holds it whole: a few digits the page hides
stand between its parts, so a harvester reading the source takes a
broken address, and its `mailto:` link is written from the address
encoded once the page runs. A page that places `<Email />` with no
address in `site.toml` fails the build.

## The card

Every page a build keeps has a **card**, the picture a link to it shows
where it is shared, 1200 by 630 (`src/lib/card.ts`, served at
`/og/<page>.png` and `/og/blog/<post>.png`): on the dark ground, the
lockup, and under it the page's hero as it opens, its eyebrow, its
heading, its thin parts thin, and its summary, the page's
`description` or the site's; beside them its photo engraved small and
cut into the brand's cells round its focus, bleeding off the right
edge, in the hero's ink, or the mark where it has none. A post's card
is its date, title, summary and cover, in its own ink. The words are
the brand's faces set as outlines (fontkit, from the brand's variable
WOFF2s, decompressed one at a time since wawoff2 garbles two at once),
so a card is drawn the same whatever fonts the machine has. The head
of every page names its card in Open Graph's tags and Twitter's
(`src/lib/meta.ts`), its addresses absolute under `https://cella.coop`;
a page with no card of its own, as the asset library's, names the home
page's. A draft page has no card, as it has no page.

## The assets

`/assets`, `src/pages/assets/[...path].astro`, is the asset library,
in the dev server alone: its `getStaticPaths` gives no path in a build,
so no build has it, and only the footer links to it, at its
bottom-right corner in the dev server alone. It wears the
site's header, its links the library's parts and its lockup leading to
the library's index, and the site's footer (`src/layouts/Assets.astro`).
Its index leads to its parts, `src/lib/assets.ts`'s `PARTS`, each a page
of its own, its body in `src/components/assets/`:

| Page | What it shows |
|---|---|
| `/assets/photos` | every vendored photo as the site engraves it, the five inks in turn, so no two in a row share one; hovering one shows a toolbar of the five inks, and a press wears that ink, a change of colour alone since an engraving's lines are the same in any ink; a press on a photo opens it large in its ink |
| `/assets/interest` | each photo a figure wears, `diverse-group-of`, `unknown-persons-using`, `people-working-on`, `group-of-people`, `person-holding-pencil` and `people-raising-their`: the photo with every region found in it drawn over it, a face's, a person's and its detail's each in its own ink and the focus its figures hold solid, named by kind, place, radius and score, and `sidecar` or `found` by where its focus comes from; beside it the figure as the site cuts it, at the hero's aspect, 1.3, and a section's, 1.2, bleeding right, its focus outlined over its cells |
| `/assets/cutouts` | every photo of the library cut as the site cuts it (`Engraving.astro`), its cells placed round its focus, in the five inks in turn, each photo's seed its name's; two buttons that follow the page choose its cut, as a section beside its words wears it, 1.2 wide to 1 tall, or as a stacked figure on a narrow screen, 1.9 to 1, and its side, bleeding off the screen's right edge or its left, as a page's figure does; the choice is kept in the browser |
| `/assets/diagrams` | every diagram, on the paper as a post's figure shows it and on each band, light on its colour |
| `/assets/icons` | every icon the site draws, the toggle's, the menu's and the library's own, in every role |
| `/assets/components` | the site's components, each by its name |
| `/assets/people` | every picture in `src/people/` ([the people](#the-people)) as it is, and beside it the portrait the site engraves from it, `/portrait/<name>-480.png`, each by its name |

Its only words are the assets' names, identifiers the copy check
passes, so it holds no copy.

## The text

Every word the site shows lives in its text, in two places laid out
alike: the operator's, `src/content/`, and an agent's **drafts**,
`src/drafts/`. A page is the operator's file whole once it exists, and
its draft, whole, only where they have written none; a draft is a
complete page and goes once the operator writes theirs, so deleting
their file deletes the page rather than bringing a draft back. The
site's shared text, `site.toml`, is read as the operator's file with its
draft laid under it, field by field (`src/lib/text.ts`): a field the
operator wrote wins whole, a table merges key by key, and a field
they left out is the draft's. The text is TOML throughout, as every doc
in the repository is: `site.toml`, and each page's and post's
frontmatter between `+++` lines.

| Collection | Where | What it holds |
|---|---|---|
| `site`, `siteDrafts` | `site.toml` | what every page shares: the site's title, description and tab title, the header's links and its call to action, `[cta]`'s `label` and `href`, the menu's label, the theme toggle's label, the footer's line, home link and disclaimer, the blog's labels, the `by` before a post's authors, the `updated` before the day it last changed, the `contents` heading its headings, the `draft` standing where a draft post's date would, the `history` over its versions, the `version` before an older one's time and the `latest` linking it to the post, the forms' words, the mark a diagram wears and the credit under a photo |
| `pages`, `pageDrafts` | `pages/<name>.mdx` | a page a file: its `title`, its `description` and whether it is `unlisted` or a `draft` in its frontmatter, and in its body the components it places ([the layout](#the-layout)); `home` is `/` and `blog` heads the blog |
| `blog` | `blog/<name>.mdx` | one post a file, the operator's alone: its title, summary, authors, a `date` only where it backdates the day git says it was published, its cover (`photo`, with `caption`, `alt` and `ink`, engraved beside its title as a page's hero's) and whether it is a draft post, which shows in the dev server and is left out of the build; its body places what a page's may |
| `versions` | `.astro/versions/<name>/<stamp>.mdx` | a post's older versions, written by the build from git, never by hand ([a post's versions](#a-posts-versions)) |

A page's frontmatter and a merged `site.toml` are held to their schemas
(`src/schemas.ts`), and one missing a field fails the build, naming the
file, the field, and where to write it.

**An unlisted page** (`unlisted: true`), such as a pitch sent by its
address alone, is kept from search engines (`noindex, nofollow`), and
the build fails while the header's links, and so the footer's, link it.

**A draft page** (`draft: true`) shows in the dev server alone, as a
draft post does: a build leaves it out (`held` in `src/lib/text.ts`),
and its links leave the header and the footer, so a page in progress
stays in the text and keeps being written. The blog's page held holds
its posts too, its index a rest route of one path so a build can leave
it out.

**A post's dates** are git's (`src/lib/history.ts`), read once a build.
It is published at the first commit along its file's history, oldest
first and across renames, whose frontmatter does not say `draft`, and
updated at the newest commit that changes it; the post shows `Updated`
where that falls on a later day. Both are author dates, which a
cherry-pick or a rebase keeps where it resets the committer's. A root
commit dates nothing, since a repository restarting from one holds
every file at once on the day of the restart. A frontmatter `date`
overrides the published day, to backdate a post. A draft has no date:
where one would stand, on its card, its hero and its share card, it
shows the blog's `draft` word, and it follows every dated post on the
blog's page and in the turn of the posts' inks, so a draft never moves
a published post's ink. A post no commit publishes but not a draft, one
only in the working tree, is dated the day of the build, and a release
refuses it. A build in a
shallow clone, or where git cannot read the history, fails rather than
date a post wrongly.

An item's title reads inline markdown (`src/lib/inline.ts`, `marked`):
**bold**, *italic*, `[links](…)` and `code`, no blocks; its words are
markdown. A heading keeps its own convention, its stars setting a part
thin.

## A post's versions

A post's **versions** are its file as each commit since its publication
held it (`src/lib/history.ts`, `src/lib/versions.ts`): the commit that
publishes it is the first, and each later commit whose file is
published and whose text changed is another. A draft's commits, before
its publication or between two of its versions, are never one, and a
rename alone is none. A post with a single version, unchanged since its
publication, shows no history.

Its hero holds its **history** (`src/components/History.astro`),
newest first under the `site` entry's `history`: each version's day and
time, a link to it, the one being read marked and no link. On a screen
90rem wide or more, 1440px, it stands in the left gutter, out of the prose's
column, its top level with the hero's date and held to the height of
the hero's words, scrolling within them where it is longer, so it meets
neither the hero's cover, on the right, nor a band below; a thin rail
with a ringed mark at each version, the one being read filled, in small
type and the text's muted ink with tabular figures, a hovered link
taking the text's ink and nothing else. It scrolls with the page,
never sticky. On a narrower screen, where the gutter has no room for
it, it is a row of stamps under the byline, under its word.

A version's time is Paris's, CET or CEST (`Europe/Paris`), whatever the
zone of the machine building it, so every build names a version alike:
`20 Nov 2026` over `20:19 CET`. Its address is
`/blog/<name>/<stamp>/`, the stamp its day and minute in Paris,
`2026-11-20-2019`, numbered on, `-2`, where an earlier version of the
post took that minute, so a version's address never changes once given.
The newest is the post itself, at `/blog/<name>/`.

Each older version is a page of its own
(`src/pages/blog/[post]/[version].astro`), rendered by the post's own
page from what its commit held, its title, summary, cover and body as
they were, through the same components and the same section placing.
The build writes each one, `git show <commit>:<path>`, into the ignored
`.astro/versions/<name>/<stamp>.mdx`, rewriting only what changed and
removing what no post holds now, and the `versions` collection reads
them with Astro's `glob` as the posts are read, its frontmatter a
post's, with any field a later schema dropped set aside rather than
refused (`src/content.config.ts`, `src/lib/sections.ts`). Its hero says
it is older, `version` and its time, with `latest` linking the post, and
shows no `Updated`; it is kept from search engines (`noindex,
nofollow`), names the post as its canonical, and is listed by neither
the blog's index nor any other page but its post's history. The dev
server writes the versions as it starts, so a new commit shows in it
after a restart. A post whose history git cannot read has no versions,
and its dating then fails the build ([a post's dates](#the-text)).

## Formatting

`cella site fmt` formats the text and the drafts with Prettier, by the
site's `.prettierrc.json`, which an editor formatting on save reads too;
`--check` names what it would change. The operator runs it on their own
text. A component reads the same however its source is laid out
([the layout](#the-layout)), so formatting changes no word on a page.

**Drafted text is marked.** In the dev server, Alt+Shift+D underlines
dotted, in the info ink, every element whose text a draft supplied, so
the operator sees on the page what is not yet theirs, and hides it
again; hidden at first, the choice kept in the browser. `cella site build --release`
refuses an entry that still shows a draft's text, naming it and its
drafted fields, so a release is every word the operator's; a plain
build, as `cella check site` makes, shows drafts and marks nothing.

A page or a layout holds structure and no prose: it reads the text and
lays it out. `cella check site` refuses a page, layout or component of
the site that holds a word of copy, a string literal or a text node
outside the text, beyond what is plumbing: an `id`, a class, a path, a
`lang`, an `aria-*` attribute naming an element that the text labels,
or a string of numbers and spaces, as a viewBox's. An attribute whose
value the page renders as its content, `set:html` and `set:text`, is
never plumbing: its value is read as a text node is, a literal or the
strings of an expression, so `<p set:html="A sentence." />` fails as
`<p>A sentence.</p>` does, and markup the page takes inline, as the
lockup, comes from an import.

A post's body is MDX, so the text places the site's figures where it
reads, by name and without an import: the renderer hands every post the
site's components ([its figures](#its-figures)).

## Its figures

A post's body places a figure by its name, with the components the
renderer hands it:

- **`<Diagram name="…" />`** renders the diagram of that name from
  `@cella/diagrams` inside a `<figure>`, its `alt` its `meta`'s, and
  under it the mark every diagram wears: the `site` entry's diagram
  label, "AI-generated", in the muted text with Phosphor's sparkle, run
  out toward the screen's edge on the diagram's outer side, `edge` (`r`
  unset), a gutter in from it and at most 5rem past the column, the
  sparkle outermost, which the wrapper always prints and no
  prop removes. On the paper its particles take the
  status tones; a band's, `band`, are its light ink alone. A name the
  diagrams do not list fails the build, naming it.
- **`<Photo name="…" alt="…" print="…" />`** renders the photo of that name
  from `src/photos/` through the brand's print at build time
  (`printFile`, [the print](../../packages/brand/index.md#the-print)):
  `print` names any of `PRINT_STYLES`, `house` the five-ink halftone
  unset, or `none` for the photo as it is: an image file the build
  emits, `/photo/<name>-800.jpg`, at the print's width, 800 pixels, made
  by the static endpoint `src/pages/photo/[key].jpg.ts` and never
  inlined into the page's HTML, so it loads lazily. `alt` is the operator's
  description in the post's text, used by both the print and the
  unprinted image. Under it, the credit Unsplash asks for. The credit is
  always printed; no prop removes it.
- **`<Icon name="…" role="…" />`** draws any of Phosphor's duotone
  icons by its name, from `@phosphor-icons/core`, inline at build
  time: its line in the role's text colour, `--<role>-text`, and its
  duotone layer in the role's soft colour, `--<role>-soft`, a role one
  of the status hues (`success`, `error`, `warning`, `info`, `help`)
  or `accent`, the text's own colour unset. The duotone layer retains
  its full shape in the soft colour, rather than multiplying the soft
  token's alpha by Phosphor's default 0.2. The icon is decorative and
  carries no client script. A name Phosphor has not fails the build,
  naming it.
- **`<Figure>`** composes them: a `<Photo>` with icons laid over it or
  beside it, `<Figure photo="…" alt="…" print="…" layout="over|beside">`
  with its `<Icon>`s as children, at the corners or the edge its layout
  places them, and the photo's credit once under the whole. A figure
  holds exactly one photo and any number of icons; it works in both
  themes. The build-only fixture under `test/` exercises both layouts
  in both themes, and an unprinted photo: `cella check site` builds it,
  and fails where it does not build, where it builds with an icon name
  Phosphor lacks, so every gate rejects an unknown icon, or where its
  HTML inlines a photo; `cella site screenshots` takes its
  four screenshots, over and beside, light and dark, which show the
  figure without adding any text or publishing a fixture photo.

## Asides

An aside, `src/components/Aside.astro`, is a note in the margin of a
page's or a post's prose: an example, a source or a technical sidenote.
The text writes it right after the paragraph it belongs to,
`<Aside title="…" href="…">…</Aside>`, its title and its link to a
source both optional, its title the link where it names one. On a
screen 992px wide or more it takes no room in the column: it stands in
the margin, 2rem past the prose's text and 16rem wide, level with the
paragraph before it, and one that would overlap the note before it
stands 16px under it instead, placed by a small script once the fonts
have loaded and again on a resize. On a narrower screen it is an inset
note in the column under its paragraph, on a faint wash with a rule at
its left. In the margin or in the column, the paragraphs around it keep
their rhythm, as if it were not between them, and its script stays
inside it, so it never comes between them either. The build-only
fixture's `/test/aside` places asides beside filler prose, two close
enough that the second stands under the first, with a band and a post's
contents.

A post's content stands 6rem further in than the header's, its
`--wrap` 64rem against the site's 76rem, which leaves its contents room
in the left gutter and its asides room in the right one.

## Pull quotes

A pull quote is written once, where its words stand in the prose: the
text wraps them, `<PullQuote icon="…" ink="…">…</PullQuote>`, inside
their paragraph, and there they read as ordinary prose, unmarked
(`src/components/PullQuote.astro`). The build places a quote band
holding the same words, `<Band … quote>`, with no label under them,
since they are the page's own, or its `cite` where they are another's;
its `icon`, `diagram` and `ink` are the band's, `icon` the quotes where
it names neither (`src/lib/pull.ts`, a Vite transform of the source run
before the sections are numbered, so the band is numbered as any band
is). A pull quote naming a `heading`, which it would not print, or
holding no words, fails the build; a band with no heading takes its
anchor from its place, as its outline does.

Its band stands at a boundary between the page's top-level blocks,
picked by one rule. A slot is never the first, so never straight under
the hero; never the last, so a band never closes the page, whose own
words should; never beside a band, nor beside another pull quote's band;
never before an aside, which belongs to the paragraph before it; and
ideally not right after a heading, with two blocks of reading, its
paragraphs, lists, code and sections, between it and its words. Of
those it takes, in turn: before its words in their own section, the
nearest, so it teases what is coming; after them in their section, the
nearest; before or after them in another section, the nearest, before on
a tie; and, last, the end of its section where a later one follows, or right after its words,
which the build warns of, naming the quote. With no slot clear of a
band, it fails. A page's pull quotes are placed in the order they are
written, each in a slot of its own. A post's older versions go through
the same transform. The build-only fixture's `/test/pullquote` places
two, one before its words and one after them.

## The people

A person's picture is `src/people/<name>.jpg`, their own, so it carries
no credit sidecar. An item of a list of cells names it, `photo: <name>`,
and its cell becomes the portrait: the picture cut square round its
most telling part, engraved as a figure is but coarser for its small
size, at 480 pixels, in a deep shade of the item's ink on the print's
paper washed with it, and clipped to the cell, larger than an icon's:
a third of the column it stands in, 5.5rem to 12rem.
Each portrait is its own file, `/portrait/<name>-480.png`, made by the
static endpoint `src/pages/portrait/[key].png.ts` and cached as an
engraving is.

## Photos

A photo is vendored, never linked: `cella site photo add <unsplash
url>... [--name NAME]` downloads each into `src/photos/<name>.jpg`, at
most 1600 pixels wide, the width a figure's engraving is cut at, its
name the first three words of the page's slug unset, numbered where one
is taken, `--name` naming a single one, with a sidecar `src/photos/<name>.json`
holding what its credit needs: the photographer's name and their
profile's URL, the photo's page, its Unsplash id and the licence, the
[Unsplash License](https://unsplash.com/license), which lets the photo
be modified, as the engraving does. The photos are picked on Unsplash's
own site, which spends nothing of the API, and vendored in one run: a
page a sidecar already credits is skipped before Unsplash is asked
anything, and each new one costs two requests, its credit and the
download its guidelines ask to be told of. The two credit links carry
`utm_source=cella` and `utm_medium=referral`. With an Unsplash access key in
`UNSPLASH_ACCESS_KEY` or, unset, the development secrets'
`unsplash_access_key` ([secrets](../org/core/shells/cli/index.md#secrets)), the task reads the photographer through
Unsplash's API and calls the photo's download endpoint, as the API's
guidelines ask; with none, it reads the page's public image and asks
for the name and the profile's URL on the terminal. A page that refuses
automated reads needs an access key. A sidecar may also name the
photo's **focus**, `"focus": [{ "x": 0.5, "y": 0.4, "r": 0.08 }]`, the
regions its figures' largest cells hold, each its centre in fractions
of the photo's width and height and its radius in fractions of its
width, which replaces what is found in it ([figures](#figures)); it is
the operator's to set where what is found is wrong, and
`/assets/interest` shows both. `cella check site` refuses a photo without its
sidecar, a sidecar missing any field or with a focus not a list of such
regions, an image wider than 1600 pixels, and a `<Photo name>` naming
none.

## Whose words

The text is the operator's, written by hand; an agent writes
`src/content/` never, and drafts only in `src/drafts/`, which the site
marks as drafted until the operator writes over it ([the text](#the-text)).
Three guards hold `src/content/`, each routable around:

- **The settings.** `.claude/settings.json` denies `Edit`, `Write` and
  `NotebookEdit` on `apps/site/src/content/**` to every Claude session
  started in the repository, and its `PreToolUse` hook, a script under
  `tools/` with its own tests, refuses a shell command that writes,
  moves, removes or redirects into a file there, as it refuses an
  `Edit`, `Write` or `NotebookEdit` of one. It refuses the same done
  to a directory that holds the text: an `rm -r`, `mv`, `find -delete`
  or `rsync --delete` of the text's directory or of any directory
  above it, the repository's root among them, git's `rm -r` and `mv`
  too, and an `mv` or `cp` that lands on one; a `git restore`,
  `checkout` or `clean` whose pathspec holds the text, or a `git clean`
  with none run from such a directory; and a `git reset --hard`, a
  `git stash`, and a `git checkout` or `git switch` forced by `-f`,
  `--force` or `--discard-changes`, while the text has changes git has
  not committed. It reads every pathspec of a `git rm`, before `--` and
  after it, by the same rule. A branch checked out or switched to
  unforced, a git command in another repository, and every
  such command on a directory beside the text, pass. It refuses a
  write and nothing else: a call that names the path without writing there
  passes, a search, a read, a commit message or a message sent through
  corpus among them. Where no `node` is on the session's path, the
  hook looks for one where NixOS keeps it, without starting nix;
  finding none, it refuses only an `Edit`, `Write` or `NotebookEdit`
  of a file there and passes every shell command, the rule holding
  those. It reads the command as written, so one that builds the path
  as it runs goes past it. The workshop's settings run the same hook,
  so it reaches a Claude session started in `cella/` or in the
  workshop's root; Sol's lanes run pi, so for them the rule alone
  holds.
- **The rule.** [AGENTS.md](../../AGENTS.md) says it, and a change that
  needs a word of the text changed drafts it, or says so in its entry's
  Flag.

- **The check.** `cella check` refuses a change, its commits since
  main, the forge's `origin/main` where the checkout has it, where a
  commit that changes a file under `src/content/` was made with an
  agent's help: it carries an `Assisted-by:` trailer, as every agent's
  commit does, and the operator's own commit carries none. Every
  commit names the operator as its author, an agent's as much as
  theirs (AGENTS.md, commits), so the author tells no one apart. The
  refusal names the commit, the agent and the files. Main itself has
  nothing since it, and passes. It runs in the gates, as the first step
  of `cella check site`, so it holds every lane, those that run no
  Claude hook among them. A merge commit is judged by what it changes
  itself, its resolution: the files under `src/content/` that differ
  from every parent, as git's combined diff names them. A merge whose
  resolution rewrites the text is refused where an agent made it, and
  one that only brings commits in passes, each of them judged by its own
  trailer. It guards against an accident, not an attacker: a commit's
  message is whatever its maker writes.

The operator writes the text in their own editor and commits it by
hand, as any commit; a release refuses only what is still drafted. The
forge does not learn who pushed a version for the text's sake.

## How it lands

The operator works on the site and the brand together, in a session on
their laptop that asks the box for site work itself; other sessions
neither flag, hold nor question the site's streams. The site's work
lands as every stream's does, through the kept stream
`site`, which the operator owns and whose merge leaves it standing.
The site session works on it and never pushes main: each of its
commits is one change, carrying its `Change-Id:` trailer, so the queue
hands each out, in the stack's order, once it is built and approved. A
build lane takes it as it takes any built change: it gates the change
by the `gates` flow at its commit and proposes its version by its
release, `corpus change release --entry`, one change a turn. The merge
queue lands it, as it lands every change: it trials the version
composed with the versions ahead of it in its train, by the same
`gates` flow, and merges it once it passes and is approved; a conflict
or a red trial returns it to the stream
([gates](../org/core/shells/cli/index.md#gates)).

It lands once the operator approves it. Their push of a version is
that approval, said by record on the version, in their words, by the
session that pushed it for them (`corpus change review <id>@<n>`),
since the forge does not yet record who pushed
([whose words](#whose-words)). The merge queue then merges it into
main, and `site` stands on the merge for the next piece of work.

A release is `cella site release`, run on bacillus, and only it puts
the site live. It builds main's head as the forge holds it, never a
working tree or another branch, with `--release`, so it refuses any
text a draft still supplies; it builds in the checkout it is run in,
whose whole history dates the posts ([a post's dates](#the-text)); it syncs the build into a new directory
under the production host's `/var/www/cella.coop/`, named by its
commit, and swaps the `current` link to it. It writes nothing where
what `current` serves holds the same site, brand and diagrams, and it
keeps the last three builds, so a release is undone by swapping the
link back to the one before.

It reaches the host by ssh, as `production`, which bacillus's ssh
config names for the forge's user alone, `git`. The host takes that
user's release key as its user `site` for two requests and nothing
else, no shell, no terminal and no forward: `served`, which answers the
commit `current` names, and `release <commit>`, which unpacks the build
sent on its input and swaps the link. The key, made by hand at deploy
and never committed, can do no more than put a site live (the
workshop's `hosts/prod/production/index.md`, The site).

A site change a build lane lands, structure, a component or a
diagram, comes through its own stream as any change does, and touches
no file of the text.

## Running it

| Command | What |
|---|---|
| `cella site dev [--port PORT]` | Astro's dev server on `http://localhost:4321` by default, reloading on every change to the site and to the brand's generated files; a change to the brand's model, `packages/brand/src/`, as its clusters, takes a restart, since Vite keeps the package's modules it loaded |
| `cella site build [--release]` | the static site into `apps/site/dist`, its pages, its styles, its engravings and the brand's fonts and images, ready for any static host; `--release` refuses any text a draft still supplies |
| `cella site release` | the release build of main's head live at `https://cella.coop`, in a directory of its own with the `current` link swapped to it, or nothing where cella.coop serves the same site already ([how it lands](#how-it-lands)) |
| `cella check site` | the text check (`tools/site-text-check.mjs`, each commit since main that changes `src/content/` the operator's own, carrying no `Assisted-by:` trailer, [whose words](#whose-words)), the copy check (`tools/site-copy.mjs`, each page, layout and component read by Astro's parser), the diagram registry and metadata check (`tools/site-diagrams.mjs`, also checking every diagram the text or its drafts name, and the diagrams' vendored glyphs against Phosphor's), `astro check`, the type check of its `.astro` files and scripts, then its build into a temporary directory and the figure fixture's, then the diagrams' type check, by their own `tsconfig.json`, and the site's tools' tests, `tools/_tests/site-*.test.mjs`; a part of `cella check`, and the gates' check of the site, apart from the org's, so a change to the site alone gates in minutes ([gates](../org/core/shells/cli/index.md#gates)) |

`dist/` and Astro's `.astro/` are ignored by git.
