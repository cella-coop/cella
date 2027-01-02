+++
title = "UI"
updated = 2027-01-01
+++

The shell's design system (`@cella/org-ui`): the tokens, the one shell,
page frame, collection component, detail view and drawer, and the
primitives a slice's blocks compose. It is the only package that holds
CSS; `cella check feats` refuses a `<style>` or a `style` attribute in any
other `.svelte` file, so no page or block styles itself.

The shell is dense and calm, inspired by Linear for its lists and
interaction and by Notion's block editor for a record's body. Rows are
compact and headers one row; the keyboard reaches everything; each job
has one component, so every collection shares one view panel and every
record one page; nothing is on screen that does not help the task at
hand. A record's body holds its blocks, and whatever else a slice shows
there is a panel; status and metadata are one quiet line. Choosing among
options happens in a menu or the drawer, and the content shows only what
is chosen. Navigation ideas parked for a design session with the
operator wait in `_corpus/review/2026-10-25/design-session.md`.

## Tokens

The shell wears `@cella/brand` ([brand](../../../../../packages/brand/index.md)):
`styles/tokens.css` imports the brand's `fonts.css` and `tokens.css` and
lays over them only what is the shell's own. The tones, the shades, the
roles, the theme and the type are the brand's, so a change of brand is a
change of its `house.json` and never of this package. Colours are
parametric OKLCH: a tone is a chroma and a hue (`--tone-base`, graphite
paper; the five states, error, warning, success, info and help), a shade
is a lightness mirrored around a midpoint by one sign, `--theme`, so dark
mode is that variable alone, every shade mirrored. The brand has
no accent: the five status hues are the brand, and an action is plain
ink. Components read roles, never shades:

- surfaces: `--ground` under the sidebar, `--panel` under the content
  and its drawer alike, `--raised` for cards and stats on the panel,
  `--float` for floating things, `--sunk` for fields and a segmented
  control's well, `--selected` for its chosen segment, lighter than the
  well in both themes, `--hover`;
- layering: a surface declares the solid colour it is as `--surface`
  and paints that, the page's own the ground, the content the panel
  (`Shell`), a card, a board's tile, a panel, a thread and a group's bar the
  raised step, a board's column the panel a breath toward the text, a
  popover, a select's list and a dialog the float, and a list's, a
  table's or a menu's row under the pointer or the keyboard the hover
  laid solid on the panel (`--hovered`); what sits on it reads it, so a
  `Chip` fills one step from it toward the text (`--lift`, darker in
  light and lighter in dark) and an avatar's ring cuts out in its
  colour, whatever it sits on, and a `Stat`'s tile fills the same way at
  a lighter step, so it stands out on a panel;
- text: `--text`, `--text-muted`, `--text-subtle`; the shell sets
  `--text-subtle` to the muted step, since the brand's subtle step reads
  under 4.5:1 on the ground and the wells and its quiet text is small;
- ink, the roles still named accent: `--accent-fill`, the text's
  lightness in either theme, so a primary button is plain ink with the
  panel's `--on-accent` on it, and `--accent-border`, `--accent-text`,
  `--accent-soft`;
- type: the brand's, Urbanist for the shell's display and headings, its
  buttons and the mark (`--font-display`), Inter for everything read or
  measured (`--font-text`, which the shell reads as `--font-ui`), the
  org's own writing whole, a document's headings and `Prose` included,
  Geist Mono for code (`--font-mono`), self-hosted
  from Fontsource through the brand's `fonts.css`; headings take the
  brand's weight and tracking, the body its weight and leading. The
  shell keeps its own denser scale, `--text-2xs` to `--text-2xl` around
  15px, beside the brand's `--t-*`. There is one heading (`Heading`),
  a panel's, a section's, a card's, the drawer's sections' and the
  record page's Related and Activity: Urbanist at 650, a tenth over the
  small size, a tad below muted (the operator, 19 Nov), in sentence
  case, its icon before it and its count muted beside it; a table's
  columns' labels and a stat's label are quiet sentence case, and
  nothing is set in small capitals. The page's content sets one inline
  padding (`--inset`), a record's column a step more, that its notes,
  forms, properties and figures share with its titles and its tables'
  first column, so a block never sits left of its heading; a panel's
  and a card's own padding is their inset;
- states: a state has one look everywhere, a table's cell, a list's
  line, a card, the drawer, a panel's header: a soft pill with a dot and
  its word (`Badge`, which `Value` draws for a `badge` or a `status`),
  drawn from the kit's own primitives, the dot (`Dot`) in its tone or,
  where the tone has no colour of its own, in an ink seeded by its
  word, or, a status's, its category's glyph (`Glyph`) in the dot's
  place. A badge's tone
  is its state's class, alike in both themes: neutral at rest (a draft,
  closed, voided), accent under way (open, unpaid, submitted, approved
  and not yet paid), drawn as an ink ring with no fill so it never reads
  as an alarm, positive settled, warning wanting attention (overdue,
  suspended), negative refused, failed an operational failure rather
  than a refusal (an import row, a run), told from one by its word;
  positive and negative are the brand's success and error
  (`--positive-*` reads `--success-*`, `--negative-*` reads `--error-*`),
  failed the danger hue, the error a danger button wears too
  (`--negative-*`), and info waits for a state that
  needs it still. The soft fills are
  tints (`--soft`, the brand's `--soft-a`), lighter in dark, so a tone
  shows in its text and never saturates; a state is never told by colour
  alone, keeping its word; a tone's text is never dimmed, since it
  clears 4.5:1 on its tint only at full strength: a calendar entry's
  time wears it as its title does;
- locale: the app's, `locale` in `models/format.ts`, en-GB, or en-US
  and en-CA where the build's country, `country` in
  `models/jurisdiction.ts`, is the United States or Canada, writes
  every day (16 Oct 2026) and is how a date field reads and types one
  (16/10/2026; 10/16/2026 in en-US, 2026-10-16 in en-CA), whatever the browser's language, and
  so does a calendar. An amount is whole
  minor units of its document's currency, `base` (the org's, which `cella registry`
  writes into `models/jurisdiction.ts` from `app.toml`'s jurisdiction, as
  `cella.base()` reads it) unless it names another: `money(minor, currency?)` writes it
  the French way, 1 234,56 €, 5 000 ISK, or in the United States and
  Canada the North American, $1,234.56, formatting its decimal string
  (`decimalOf`, by `places`, the currency's exponent) so no float holds
  it, and `sign(currency?)` is how a form's label names the currency,
  "Amount, €". A money cell of a list, a table, a calendar, an ordered
  list or a board's or gallery's card shows its amount in the currency
  its row names (`currencyOf`); a `Table` of a document's lines takes
  the document's `currency`, which its rows and totals are in
  (`currencyIn`); a column names its own, `currency`, a function of its
  row or one currency its rows share (`cellCurrency`), and a figure, a
  property and a total (`Prop`, `Total`), a `Stat`, a `Tally`, `Bars`
  and a `Sheet` take one too,
  and the base only where neither names one.
  `models/format.ts` is the one place a figure or a date
  is formatted, each a plain helper over a value of unknown shape,
  `—` for one that is none: `count` groups a whole figure by thousands
  (1,234), `percent` reads a figure already in hundreds, suffixed `%`
  (12.5%), `hours` a duration, suffixed ` h` (2.5 h), `exact` a decimal
  as SQL gives it without its trailing zeros, a line's quantity or VAT
  rate (`2.500` reads 2.5), by the string alone, and the three before it
  from the decimal string by
  `Intl`, never through a float, `weekday` a day's
  name alone, short (Mon), `when` a day and its wall-clock time together,
  never shifted by a time zone since the time is the scope's own clock
  (19 Nov 2026, 14:30), and `bytes` a size as a reader reads it (812
  bytes, 24 KB, 1.2 MB), which `FilePicker`'s own `sized` now reads
  under its name;
- shape: the brand's 12px radius on floating things and panels
  (`--radius`), 6px on controls; soft shadows on floating things only
  (`--shadow-float`);
- focus: one ring, `--focus`, on whatever the keyboard reaches, a field
  as much as a button; a focused field keeps the ring with its accent
  border, a table's cell drawing it as an outline (`--focus-outline`),
  where a shadow would be clipped; and nothing sets `outline: none`
  without drawing the ring.


The theme is light, dark or the system's, a cookie the server writes into
`<html data-theme>` before any script runs.

The dev server alone serves a specimen of the shell in the brand's inks,
`/specimens/ink`, a page of no slice that reads nothing, drawn by
`Inks`, where the operator approved landing the site's five pentad
inks (`--p0` to `--p4`) in the working tool (09:50, 14 Nov). Ink marks
identity and the one primary action, and never fills a surface: the
primary button solid in its ink (`styles/base.css`'s `--primary-fill`,
`Button`'s alone, so a secondary action, a checkbox and a date field's
selection stay as they were); a feature's run of collections in its
own ink, in the sidebar's turn (`Shell`); a record chip's icon or dot
in its own, even drawn as a badge (`Chip`, `Badge`); a closed set's
group header bar, a state's (`Group`); and a circle's or a person's avatar seeded by
its name (`Avatar`), as the site seeds its lists — every one landed,
across the app. A secondary action as a wash of the lead ink, the
selected navigation row and the focus ring stay candidates, laid over
the specimen alone until they land too. What stays neutral: tables,
body text, forms and panels. The semantic tones keep their
meanings, so no ink is a state's. The page shows both themes side by
side, and each text on ink states its contrast, every one at least WCAG
AA's 4.5:1 (3:1 for an icon or a ring). The inks are handed out in the
site's turn started at the blue, so the first area's primary action never
reads as a refusal, and one table, `models/ink.ts`, both draws each
role and measures it, so the contrast the page states is the one it
draws.

## Components

- `Shell`: the grid, sidebar · content. The sidebar shows the circle
  the member is in. Its top and foot stay put and only its middle
  scrolls. Its top is the org selector, the org's mark and name,
  followed by the circle's name where the member is in one but the
  assembly, "Lanterne / Web", so the circle they are in is never
  hidden. Its menu lists the scopes the shell serves (one today) with
  their legal names; the org row, whose root is the assembly, chooses
  the assembly and is checked where the member is in it, and below it
  come the circles the member sits in, with the one they are in where
  they do not sit in it; no row lists all circles or reads every
  circle, none leaves the member in no circle, and a rule sets Settings
  apart below them. The row chosen is the circle the member is in,
  their **lens** in the code, and every collection reads that circle's
  own records, the assembly's too
  ([architecture](../../../../../_corpus/doc/architecture/the-shell.md#the-circle-you-are-in)):
  a cookie of the scope's, written by `/lens` as `/theme` writes the
  theme, so the server renders the circle's page and nothing of it
  enters the log; a cookie naming no circle, or one the member no longer
  reads, puts them in the assembly. A sign-in clears it, so it lands in
  the assembly. Then,
  always shown, the Inbox, whole whatever the circle, since it is what
  waits on the member, where `/` and the sign-in land, and Activity,
  the log read as a list of who did what; then Pinned, the one place
  the same in every circle: the views the member pinned, a collection's
  preset or one of their own, each its icon and its name, opening its
  view at its own address, in the circle the member is in unless the
  view reads across circles. A pin is a preference, never a record,
  kept in the browser beside the viewer's own views (`PinnedState`,
  `Saved`'s `pins`), and follows the view it pins: renamed or changed,
  so is the pin, and deleted, it goes. With none pinned, Pinned says
  where a view is pinned from. The middle holds the menu items the
  circle the member is in shows, in the layout's order
  ([features](../../feats/circle/index.md#features)): the shell's read spells
  the circle's listing as menu items, `feature.collection`, a feature
  listed whole as the items its feat owns (`itemised`), and the middle
  draws one entry an item, that collection of its feat, whichever feat
  provides it, so circle's Circles and Mandates stand apart where the
  layout parts them; an item whose collection is Settings' or unlisted,
  as imports and files, draws nothing, nor does a feature that owns
  none, as membership, which adds to the people. What it shows is
  display alone: what a circle may write is what it enables, apart. A
  run of items under
  an accordion the circle named sits under it, its
  name and a caret, flat, never nested, a dot on a shut one whose
  collections hold rows waiting on the acting member, whole whatever
  the lens as the Inbox is; open, its collections hang from a guide
  line, each collection's icon in the run's own ink, the turn's, as the
  ink specimen's nav proposes (`nth`). The items under none are
  listed flat in their place, in the turn too. Nothing
  the circle does not show is drawn, nor a count of what another
  circle holds; the command menu still reaches every collection. Last
  in the middle, More…, quiet and right-aligned with a + before it,
  opens the circle's features page in Settings
  ([the circle's shell](../../feats/circle/index.md#shell)). A collection the
  view declares `counted` shows how many rows it holds for the acting
  member, in the circle the member is in, the count its
  page heads with, in a small quiet pill. Several accordions may be
  open at once: one the viewer never touched is open while it holds the
  page, and one they opened or shut stays so across page loads, a cookie
  keeping it as it keeps the drawer, so the server renders the
  accordions as they left them. The foot is the command menu,
  then the account menu, the signed-in member, whose menu holds their
  address, Settings and Sign out, beside one icon button for the theme,
  which cycles system, light and dark and shows the current one. The
  shell keeps the member's name and circles, as it last read them, on
  each device of theirs this browser keeps (`RememberState`), one write
  after another, so the sign-in page names them once they sign out;
  Sign out leaves only once those writes have ended, so a sign-out just
  after a rename shows the new name. Settings is its own
  sidebar, one for the member and the org, in place of
  the top and the features while one of its pages is open: Back to app,
  which returns to the last page left, then Settings' own heading, the
  sidebar's title, above the `platform` collections in two groups, each
  under a small, dim label naming its `subgroup`: Personal, the
  member's own (Devices), then Organization, the org's (Mandates,
  which are its permissions, Imports, and Features, the circle the member is in, the same page More…
  opens). The account menu's Settings opens
  it at Personal's first page, the org menu's at Organization's. A demo build's banner (`DemoBanner`) is one
  fixed strip along the viewport's foot, on every page, never dismissed,
  which pads the page it sits on by its own height so it hides nothing: a
  flask, "Prototype · mock org", its tooltip the operator's notice and,
  on a visitor's copy, that Lanterne is a mock and the copy the
  visitor's own; a timer and the time left, shown once there is one to
  watch, the room's lifetime once its first member has signed in, else
  the idle reset's own last two minutes, a warning; Reset, a quiet
  button posting to the demo's front; and, in a room, Copy invite, the
  filled primary button, which copies the room's link and confirms
  Copied, or opens it where the clipboard refuses. Dismissed, it gives
  way to a small amber panel in the drawer's column at the window's
  foot, as wide as a panel in the drawer and as far from the content's
  edges (`--frame-margin`, `--drawer-inset`), its + at its end bringing
  the strip back; the drawer keeps clear of it. The last write's
  outcome floats above.
- `Logo`: the org's mark in its square, `md` in the selector, the
  sign-in card and the gate, `sm` in the selector's menu: the logo its
  particulars mark, an SVG drawn as an image from a `data:` URL and
  never inlined, so no script in it runs and nothing outside it loads
  ([the org's particulars](../../feats/circle/index.md#the-orgs-particulars));
  with none, its name's initial on the accent fill.
- `Gate`: what a person reaches before signing in, alone on the page,
  the org's mark and name above one panel, in a demo build the same
  banner at the viewport's foot; `SignIn` in it, a button for
  each device this browser keeps for the scope, which signs the server's
  challenge, the fixture members on the dev server, a demo's leading the
  panel under one demo tag on their heading; and `Join`, an
  invitation's link opened, whose one button makes the invitee's first
  device in this browser and takes the invitation up with it, then
  loads the invitee's own page afresh, reading nothing again first. A
  browser holding no device of its own reads why, collapsed, below the
  members; a key made here for its person to enrol from a device they
  hold sits under its own disclosure too. Their buttons are pending as
  any write's are, past 100 ms of the browser taking the invitation
  up.
- `Found`: an org's founding page, on a scope whose log is empty, in the
  gate across its width: the legal form, kind, size and books chosen,
  each generating the template again by the page's `load`; the
  founders, each a name, an address and a device's label; and the
  template's actions grouped by what each does, each kept by its
  checkbox, struck drawn through, a policy's wording edited in place
  and marked edited. Found derives the first founder's TEST-ONLY key
  and keeps it in this browser, posts the founding by the page's
  write, which that device signs, and loads the new org's Inbox
  afresh (`FoundState`).
- `Popover`: the one popover and menu, opened from its trigger in the
  top layer (native `popover`), so nothing clips it: Escape and a click
  outside close it and focus returns to the trigger; anchored by CSS
  anchor positioning and flipped to stay in the viewport, placed by
  `models/place.ts` where a browser lacks it; as a menu it focuses its
  checked or first item and moves with the arrows, Home and End. Its
  trigger is named by what it shows, so a voice naming it reaches it,
  and its `label`, which names the popover, describes the trigger. Its
  trigger fills its row, as in the sidebar, or reads as a quiet button
  (`button`) or a chip (`chip`), as a condition on a collection's rows;
  `open` opens it once drawn, as a condition just added opens to pick
  its values. `form` is the preset a form popover takes, in one flag
  what `menu` false, `wide` and `button` are together, as a motion's
  Propose. Its own attributes pass through to the trigger button, as a
  caller's own hook on it (`data-link`, the body toolbar's link
  control); its address, in the form it opens, is `LinkEditor` (one
  `Field` and the button that commits it, `onsubmit`, client-side,
  never a `Form`'s own post, `data-href` the hook on it). The ui
  check refuses a layer floated by hand (`position: absolute` with a
  `z-index`) anywhere else.
- `Dialog`: the one modal, a native `dialog` in the top layer, what
  lies behind it dimmed: its title naming it, what it says above its
  form, the form's fields, why the last submit was refused, and two
  buttons, Cancel and the one that confirms. A modal is no page: it
  confirms what it holds. Cancel, Escape and a click outside it cancel
  it alike; whoever opens it holds the element and decides what a
  cancel takes back. It holds forms of their own where its opener hands
  it no submit, as New does a collection's create forms, each ending in
  its own confirming button and Cancel. Holding something wide
  (`data-wide`), as a week's `Grid`, it widens to show it whole where
  the screen allows, and the grid scrolls sideways where it does not.
- `Diff`: a change shown in its own terms, never a programmer's text
  diff (`models/diff.ts`), the one view of a change wherever it is
  shown, a motion's dialog and its page alike, one shape a kind of
  change. An arrangement, as a circle's features, is drawn as its tree
  once changed: each choice marked added, moved from the accordion or
  the top level it left, or reordered within its own, the fewest marked
  as reordered that keep the rest in order; an accordion new to it
  marked; and those it no longer shows listed under it, struck through.
  A plain value is the one in force struck through, an arrow and the
  new one. Each mark is a word as well as a colour. Where what it
  replaces is not known, the new value stands alone, unmarked. A policy's
  text, compared as rich text, is the next shape.
- `Who`: who changes a setting, one quiet icon beside its label
  ([settings](#settings)), its tooltip in the top layer.
- New: every collection's create, the header's New and its `c`, opens
  the one `Dialog` titled for the collection ("New in Tasks"), holding
  the create form the collection or its extensions declare, each under
  its title where there are several, mounted only while it is open, so
  each New starts empty (`CreateState`, `useCreate`). A `Form` under it
  is a create form: its fields and its write are its slice's, and it
  ends in Cancel and its confirming button (Create task, Propose). A
  create form that puts its record in a circle draws the circle as the
  kit's select of the circles its reader reads, by name, posting the
  circle's id, never its name; every other caller of a create command,
  the cli shell, a scenario's story and a fixture, names the circle by
  its id too. A write that settles closes the dialog, the rows read again with the new
  one among them; a refusal keeps it open with what was typed and the
  guard's reason inside it, above its buttons; Cancel, Escape or a click
  outside closes it with nothing written: a create not yet sent, waiting
  behind another write or its proof not yet signed, is dropped and never
  sent, and one whose post already left is the one write a close cannot
  take back, its outcome said as any write's, the rows read again with
  it (`ts/_tests/create.test.ts`). While it is open the rows
  behind it take no key. **A modal is not a page**: it holds one task
  and ends in the buttons that confirm it (create, save, propose) and
  one that cancels; **a page holds no create form**. The ui check
  refuses a component that imports a create form a slice's app declares,
  and the UI core drawing a collection's creates outside its Dialog
  ([enforcement](../../../../../_corpus/doc/enforcement.md)); a block
  drawing a form that creates a record of another kind on its own page
  no tool sees, and review holds it. **No page draws a Save button**
  either: a document's New version confirms in the one `Dialog`, never
  an inline form. The ui check
  refuses a `Form` drawn on a page, outside a `Dialog` or
  `ProposeInstead`, whose submit starts with Save
  ([enforcement](../../../../../_corpus/doc/enforcement.md)).
- `Frame` (`PageFrame.svelte`): the one page frame, its header one
  compact row, spanning the content and the drawer: on an
  item, a breadcrumb, its collection's icon and name as the
  sidebar shows them, muted, a link back to the collection, a small
  caret, then the item's title in the text's colour, which alone gives
  way to a narrow row, cut short by an ellipsis (the circle is left out,
  since the org menu names it); on a collection its icon and its name;
  the page's caption as the name's tooltip, with its count and status
  badges; the
  page's tabs right after, a collection's views, scrolling in their own
  strip; then the page's writes and one quiet icon group, the drawer's
  panel tabs beside its toggle, which stays there when the drawer is
  shut. A write in the header keeps the row one line: its fields'
  labels are read by assistive technology and not seen, and a choice is
  at most 16rem wide. A form a header's popover opens is no part of
  the row: its fields show their labels and its choices take its width.
  Under it, the content and the drawer, which
  scrolls down and never across. Where the window cannot hold the
  sidebar, the content at its least width and the drawer side by side,
  the drawer lies over the content's right edge at its own width,
  raised as a floating thing is, and its toggle, `]` or Escape shuts
  it; nothing wraps under the content, and the header stays its one
  row, its tabs scrolling in their strip. The toggle, or `]` anywhere, shows and
  hides the drawer on every page at once; a cookie keeps the viewer's
  choice, so the server renders it. What decides whether the drawer is
  open on a visit, at any width, is that cookie alone, `cella-drawer`:
  the toggle, `]` and Escape write it as they show or hide the drawer
  (`ShellState.show`), the shell's query reads it on the server, and
  the drawer is open unless it says `closed`. A narrow width never
  shuts the drawer by itself: a visit at 760px with the cookie open
  draws it over the content, and only Escape or the toggle shuts it
  there. The page writes the cookie through `document.cookie`, which
  WebKit stores in its cookie store a moment later than it returns, so a
  test that sets the cookie from outside the page after an Escape first
  waits for the page's own `closed` to be stored, or the page's write
  can land after the test's and the next visit draws no drawer
  (narrow.test.ts). One tab per panel, the open one
  marked even when alone: a collection's View, an item's Details.
  While a navigation runs (SvelteKit's `navigating`), its content stays,
  dimmed and `aria-busy`, until the next page's queries answer. A
  navigation a component starts, the collection's, the detail's Escape
  and the command menu's, lets go where it starts of one the next
  navigation abandons, overtaken or unloaded under, and raises any other
  failure (`models/navigation.ts`), so leaving a page mid-navigation
  raises no page error in any browser.
- `Skeleton` and `Failed`: what a page's boundary draws while its
  queries load the first time, its frame named by what the shell knows
  without them and quiet lines where its content goes, static and
  holding no component with state; and when a query throws, not found
  or broken, with the error's status and message, inside the shell.
- `Collection`: the one collection component, the same header, filter
  bar, view bar and rows for every collection, and a drawer holding one
  panel, View (`Viewing`), of one shape for every collection, a
  display menu that changes the display only: layout, grouping, sort and
  fields. At its top the layout, a segmented control of icons (list ·
  table · gallery · board · calendar, those the
  collection's fields allow; an address or a saved view naming a layout
  no longer drawn, as the retired dashboard, opens in the collection's
  own), then the same rows in the same order
  everywhere, each a label and a dropdown, ending on one right edge:
  Group by (any enumeration, person or circle field, a record link, a
  boolean, a text field holding few distinct values, at most 20 across
  the rows, a date by its
  month, or None: a board's columns, never a month, and in a list, a
  table and a gallery a header over each group's rows, naming its
  value, a date's month in full, and its count as a board's column
  does, the field leaving the rows, as its header names it; a
  calendar's date, and month or week, and a value that colours
  each card, a legend over the calendar naming each value with its
  colour and count) and Order by (the direction's toggle, ascending or
  descending, before it, and the field alone, any of the collection's;
  the order the view opened with, else the field its read leads with,
  else As listed, is marked quietly in the options as the default,
  never named in the panel); then Fields, a block of its own under the
  rows, its label on its own line and what is shown as chips flowing
  across the panel's width, each with its ×, Add after the last (in a
  list, the fields under and after each row's title, in a table, its
  columns, which reorder by their headers in the table itself, in a
  gallery or on a board, its cards' fields, in a calendar, its cards'
  fields); then Circles, what the view
  reads: This circle, the lens's, or Every circle, which drops the
  lens's condition and reads every circle's rows the reader may read,
  so a view across circles is a person's own and no feature holds a
  read of its own for it
  ([the circle you are in](../../../../../_corpus/doc/architecture/the-shell.md#the-circle-you-are-in)),
  disabled where the circle leaves the collection whole;
  and last, while a view is being saved, its name and its icon. The
  panel holds how a view looks alone: what is done to a view is its
  chip's menu in the view bar (`ContextMenu`), every view's
  Pin to sidebar (or Unpin from sidebar), which pins it under Pinned,
  and Duplicate, which saves a copy of it as one of the viewer's own,
  named "… copy", just after it, and opens it; and on one of the
  viewer's own, first Rename, which turns its chip into an input holding
  its name in place, kept on Enter or as it loses the focus and dropped
  on Escape, and Icon, a submenu of the icons a view may wear, the one it
  wears ticked, and last, ruled off, Delete, which leaves for All where
  it was open. A row the layout has no use for is shown disabled, never
  dropped, so the rows never move; a control that offers no choice
  reads as its value, not as a control: a disabled field is muted, and
  a disabled select drops its field and chevron. What a collection offers lives only
  inside the dropdowns and popovers: its fields are a dropdown's
  options. A column says what it holds by its kind, and a
  `person` or a `circle` column is a field of its own type, never text:
  it groups and filters by who or which circle, as an enumeration does
  by its value. A collection whose kind a field socket plugs offers its
  records' custom fields among its fields too, after its own, each by
  its field's id and its type, text, number, money or date, kept to the
  table until a view shows it, which a saved view keeps by that id
  ([custom fields](../../../../../_corpus/doc/architecture/plugins.md#custom-fields)).
- `FilterBar`: the filter bar, always on its own line under the
  collection's header and above its rows, at one height whether empty,
  holding chips or searching, so nothing below it moves: chips on the
  left, Search and + Filter on the right, a quiet empty line while no chip
  holds. + Filter (key `F`) offers a
  field to add a condition on: a date, or any field with a handful of
  values, at most `limits.values`, an enumeration's across every row and
  any other's across the rows the view would keep without it, a
  person's and a circle's among them; choosing one opens its chip's
  popover at once, a date keeping the current month, any other the
  values it offers to pick among, a person's and a circle's by name.
  What it offers of the fields the page's read does not answer in full,
  every one but an enumeration and the field the rows are grouped by, is
  read apart from the rows, once the menu or a chip opens, or one of the
  View panel's grouping selects, or the pointer or the keyboard nears
  either (`useOffers`, `OffersState`), never as the panel itself opens,
  which it stands on every page; and again as the rows are read once it
  was. Until it is here, the menu and a chip say so on a quiet line, and
  a grouping select keeps the field it holds and ends its list with a
  muted "Reading fields".
  Search (key `/`) is the Filter menu's first item, ruled off from the
  fields below it, each marked by its kind's icon; it opens an input, filtering
  live as the typing pauses, in place on the bar's line (into the
  address, as the view's text filter always did; the editor follows the
  address, so back and forward, a view and Reset change what it holds)
  and, on a blur, folding back to a chip, `Search contains "…"`, which
  a click reopens to edit; Escape folds it back with its text kept, the
  focus on its chip or + Filter. A chip reads its field, an operator and
  its values: `is` for one value, `is any of` for several, `in` for a
  date's month or year, `contains` for the search; the query model has no
  other operators, so there is no operator step in adding one, and a
  date's popover chooses between this month and this year. Every chip's
  own × removes it at once, the focus going to + Filter; two conditions
  keeping the same values are alike whatever order they were picked in;
  a chip the open view's own saved form already held draws plain, one
  this page added or changed since carries a small dot. While the view
  differs from what it opened as, a small Save and Reset show at the
  bar's end: Save goes through the same save the View panel's own always
  did, a viewer's own view updated at once or a preset named as a new
  one in the drawer; Reset returns to the view's own saved form, in the
  address and in the search still being typed. Ad hoc filters live
  wholly in the address (`where`, `q`), so they are shareable and
  survive a reload; on a phone the chips scroll sideways, under the same
  bar, and nothing wraps the page wider. Every collection's fields end
  with the four the core
  read gives its rows from the log, which no slice declares (`logged`):
  Created and Updated, dates, and Created by and Updated by, people
  ([db](../db/index.md)), but where the collection has a field of the
  same key, as tasks' Created is their own (`logging`). They are fields
  as any: Order by orders by them either way, + Filter adds a condition on
  them, Group by groups by Created by and Updated by, and Display
  chooses them; a table shows them once a view does, as the shell's
  look of every collection hides them (`hide`), and a list, a gallery,
  a board and a calendar as a view's fields. So every collection holds
  a date and a person, and offers a calendar. Its rows
  are the server's, kept, filtered, ordered and paged in SQL, and only
  the circle's the member is in, but in a view across
  circles: a collection whose
  rows name no owning circle says under its header that the lens
  leaves it whole
  ([reading at scale](../../../../../_corpus/doc/architecture/the-shell.md#reading-at-scale),
  [the circle you are in](../../../../../_corpus/doc/architecture/the-shell.md#the-circle-you-are-in)):
  a list, a table and a gallery draw a hundred rows at a time
  (`PAGE`), with a button under them that asks the address for the
  next hundred (`n`) and how many of the rows are drawn; the keyboard
  moving past the last drawn row asks for the next page, and the search
  goes into the address once the typing pauses, which draws the
  first page again. A grouped list, table or gallery reads its
  rows group by group, the groups in the order a board's columns take
  (`lanes`), any other value after them, months among them, the way the
  view's sort runs, a row with no value for the field in a last group,
  None, and the view's order within each; so a page of a hundred continues
  the group the last one ended in, under its header again, and each
  header's count is the group's whole, read with the page. A group's
  header is a bar across the row's width, coloured only
  where the field's values are a closed set the code declares, a
  handful (`closed` in `models/view.ts`: a state, a priority, a
  boolean): a state's bar is a subtle gradient in its tone, or, where
  the tone has no colour of its own, in an ink seeded by its value. An
  open set's, whose values the data holds (a circle, a person, a record,
  even drawn as a badge, any other), is a plain grey bar, the raised
  step, its value its `Chip`, a circle's icon in its ink inside it, a
  person's avatar; a date's month and None are the grey bar and their
  words (the operator, 19 Nov). Decided by the field's kind, never by
  counting its values; a chevron
  collapses its own rows alone, the other groups' kept as they are;
  and, where the collection offers New, a + ("Create in …", never
  named New, so the two are never confused by a voice or a test) opens
  the same dialog (`Group`, `models/query.ts`'s `groupTint`). A
  board reads its cards lane by lane, a lane a column, or a swimlane's
  column: the first twenty-five of each in the view's order (`LANE`),
  in the same one statement, with how many each lane holds across every
  page, which its column's count and its swimlane's bar say; under a
  lane's cards, while it holds more, Show N more and how many of them
  are drawn, which asks the address for that lane's next twenty-five
  (`more`, the counts the lanes ask for under their values, a column's,
  or a swimlane's then a column's), the other lanes' kept, the scroll
  and the focus kept, and a change to the view starting every lane
  afresh. A drop needs no card of the lane it enters, so a card dropped
  into a lane whose tail is not drawn moves by its write as into any
  other, and is drawn where the view's order puts it, once that is
  among the lane's drawn cards. A calendar places every row the view
  keeps on the days it shows. `Gallery`
  lays the items out as cards (`Tile`, compact and quiet: a muted reference and a person's avatar on top, the title in two lines at most, the other fields as quiet unlabelled chips (a hairline outline with an icon or a tone's dot, a record its filled `Chip`, none drawn for an empty field) and a muted created or updated line at the foot); `Board` puts them in a column
  per value of an enumeration, a person or a circle, each with its
  count, the board offered only where a field is one of them. Its
  column headers are one row across the top, each value's
  chip, its count over the whole board and, where the collection offers
  New, a + that opens it; the row stays pinned to the top of the
  content as it scrolls down and moves across with the columns
  (`mirror`). A board grouped by a field of its own splits into a
  swimlane per value, each a thin bar across every column (`Group`,
  collapsible as a list's group, a group with its chevron's
  `aria-expanded`), its cards under it in the header's columns, every
  lane's columns on one width so each stands under its header; a row
  with no value for the field gathers under its own swimlane, None, as
  a list's grouped rows do, never dropped for lacking one; a lane's
  column with no card is its faint band alone. A column's or a lane's
  chip takes its tone from a row holding its value anywhere on the
  board, else from one holding the value alone, so "done" is green
  with cards or without; `Calendar` puts them on the days of a
  month, in whole weeks from Monday, or of a week, by a date field, in
  the order of their time where the date holds one
  (`YYYY-MM-DDTHH:MM`), or in the view's order where it sorts them,
  each tinted by the value of the field it is grouped by, the values
  handed the brand's five pentad inks (`--p0` to `--p4`) in the site's
  turn, as the inks are handed out to areas, and again from the first
  past five, and a legend above the days names each value with its colour and how many
  of the rows it shows hold it, so a value is never told by colour
  alone; grouped by nothing, each tinted by the first of its cards'
  fields that has a tone, a week showing the fields under each title; the
  calendar is offered only where a field is a date, as every
  collection's Created is. It places the rows by the view's date,
  chosen under Group by, else its look's (`on`), the collection's own
  meaningful date, as a meeting's start or an invoice's due day, else
  its first date, its own before the logged ones, so a collection with
  no date of its own places them by Created. Which month or week
  it shows is where the viewer is, not part of the view: `at` in the
  address, today when absent, which its arrows and Today link to and
  a change to the view keeps
  (`models/calendar.ts`). It draws that month or week, its header and
  arrows with it, even where no row falls in it; only a view that keeps
  no row at all says it is empty. A view, its extensions overriding it part by
  part, declares its `look`: its default layout, the field every layout
  groups by (`by`: a board's columns, a calendar's colours, a list's,
  a table's and a gallery's headers), the order it sorts by
  (`sort`) and the tiebreak after any sort (`then`, as the inbox's
  since, so an ask with no due date follows those with one, the
  longest waiting first), its groups' and columns' order (`lanes`), its
  cards' fields, its calendar's date (`on`) and span, and the columns a
  table hides until a view shows them (`hide`, every slice's together);
  a view changes each, and its address says so. A state a board's moves
  write is a board (tasks, expenses, motions); a state with no moves is
  a list grouped by it (invoices, bills, periods; timesheets as a
  table, the approval queue); a circle's records group by circle
  (projects, documents, mandates by their issuer), and history by its
  month (transactions, payslips); the log opens as a list, circles as a
  gallery, accounts and timesheets as tables, where figures line up,
  meetings as a calendar of months tinted by circle. In a list, a
  row's trailing date takes the width of the widest date, in tabular
  figures, an empty one its dim dash in the same box, so what comes
  before it lines up down the list. A board move is
  a write only where a slice declares it (`shifts`: the field, the
  columns it leaves and enters, the write): the `transfer` attachment
  lets a card drop only there, and the drop posts that write to the
  item's page as its button does, with the column entered as `to`, so
  one write takes a card into any of several, as a task's move does,
  signed as the acting member. The drop answers with immediate intent,
  through the card's own `intend` as a property's write does: the card
  is drawn at once in the column it entered, marked as moving (pending
  past 100 ms, moving past 400 ms), its column's count with it; once
  the write stands the rows read again draw it settled, and until they
  land it stays where its moves left it, never drawn back in the column
  the page read it in before them, so the cards under it never jump;
  refused or failed, it returns to the column it left with a mark whose tooltip
  gives the guard's reason, and the live region says "Not moved to
  <column>: <reason>." where it had said "Moving to <column>." on the
  drop, never "Dropped in" before the notary answers, and "Moved to
  <column>." once it stands. A menu's Move to is the same move, through
  the same intent (`useMoves`). A card posts one
  move at a time, a newer drop superseding one still waiting. A move
  whose write decides itself which of its columns the card lands in, as
  a motion's close, says so (`decides`), and is drawn as moving in the
  column it left until it settles, since the browser cannot know where
  it lands. No slice or kit component posts a write to a record of its
  page by a bare `writes.send`, a statement naming the item and no other
  collection whose answer nothing reads but the shell's outcome
  (`writes.shown`), so no element draws it: `ui-check` refuses it
  outside `WriteState` itself, naming the write and `intend` to post it
  by. Every record in every layout has
  a context menu (`ContextMenu`'s parts, one menu the rows share): a
  list's row and a table's, a board's and a gallery's card and a
  calendar's entry, opened by a right click, a long press, the Menu key
  or Shift+F10 on the focused row or card, and from its ⋯, shown on hover
  and focus, at a list's row's end in room the row keeps for it, in a
  narrow last column of a table, in a card's top corner. It holds Open
  (its hint ↵), Open in new tab and Copy link, which says the link was
  copied; ruled off from them, the writes a drag makes from where the
  record stands (`models/offer.ts`), so a menu runs the very write a drag
  runs and no feat writes a menu: a move landing in one state, or one
  that decides its own (`decides`), is offered by its verb (Submit,
  Approve, Refuse, Reimburse, Close, Complete), one ending the record,
  as Refuse, last and in the negative ink (`ends` in `verbs.ts`); a move
  into any of several, as a task's, is Move to, a submenu of those
  states in the board's order, each its badge's mark, the one it stands
  in ticked. A write the reader may not make is unavailable, reached and
  described by the reason the server judged before it is made, as a
  record's page draws it: the collection's read judges every write it
  offers over every circle its rows drawn name, in one read
  (`refused`, by the circle, then the write), and Move to whose every
  state is refused is unavailable too and opens nothing. A write that
  needs what is typed is the record's page's, which Open reaches: the
  menu offers none. The view
  bar's tabs are pills (`Pill`, the open one filled and set in a heavier weight): All first, what a bare address shows,
  then any preset the collection or an extension declares as a plain
  object (`views`), then the viewer's own. A preset earns its tab only
  by showing what the default layout and its filters do not already
  give; none does today, so every collection has All and the viewer's
  views. Each tab's tooltip names it with
  its count, the server's for a preset and, for a viewer's own, asked
  of the collection as JSON once the page is in the browser
  (`ViewsState.tallies`), and its last button saves a new view. The active view (`v`)
  and what is changed from it (`view`, `where`, `q`, `hide`, `order`,
  `sort`, `by`, `cards`, `on`, `span`, `w`, `across`) live
  in the URL, so a view is a link and the server renders it, checking
  every part against the fields. A viewer's own views are a preference,
  never a record: `ViewsState` keeps them in the browser's storage as a
  versioned object (`Saved`), ready to move into a member's preferences,
  and renames, updates and deletes them; presets are not editable. One
  of the viewer's own views is saved to the circle the member is in
  from its chip's menu, Save to the circle or Publish to the org, the
  circle's write `circle:view:save` under its `arrange-features`
  ([views](../../feats/circle/index.md#views)): every member in that circle
  finds it as a tab after the presets, and one published, a dashboard
  or a report, is a tab in the assembly too, where every member finds
  it and may pin it. Such a tab reads its own circle's rows wherever it
  opens, by a condition on the circle and across circles, through the
  collection's one query, so row-level security and the disclosure
  policies bound what each reader sees of it, and nothing counts what it
  leaves out; its count is of the rows the reader reads. The
  ui check keeps browser storage to a hook's state class. Writes stay in
  the header, with the
  count and any status badge the view and its extensions declare over
  the collection's `about` (the log verifies), since the page holds
  only a page of rows; a collection page renders nothing else, which the ui
  check enforces on the shell's `[collection]` page. Keyboard
  first: `j`/`k` move, Enter opens, `/` opens the filter bar's Search, `F`
  its + Filter, `c` opens New's dialog. Every record the rows draw,
  in every layout (a list's row, a table's, a gallery's card, a board's
  and a calendar's), carries its `ContextMenu`, the Menu key or
  Shift+F10 opening it on the row `j`/`k` is on: Open, Open in a new
  tab and Copy link, the link the record's own page answers at; then
  the writes a drag makes from where it stands, as above, each posted
  to the record's page as its button there posts it, signed as the
  acting member, its outcome shown as any write's and the rows read
  again, and each judged for the reader before it is made, one they
  may not make drawn unavailable with the guard's own reason. The row `j`/`k` moves to takes the focus, one row in the
  tab order at a time (a roving `tabindex`, the row's link out of it),
  so a screen reader reads it and the ring shows where the keyboard is;
  Tab leaves the rows from it and comes back to it, moving past the last
  drawn row focuses the next page's first once it is drawn, and coming
  back from the item it opened focuses it again: the page, which mounts
  with its route, keeps the row by a navigation `snapshot` in a
  `RowState` (`useRow`), which the Collection, mounting once its query
  answers, follows and takes the row from. A table's column the rows
  are ordered by says so by `aria-sort` on its header, ascending or
  descending, and the others carry none: the field the view orders by
  (`sort`, in the address as `sort=<key>` or `sort=-<key>` for
  descending), or where it orders by none, the field the collection's
  read orders by first (`ordered`), where one select reads its rows and
  its order leads with a field by name. Clicking a table's header orders
  by its field, and again turns the direction. The view's order is
  every layout's: a list's, a table's and a gallery's rows, a
  board's cards in each column and a calendar's in each day, each read
  in that order by the one statement, so the next hundred continue it.
- `Detail`: the one record page, the same for every collection. The
  content is the record's, one column centred
  in it: its title, large, then its words where it holds them as text, a
  circle's purpose or a report's caption (`summary`, in the text face as
  `Prose`), then its overview as its record page layout lays it out
  (`layout`, below), its body and its panels, and under a hairline its
  Activity, what happened to it in
  order, with its comments and the box that adds one where its kind
  takes comments (`comment`). Each slice gives its events newest first
  (`activity`), a comment's words as its `body`; the page merges every
  slice's and shows them oldest first, the box last. The drawer's
  Details panel holds its properties, in flat sections,
  nothing boxed and no form in it, each under the one heading,
  a small gap under it: Properties, its state first, then who and
  where, then its phrases; and Dates, its days, the record's Created
  and Updated last. A slice names another section by a property's
  `group`, drawn between them; otherwise its kind places it
  (`models/drawer.ts`). A computed figure, a sum or a count, is no
  property: it is a `Stat` of the overview's Figures panel (`figures`),
  which the ui check holds. Every row is a bare `Field`, one height, a
  step in from its heading, a record's chip within it: an icon and its
  value, no name shown, its name its tooltip and its accessible name.
  The icon says what the field is: the value's own lead where it has
  one, a state's pill, a priority's bars, a person's avatar, a circle's
  or a record's chip; else the field's glyph, its slice's (`glyph`, as
  an envelope before an email, a fingerprint before a digest, a scale
  before a procedure) or its kind's (`glyphs.ts`), a day's telling when
  it began, falls due, was carried through, ended or last changed by its
  lead word or its name. Where the value alone would not say what it
  is, a quiet lead word or two stands before it in the same row, muted
  (`lead` on its `Prop`, as "closes 31 Oct 2026", "due 19 Nov", "since 1
  Sept 2025", "quorum half the seats", "minutes bind as written",
  "answers to" a circle's chip): a day always has one, its name
  lowercased where its slice gives none, so two days never read alike,
  and the Created and Updated stamps lead with theirs. A slice prefers
  a kind the kit draws over words where it is clear (a state's pill, a
  record's chip, a person), and a day a panel's header already shows,
  as a motion's deadline in its Vote panel's, is not repeated in the
  drawer. Two rows naming the same record, as a motion's circle that
  also put it, are one, naming both fields, and keep a lead word only
  where both share it; a phrase that only repeats what a record's chip
  in another row names, as an invoice's billed name beside its client's
  chip, is not drawn, the chip kept. A property with no value is not
  listed; Add property, at the end of Properties, offers the empty ones
  that can be set. An editable row is `live`: it fills on hover, and a
  press anywhere on it, or Enter on it, opens its popover, never a
  pencil; a record's chip in it stays its link. A press on a
  property that can be changed (`edit` on its `Prop`) opens the popover
  that changes it, through the write the property names, as a form
  posts it: `Pick` for a choice among options, one or many, with a
  search, each option with its icon, its tone's dot or its avatar and a
  check on the chosen; the curated icon grid for a record's icon; a
  calendar for a day; an input for text or a number; or, from a slice
  that needs more (a project's lead and members), a block of its own
  (`Editor`) drawn in the popover. A slice sets a property of a kind of
  record from its `properties`, never a block in the Details. A
  record's people are one property of avatars (`people`). The moment a
  change is accepted, before the signed write it makes is known to have
  reached the server, this browser keeps it in `localStorage`, by who is
  signed in and, on a demo, the copy's own join code, the page and the
  field it changes, with the value it replaces; `Properties` posts it
  again as the drawer mounts, so a change accepted and the page left at
  once, by a reload before that write survives it, still reaches the
  server, but only where the field still reads the value the draft
  replaces, so it never overwrites one moved since by another write or
  another editor, which it drops instead, a quiet notice saying so. It
  is dropped too once the write it carries lands, or is refused outright
  (never retried with the same stale value), or once a day has passed
  unreplayed; and all of it, a body's draft and a property's alike, is
  dropped at once whenever who is signed in changes, on sign-out, on a
  demo's Reset now and otherwise, and on another tab of this browser
  reconciling to a different one, since an earlier session's name, or
  an earlier copy's, answers to neither browser nor record again. The
  check against the value a draft replaces is this browser's own
  alone, not the server's; a server-side conditional write for it
  waits until after the demo. Last, under
  Related, one quiet line of the record's Created and Updated and by
  whom as the log has them (`stamps`), the dates and actors of its
  first and latest entries, which the item's read gives beside its
  data, but those its slices' properties already name, as a task's
  Created. An imported record says who made it and who brought it in
  apart: its Created by is its original author, led "inferred" where
  the import inferred it, and Imported by names the admin or the circle
  that imported it, so the line reads "created by lea, 14 Sept 2021 ·
  imported by operations"; where the import claims no author, Imported
  by and Imported, the day it was imported, stand with Created by
  saying "original author unknown", and the importer never stands in
  for a known author ([imports](../../notary/index.md#imports)); a record
  the founding carried in reads so, imported by the founder who signed
  it, on the founding's day. Related, a section of its own, has each line one row of the
  Properties' height, its collection's icon (read from its link where
  it names none), its title ending in an ellipsis, and at its end, quiet,
  how many rows a jump holds or what a record is to this one; a list
  longer than seven shows its first five and Show N more. Related lists first its
  jumps: each other collection whose rows name the record, by the
  collection's icon and name and how many of its rows the reader sees
  that name it, through their lens, counted in the core read's one
  statement as any other count is; the line opens that collection
  filtered to the record, the condition in the address (`?where=`) and
  the filter bar showing it as a chip. A row names a person by a person
  column's address, a circle by a circle column's id, and any other
  record by a column that says it is `of` that record's collection, as
  a task's hidden project id is a project's; never by who created or
  last updated it, nor in a collection of home or Settings, and a
  collection holding none of its rows is no jump, and a jump to a
  collection a tab of the record lists opens that tab. Then the records its
  slices link to (`related`), but those a property's chip already links,
  as an invoice's client or a motion's circle, which the drawer never
  names twice. The first tab is the overview, laid out
  by the page's record page layout (`layout`,
  [architecture](../../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)):
  `body`, the record's body (`body`, the block editor or the text it is
  written in) and then its panels, as a motion's proposal and its Vote;
  or `panels`, unset, the slice's panels stacked and then the body in
  a Notes panel (`Notes`, which, while the body holds nothing, as the
  body's `canon` says, is no panel and no heading but only a quiet "Add
  a note", a subtle button at the column's inset, and is the editor in
  its panel once someone writes or presses it), as an invoice's Lines,
  Payments and Project, then its Notes; then the Activity. Ending the
  panels, after its slices' and, in `panels`, its Notes, before the
  Activity, comes **Linked from**
  (`linking`), the records whose Refs point at this one as the
  reference index keeps them
  ([references](../../../../../_corpus/doc/architecture/feats.md#references)):
  one line each, as Related draws its records, its collection's icon
  and its title linking to its page, and quiet at its end its role's
  words, "embeds it"; a record the reader does not read is one line,
  Restricted, by its role's words alone, linking nowhere. A record
  nothing links to shows no Linked from. **A heading
  heads content** (the operator, 19 Nov): the Activity's shows only
  over an event or a thread, the comment box standing alone where there
  is neither; Related, a drawer's section and the Figures panel draw
  nothing when empty; a `Panel` given no body and no footer is not
  drawn; and a `Section` counting nothing whose title only repeats the
  open tab's name, as an empty Postings in the Postings tab, shows what
  it holds without its heading. The title, the body and the panels are
  one column, 48rem at
  most, centred in the content, the title's text, the body's and every
  panel's content starting at one edge, the column's inset, a body's
  grip hanging before it; a tab listing a collection takes the
  content's width. The slices' figures are one panel, Figures, after the
  body in `body` and first in `panels`. Every block on the overview but
  the body is a `Panel` ([panels](#panels)), which the ui check's
  `layouts` refuses otherwise. A panel
  summarises; a tab lists, or holds what is too big to summarise
  (`tabs`): a collection scoped to the record (`scoped`), as a
  project's Tasks and a contact's Projects and Invoices, drawn by
  `Collection` under the record's header (`tab`: no frame, views or
  View panel of its own, its filters and paging kept in the address with
  the tab, nothing saved, no New and no card moved), or more of the
  same feat's, as a motion's Stances and Effects, a meeting's Agenda, a
  circle's Roles, Policies and Settings, a document's Versions, an
  invoice's Postings, an account's Ledger, a period's Entries, a
  project's Milestones and Budget, a person's Membership, Work and
  Authority. The header's breadcrumb leads from the
  record's collection to its title, and Escape, as the collection's
  segment, goes back to the collection; its reference (`subtitle`, its
  id or address) is a quiet line under the title, never a sentence
  about it, which its properties and content say. Tabs show as
  pills in the header when there are two or more, the open one in the
  URL (`?tab=`). **A page shows at most four tabs, and the slice that
  owns the record's collection chooses them and their order**: only the
  owner's page declares `tabs`, by their handles, `tabs({ … })` in its
  bindings, and an extension's blocks, a core feat's, a feat's or a
  graft's alike, sit in a tab the owner names, imported by its handle
  (`{ tab: projectsTabs.tasks, block }`), never by a string, a bare one
  in the first; a tab past the first
  that holds no block and lists no collection, as one whose filler is
  pruned, is not shown. An
  extender the owner gives no tab is a jump in Related, as a person's
  tasks and expenses are. A tab earns its place only as a genuinely
  different view of the record, as a project's tasks are. The tabs
  check (`tools/tabs.mjs`, run by `cella check feats`) refuses a page
  declaring a fifth tab, an extension declaring a tab, and a block in a
  tab its owner does not name, each by the slice, the record and what
  would fix it. Its `refused` names the writes on the record the reader
  may not make, each by its name with why, as the server judged them
  before they are made (`useRefusals`): every form on it that is its one
  button draws itself unavailable, saying why
  ([who may act](../../grafts/circle-person/index.md#who-may-act)), a
  verdict's by its own guards too, its `foreseen`, made as a dry run the
  notary judges and rolled back, which holds while the page draws the
  record as read alone ([immediate
  intent](../../../../../_corpus/doc/architecture/code.md#immediate-intent)). Every
  collection's item page is drawn by `Detail`
  alone, and the ui check refuses an item page that frames itself. Esc
  goes back to the collection.
- `Card` (a borderless card raised on the panel, in the drawer, as the
  View panel and a calendar's Legend) and `Section` (a titled block in a
  tab or a page) keep their own roles, a card's and a tab's content, but
  share `Panel`'s own header, its icon, its count, a state's pill and
  quiet facts ([panels](#panels)): all three are headed by the one
  `Heading`.
  `Properties`, `Related`, `Activity`, `Table` (with `dense` and
  `totals`, [panels](#panels); with `onmove`, its columns reorder by
  their headers, [dragging](#dragging)), `Sheet` (a financial statement alone:
  headings, lines and ruled-off totals with a figure per named column,
  a line opening on its accounts, each linking to its ledger; a list of
  totals is a table's), `Cell`, `Stats` and `Stat`, `Empty` and `Meta`
  ([panels](#panels)), `Explained` (settings said in full: each its
  label and what bounds it, its value now and the one proposed as
  read-only `Field`s, a badge saying how it bears, over a sentence
  saying what it means, which wraps and is never cut off), `Badge` (a
  state's pill: its tone's soft fill, a dot (`Dot`) and its word, a
  status's category's glyph (`Glyph`, `stage`) in the dot's place),
  `Dot` (the one dot, a state's own mark where it carries no icon,
  Badge's, a `Tally`'s legend and a group's bar alike, its tone's own
  colour or an ink seeded by its value), `Glyph` (a status's category
  as a shape instead of the dot: backlog a dashed ring, unstarted a
  ring, started a ring filling by the state's place among the started
  ones, completed a disc with a check cut out of it, cancelled one with
  a cross), `Count` (a whole figure, muted
  and tabular, beside a title or a value, a heading's, a legend's),
  `Segmented` (one of a few mutually exclusive choices, each an icon, in
  a well with its chosen segment lifted, as the collection's layout
  picker), `Chip` (a record named compactly, as
  below; `inline` draws it as a member or a document named inside a
  text instead, a quiet accent chip in the line rather than stepped
  from a surface, plain where it names nothing, as a mention gone
  unresolved: what the shell's Mention was, now Chip's own), `Person` (a person wherever one appears:
  their name, their address on hover; a column, property or event of the
  `person` kind is an address drawn so, from the names of the people the
  org knows, which the shell reads once for its pages; a column of the
  `circle` kind is a circle's id drawn as its name, as the circles a
  mandate names are), `Grid` (figures to type into, a row per
  thing and a column per day, each cell showing what it holds and taking
  what is added, with the totals; the arrows move between open cells;
  `pick` gives each row a choice in a column after its label, the
  first of its options chosen, as the circle a row's time is worked
  for),
  `Button` (a tone, `primary`, `info`, `danger`, `positive` (an
  affirmative choice, as a vote's Consent, in the positive ink, filled as
  `danger` is), `quiet` or `subtle`, an icon before its words (`lead`),
  or its `icon` alone, small and square; a link with `href`; the submit
  of a form drawn elsewhere by its id (`form`); `busy`, its write under
  way, keeps its focus and takes a press, `aria-busy` only past 100 ms
  and breathing past 400 ms (`pending`, [immediate intent](#immediate-intent)); `refused`, why the reader
  may not make the write it makes, as the server judged it before, draws
  it unavailable, `aria-disabled` and kept focusable, a press doing
  nothing, with the reason as its tooltip (`tipped`) and its description; a filled tone, `primary`,
  `info`, `danger` or `positive`, is one of the brand's cells, as the site's row of
  actions is, from the same geometry (`@cella/brand`'s `commands.ts`):
  flat along its top and foot, its ends pointed past its words; a row
  of actions marks itself a run (`data-run`, as a page's header, a
  panel's footer, a form's submit row and a dialog's buttons do), its
  buttons and the forms that are their button (`Form` with no fields,
  passed through by `data-through`) a cell's gap apart, and where it
  holds a filled one, or is a group (`data-run="group"`), every button in
  it is drawn as one row of cells, each pair sharing a slanted edge
  parted by one gutter, leaning forward then back from its start, so a
  quiet Cancel beside it takes the shape too, while a run of quiet
  buttons or an icon stays a plain rounded fill; the cell is drawn by
  the style alone, behind its words, from masks the brand writes
  (its tokens.css), so the page the server sends is drawn as it stays,
  with no script; mirrored right to left; its focus ring follows the
  cell 2px outside it; forced colours draw the plain box; every button
  with words leads with an icon, the same verb the same icon everywhere,
  `verb(words)` (`verbs.ts`) naming it, as Approve a check, Refuse an X,
  Cancel an X in a circle, File a file going up; approving and accepting
  are `positive`, refusing, revoking and cancelling a thing `danger`, a
  step forward `primary`, the rest quiet; in a run the negative stands
  first and the positive last (the operator, 19 Nov)),
  `Form` (a write, posting to the route's `write` form for a
  named write, files and all, through `post`, its fields bound to it;
  its button leads with the icon its verb names unless `lead` names one;
  `button`, or no children at all outside New's dialog, makes it its one
  button, its children the hidden values it posts, drawn in the run of
  buttons beside it, as a vote's stances and a header's writes;
  `bare` with an `id` draws its fields alone, its submit a `Button`
  naming it by `form`, as a panel's footer holds it, and after them the
  mark saying why its predicted write did not stand, as its button's
  would; `lead` puts an
  icon before its button's words; `ready` false keeps its button disabled while
  there is nothing to post; the fields a refused write names as `spent`,
  written before it stopped, are emptied; its button floats right, an
  inline form's at the end of its line (the operator, 19 Nov); in New's
  dialog it ends in Cancel, closes the dialog once settled and says a
  refusal's reason itself; a form that is its one button, on a page
  that judged its write refused (`useRefusals`, which `Detail`'s
  `refused` names), draws its button `refused`, with the reason, and
  posts nothing, while a form with fields is judged as it is made, on
  what was given),
  `Hidden` (a value a form posts that no one types, named through the
  form it is in),
  `Field` (text, a number, a date, a time, an address, an email or a
  file, a choice among `options`, drawn by `Select`, a circle (`circle`,
  a select posting the circle's id) or a person (`person`, posting
  their address), in one of its
  modes ([fields](#fields)); `unit` draws quiet after its value or its
  input, a number's kilograms, hours or per cent where `Value`'s own
  kind does not already carry one; its label names
  it by its id and never wraps it; a date is typed in the app's locale
  and posts as an ISO day, its own calendar a button beside it
  (`DateField`): a month of days in the top layer, anchored to the
  field and flipped to stay in the viewport, opening on the field's day
  or today, today ringed and the day chosen filled with ink, a grid the
  arrows move a day or a week in, Home and End to the week's ends, Page
  Up and Down a month, with Shift a year, Enter or a press picking and
  Escape closing it, the focus back on its button; a day typed
  that names none keeps the form from posting and says how to write
  one, until a valid day is typed or one is picked from the calendar,
  which replaces what is typed and drops the complaint; a time is typed
  on the 24-hour clock, as Lanterne writes it, 9:30, 930 and 9h30 all
  reading as one, and posts as `HH:MM`, its own list a button beside it
  (`TimeField`): a time every quarter of an hour in the top layer,
  anchored and flipped as the calendar is, opening on the field's time,
  else the one before it, else 09:00, the focus on the list, naming the
  time the keyboard is on as its active descendant; the arrows move a
  quarter, Page Up and Down an hour, Home and End to the day's ends,
  figures typed reach the time they start (14 reaches 14:00, 9 09:00),
  Enter, Space or a press picks and Escape closes it, the focus back on
  its button; a time typed that names none keeps the form from posting
  and says how to write one; a file is chosen with a button, Choose
  file, that opens the browser's dialog (`FilePicker`), and the file
  chosen shows beside it by its name and size, read aloud as it is
  chosen, with a quiet button that clears it; the whole is a place a
  file may be dropped on, and the file input it keeps hidden inside is
  what the form posts; `accept` narrows the dialog to the media types it
  offers and refuses a dropped file it does not take, saying what it
  does, and a `required` one empty holds the form back, says Choose a
  file and sends the focus to its button; a
  select with a `placeholder` shows it, muted, until a choice is made,
  never a blank; a text area wears no grip of the browser's, growing
  with what is written from its rows to most of the window where the
  browser sizes a field by its content, and scrolling past its rows
  where it does not), `Ordered` (a list a slice's writes reorder, as an
  agenda: each row numbered, with its grip and its columns, what the
  slice puts at its end and a quiet removal when the slice offers one;
  `fixed` drops both once the list may not change), `Prose`, `Note` (a line that says something, a state or a reason; where nothing is shown, `Empty` says so), `Wording` (a policy's legal wording as it reads, each value marked in it, `{role: print-buyer}`, a chip in the sentence: a role and a power in plain words, an amount as money, a day as a date, the mark its title; `marked` says whether a text marks one), `Row` (items side by side, wrapping; `spaced` sets read-only fields apart), the comment parts
  ([comments](#comments)): `Conversation`, `Message`, `Reactions`,
  `AddReaction`, `Remark`, `Rich` and `RichField`, `Icon`
  (Phosphor, duotone, or regular or fill, the weights a page carries), `Outcome` (the last write's outcome, with what plugins' effects did after it (`listed`), floating
  until dismissed above the demo's banner: each write by its action's
  words from `@cella/org-commands` (`Approve expense`), what came of it in
  plain words (`Approved`, `Refused`) and, if refused, the guard's reason,
  with where the notary keeps it, quietly: a settled write's log entry,
  linked to its page; a write of
  several stopped part-way says that those it wrote first stand and only
  the rest is left to send; and a post with no answer reads as unknown,
  since it may have been written), `Command` (Cmd/Ctrl-K: the collections and what the shell knows
  already, `known`, the people by name, searched at once; its items read
  once by the `source` the shell hands it, the shell's query of every
  collection's index, as the pointer or the focus reaches its trigger or
  on its first open, never in the background, the menu saying it is searching, not that nothing matches, while it
  is read).
- `Floating`: what floats at a point rather than from a trigger, a menu at
  the caret or at the pointer, or a toolbar over a selection: in the top
  layer, opened manually, kept in the viewport by its own measured size,
  drawn above the point it is given (`above`) where below it would pass
  the window's bottom and ending at `before` where from it it would pass
  the right edge, as a submenu flips to its parent's other side (`fit` in
  `models/menu.ts`); a press on its buttons never takes the focus, so the
  caret stays. As a `menu` it fades and grows in quickly from the corner
  it opens at.
- `ContextMenu`: what can be done to a target, a chip, a row, a card,
  one menu on every target: the target wrapped, its menu built from `items`, plain data
  (`MenuEntry` in `models/menu.ts`): each item a `label`, an `icon`, else
  its verb's (`verb`, as a button's), a shortcut's hint (`kbd`), what
  choosing it does (`onselect`), `danger` for a write that cannot be
  undone, drawn in the negative ink, `disabled` with the reason it cannot
  be chosen, shown quiet, reached by the keyboard and described by it,
  never named by it, its reason on hover, so a record's menu lists the
  writes its reader cannot make and why, `checked` for a choice among its
  siblings, ticked (`menuitemradio`), `items`, a submenu, drawn with a
  chevron, and `state`, the state it names, as a board's column, its mark
  the state's own as its badge wears it, a status's glyph or its tone's
  dot; a `rule` between runs of them. It opens on a right click at the pointer,
  a long press on touch where the finger rests (a tap still follows a
  link, a drag still drags), the Menu key or Shift+F10 where the target
  has the focus, and from a ⋯ over the target's end, shown on hover, on
  focus and while open, so it is never reached by a right click alone. It
  floats on `Floating`, compact rows on the float's fill with its radius,
  hairline and shadow, the marks in the muted ink, the row under the
  pointer or the keyboard on the hover's fill; a submenu opens beside its
  item on hover, the right arrow, Enter or Space, and shuts on the left
  arrow or Escape. The arrows wrap and pass over a rule, Home and End
  reach the ends, a letter reaches the item it starts, Enter or Space
  chooses, Escape shuts it and Tab leaves it, the focus back on the
  target; opened by the keyboard it is on its first item, by the pointer
  on none. A press outside, a resize or leaving the window shuts it, and
  so does a scroll that moves its target, but not one that leaves the
  target where it was, as the browser tells late of the scroll that
  brought the target into view as it took the focus (`moved`). Its
  state is `MenuState`, one for each target (`useMenu`). A collection's
  view chips wear it. It is three parts, each of its own:
  the target's handlers, an attachment (`menued` in
  `attachments/menu.ts`), which marks the target `data-menu`; its ⋯
  (`More`), small over a chip's end, a control's square at a row's end or
  in a card's top corner, in the card's own surface; and the levels drawn
  (`Menu`). Many targets share one state and one `Menu`, each opening it
  with its own items (`Opening`), as a collection's records do (`Menus`),
  so a hundred rows hold one menu.
- `FormatBar`: the toolbar over a selection, on `Floating`: a run of
  named, titled toggles, pressed where the selection already carries
  one (`active`), and, after them, whatever the caller puts there, a
  link's own control among them (`children`); `RichField`'s and the
  body's both float one over a selection from it, each wiring its own
  marks to `onchoose`. It holds no selection and no marks of its own.
- `CaretMenu`: the menu at the caret, on `Floating`: the caller's items,
  each drawn by `item`, the one the keyboard is on (`active`) scrolling
  into view, "No match" with none; a press calls `onchoose` and reads no
  key itself. The body's slash menu and `RichField`'s `@` and `[[`
  suggestions are both its items, each an item's label and, pushed to
  its end, its hint (`Suggested`, `Floating`'s own `.hint`).
- `Blocks`: a document of blocks, the block editor's surface and its
  read-only reader's, and the look of every kind of block (headings, list
  items with their markers, to-dos, quotes, code, dividers, embeds' cards,
  a block chosen whole, where a dragged block lands), every kind set in
  the body font, Inter (`--font-ui`), headings and all, wherever the
  editor or its reader stands. Core body's components name its classes
  and draw nothing of their own.
- `blocks` (a namespace, `Heading` among them colliding with the panel's
  own, `Block` and `Body` with a kind's own component of the same
  name): the presentational block components a body draws inside
  `Blocks`, each named by this package alone and holding no editing
  behaviour — a block's own row chrome, shared by the editor's
  draggable rows and the reader's plain ones, `Block` (`.block`),
  `Line` (`.line`, the grip and the `Body`) and `Children` (`.children`,
  nested one step under it); its text, `Editable` (the editor's
  contenteditable surface, drawing no content of its own — what is
  inside it is the editor's, painted from Loro — its `placeholder` its
  own and `mount` attached to it once) and `Text` (a reader's own runs,
  a link outermost, then bold, italic and code); then the kind's own,
  `Paragraph` (its text, no box of its own), `Heading` (`level`, 1 to
  3), `Quote`, `List` (`kind`, bulleted or numbered) and `Item` (its
  marker, a bullet, deeper under the last by `depth`, or a counted
  `number`), `Todo` (the UI core's own `Checkbox`, struck through once
  `checked`, `oncheck` hearing a turn), `Code` (`language`, the
  caller's own control, a word or the editable `Select` the editor
  binds), `Divider` (one rule, atomic) and `Embed` (atomic, its content
  wholly the caller's, a thing's card, its picker or `Unknown`), and an
  atomic embed's own picker, `Pick` and `Kind` (the kind of thing it
  asks for). Each takes its text or its content as `children`, its
  attributes and attachments passed through to its own root, so core
  body (or any slice keeping a body) binds the editable `Text`'s
  `mount`, the Loro-bound controls and an atomic block's id, and
  nothing here imports a slice's editing state. The `/specimens/blocks`
  page draws each one, read-only, for the `blocks` e2e scenario's
  screenshot.
- `BodyBanner`: a record's body, its live state for the hydration
  boundary and the e2e scenarios that wait on it, `edit` or `read`
  (`writable`), its hash once it has one, and `opening`, `saving`,
  `saved`, `offline`, `read-only`, `erased` or a problem (`state`), each
  `data-body`, `data-hash` and `data-state`; core body's `Body` draws
  it in `read` while the server's own reader stands, and `Live` once
  the session has joined, a `Note` inside it saying what it means.
- `Select`: the one select, a combobox and its listbox as WAI-ARIA's
  select-only combobox. The button keeps the focus throughout, naming
  the option the keyboard is on as its active descendant, and shows the
  chosen option's icon and label, or its placeholder, muted, while none
  is chosen; its list opens in the top layer, as wide as the button at
  least, anchored to it and flipped to stay in the viewport, placed by
  `models/place.ts` where a browser lacks anchor positioning. The arrows,
  Page Up and Down, Home and End move among the options past the
  disabled ones; typing a label's first letters reaches it, a letter
  again cycling those it starts; Enter or Space chooses and closes, as a
  press does, Escape closes it choosing nothing, and Tab closes it and
  moves on, the focus on the button all along, so it returns there by
  never leaving. The chosen option wears a check; an option may carry an
  icon, be disabled, sit under a heading with the others of its `group`,
  and one may be marked, quietly, as the `default`, which a reader hears
  as ", the default". With a `name` it posts its value in its form, a
  `required` one holding the form back while none is chosen; with no
  placeholder and no value of its own it reads as its first option, as
  the browser's did. Its options are plain data (`Option`,
  `models/select.ts`, whose moves its tests run without a browser), its
  state `SelectState`. A choice is handed to `onchange` and fired as a
  `change` from the button, so a setting commits as it is made; `fit`
  sizes it to what it shows, up to 11rem, as in the View panel.
- `Combobox`: a free-text choice, never the browser's own `<datalist>`:
  a text field whose suggestions, narrowed as it is typed, open under it
  in the top layer, placed as `Select`'s is; the field itself is the
  WAI-ARIA combobox, `role="combobox"` and `aria-autocomplete="list"`,
  naming the suggestion the keyboard is on as its active descendant
  rather than moving the focus from it. Typing or an arrow opens it,
  never focus alone, so landing on it and leaving leaves Escape to
  whatever holds it; the arrows move among the suggestions, Enter takes
  the one the keyboard is on, and Escape closes it, the browser's own
  light dismiss on its auto popover, which an outside click closes too.
  What is typed past every suggestion still posts: its value is its own,
  never held to the list. Its suggestions are plain strings, its state
  `ComboboxState`. `Field`'s
  `list` draws one in the field's place.
- `Checkbox`: the one checkbox and the one switch, one button that says
  whether it is on (`aria-checked`), its box and the text naming it
  inside it, or named by its `label` where it has no text; Space or a
  press anywhere on it turns it once, fired as a `change`. A checkbox is a small box, filled with ink and checked once
  on; a switch (`role="switch"`), a track its knob crosses, filled once
  on. With a `name` it posts its value while on; `required` holds the
  form back while it is off, a terms box as much as a native one, and
  sends the focus to the button.
- `icons`: the Phosphor icons slices may name.

A view whose rows are not its own items links each where its `href`
says, as an inbox's ask links to where it is done.

A `Column` places itself in the list view by `role`: the title, the line
under it, the trailing meta, or the table alone. Its role is where it
goes and what a list shows before a view chooses; a view's Display
chooses which of a list's columns show, the title always among them,
kept as `cards` in the view and its address, so a column the table alone shows
by default can be put in a list's meta. A look's cards' fields are its
own, not a list's: it shows its own default until
the view chooses otherwise.

A value that names a record, a circle among them, is one `Chip`
wherever `Value` draws it: a list's line, a table's cell, a card's
field, a board's column, a group's header and the drawer's
Properties, where it is the record's link as well and goes without its
label. A chip is one compact line, its name ending in an ellipsis
where its place runs out, its collection's icon before it in the
record's own ink, filled one step from the surface it sits on toward
the text ([tokens](#tokens)'s layering), so it reads on the panel, a
card, a grey bar, a hovered row or a popover alike, in either theme. A
person keeps its avatar and name, and is a chip, its avatar inside it,
only in a group's header. A column names the collection its
value is a record of by `record`, as a task's assignee names `people`
and its project `projects`; a property, by an `href` that is a record's
own, `/<collection>/<id>`; a `person` is always one of `people`. The
icon is the one that collection's view declares, which `Cell` reads
from the sidebar's navigation the shell hands `useShell`, so no slice
imports another's to find it. A person wears one person (Phosphor
`User`), as core person's `people` declares, and a circle a group
(`Users`), as core circle's `circles` declares. It stands at the value's size, quieter
than its text, and is hidden from assistive technology, since the text
names the record. A collection that declares no icon, or that the shell
does not mount, leaves its chip with none; an enumeration, as a task's
priority, names no record and wears none.

`Value` draws two kinds besides money and the rest, `percent` and
`hours`, each `models/format.ts`'s own helper, tabular like every other
figure; and takes an `href` on any kind, not a record alone, so a figure
that names what it links to, as a timesheet entry's hours its day, or a
status that links to what holds it, is the link itself rather than a
block wrapped around it.

### Comments

Every comment is drawn by the same parts, flat and quiet: a
record's threads (core body's `Thread`), a motion's discussion and a
document's comments alike, under the record's Activity.

- `Conversation` is a thread: one quiet card, the board's tile's
  hairline, its messages apart by space, replies set in under their
  root, and at its foot the box that replies. A resolved thread folds to
  one quiet line (`Resolved on` its day), which opens it. Its `id` is the
  thread's own, an anchor a notification or Related jumps to, so a slice
  wraps it in no div of its own to carry it; its other attributes, as a
  feat's own hook on the thread (`data-thread`, `data-resolved`), pass
  through the same way.
- `Message` is one comment: a small avatar, the author's name and a
  quiet relative time on one line, the text under them at body size, and
  under that its `foot`, as its reactions. Its `actions`, small icon
  buttons (`Button`'s `icon`: Reply, Resolve, a smiley), sit at its top
  right, shown on hover or focus, always where there is no hover. Its
  other attributes, as a feat's own `data-comment`, pass through, in
  place of a slice's own wrapping div.
- `Reactions` draws a message's reactions only once one is given: a
  small pill chip each, its emoji and count, the reader's own tinted
  with `--accent-soft`, a click toggling theirs. `AddReaction` is the
  smiley that opens the six in one tight row (`Popover`'s `icon`).
- `Rich` draws a comment's text from its Markdown subset
  (`models/rich.ts`): bold `**x**`, italic `*x*`, inline code, links
  `[x](url)` to the web, mail or a path in the app, bullet and numbered
  lists and quotes; a line break is a break and a blank line a
  paragraph, so a plain comment reads as it was written. It is parsed
  into nodes and drawn by them, never as HTML; a slice's `words` draws
  each run of plain text, splitting out its mentions and links.
- `RichField` writes it: a field with a faint edge, `rows` lines at
  rest (two for a new comment, one for a reply, "Leave a reply…"),
  growing as it is written, set as a document's text with no grip or
  slash menu, and no label of its own (`label` names it to assistive
  technology). A toolbar over a selection marks it bold, italic or
  code, links it or makes it a list, as Ctrl or Cmd with B, I, E and K
  do; `- `, `1. `, `> `, `**x**`, `*x*` and `` `x` `` typed become what
  they say; Enter breaks the line. Its submit is a small round arrow
  inside its bottom right, bright once there is text and dim before,
  or Ctrl or Cmd with Enter, in a `Form` drawn `bare`. Where the slice
  answers `suggest`, `@` or `[[` offers suggestions, picked by arrow and
  Enter or a press, each put in as a chip that posts its token. It is
  the browser's own editable text, read back as Markdown on each
  change (`hooks/RichState.svelte.ts`), so the browser keeps the caret,
  composition, undo and the clipboard; a paste is read as Markdown. Its
  `head` sits inside its top: `Remark`, the quote a comment answers,
  with a × that drops it, or read above a posted comment. Its toolbar
  and its `@`/`[[` suggestions are `FormatBar` and `CaretMenu`.
- `Composer` is what starts or answers a conversation: a `Form` posting
  `action`, its other fields named in `hidden`, around one `RichField`;
  a record's own box and a thread's reply box, at its foot, are both
  one, as `Conversation`'s `reply` holds. `boxed` wraps the whole in
  the record's own comment box (`data-box`), which a thread's reply
  box is not, so a page never holds two.

### Panels

A record's body is its blocks, and everything else stays out of their
way. What a slice shows on a record's overview that is not its body is
a panel (`Panel`), and every panel is one system (the operator, 19
Nov): one framed summary, as a figure or a chart sits among text, a
faint fill (the raised step) and a hairline, the column's width, flush
with its left edge. Its anatomy:

- the header, the one heading (`Heading`): its icon, its `title` and
  its `count` muted beside it, then at its end its state's pill
  (`status`, a `Badge`) and quiet facts (`meta`, a `Meta`: a date, "due
  19 Nov", "3 mandates"); `Section`, a tab's content, and the drawer's
  `Card` keep their own roles but draw this same header, so a tab and a
  card wear a state's pill and quiet facts exactly as a panel does;
- the body, what it summarises, composed of the inner elements below;
- the footer, where it has one: `help` on its left, muted, as why a vote
  is not offered or what a threshold means, and its key actions
  (`actions`) as one run of buttons at its right end, so a filled one
  and those beside it are drawn as one row of cells: each in its
  context's tone with an icon saying what it does, a vote's Consent
  `positive` with a check, Object `danger` with a raised hand, Abstain
  `quiet`, an "Open …" leading on with an arrow, a move such as "Move
  to project" whose choice stays a `Field` in the body (a bare `Form`
  there, its submit naming it by `form`).

Header, body and footer share one inset, the record's title's, so
every left edge lines up, and inside it `--inset` is nil, so what it
holds sits flush to it. No button stands in a panel's body, nor a form
drawing its own button: the ui check's `panels` refuses either, a
panel's `actions` and `help` snippets passed over
([enforcement](../../../../../_corpus/doc/enforcement.md)). A record's own
writes, Send, Close, Archive, stay in the page's header, never in a
panel. A slice puts one panel where it has custom content, never a
stack of sections beside its text: the motion's Vote is one, after the
proposal. A record's overview draws its panels after the body in the
`body` layout and as its stack in the `panels` layout, the body then
the last panel, `Notes`, which while it holds nothing is only its quiet
"Add a note", no panel; the slices' computed figures, their `figures`,
are one panel, Figures, of `Stat`s, after the body or first. A figure
earns its place as a quantity a reader acts on or compares, money owed,
a budget against what is spent, hours, work left: never a mere count a
tab or the Activity already gives (a document's versions and comments),
nor what a panel's sentence or table already states (a terms' clauses,
a lines table's totals), nor a nil that says nothing (nothing owed,
nothing shared, no task open); a figure with no value is dropped, and
with none left there is no Figures panel. A panel given no body and no
footer is not drawn, never an empty frame under its title.

Its inner elements are the UI core's, used inside panels and out:

- `Table` drawn `dense`: rows closer, their text flush with the panel's
  content edge and a row's hover reaching into its padding; with
  `totals`, lines ruled off under its rows (net, VAT, total), each
  figure under the last column and a `total` heavier under its own
  rule, or alone with no headers, as a payslip's pay and an expense's
  claim. A `Sheet` is a financial statement alone, never a list of
  totals, which the ui check refuses as a sheet of one unnamed column.
- `Stats` of `Stat`s: computed figures, each a tile one step from the
  surface toward the text, so it stands out on the panel, its label in
  quiet sentence case over its value in the display face, a tone on the
  value alone, a figure naming a record linking to it; tiles of one
  width, as many as fit a line.
- `Field` in its modes ([fields](#fields)): read-only label→value rows
  (`readonly`), set apart in a `Row spaced`; a choice that commits
  (`live`), or that a footer's action posts.
- `Empty`: one muted line where there is nothing to show, "Nothing
  received for it yet", which `Table` draws for no rows; never a `Note`
  drawn `quiet`, which the ui check refuses.
- `Meta`: quiet trailing facts in a header, a footer or a line's end.
- `ViewAs`: a circle's own "View as this circle" / "Stop viewing as this
  circle" button, posting the shell's own `/lens` route; a slice draws
  it rather than the raw form underneath.
- `Tally`: a whole split in parts as one thin bar in proportion over
  its legend, each part's dot in its tone, its label and its figure
  (`kind` writes them, a sum as money); `of` is the whole where the
  parts fall short of it, its rest a bare track, as eight stances of a
  roll of ten.
- `Prose`, `Note`, `Row`, `Cell` and `Diff`, as anywhere.

### Fields

`Field` is the one field, in modes rather than other components:

- as a form's, its default: its label over its input, posting with the
  form it is in;
- `readonly`: its label and its value as text, no input drawn and
  nothing posted, the value drawn by `Value` as its `kind`, else as its
  `type` says where the two agree (a number, a day), a link where it has
  an `href`; every read-only label→value row is one, a panel's and
  `Explained`'s;
- `live`: it commits as it changes, as a setting's does, a pick as it
  is made and a typed value on leaving it or on Enter, Escape taking a
  typed edit back (`committing`); `Setting` draws its field so.

With a `list`, a free text choice offers suggestions as it is typed,
never the browser's own datalist: the kit's own `Combobox` in the
input's place, what is typed past every suggestion still posting.

`bare` draws it compactly: its icon and its
value alone, its label only its tooltip and its accessible name. The
icon is the value's own lead where it has one, else the field's
(`icon`); a quiet word or two before the value (`lead`, "closes",
"quorum"), muted, says what it is where the value alone would not. A bare `live` field fills on hover and opens its `editor` in a
popover on a press anywhere on it, never a pencil, a record's chip in it
staying its link; every row of the drawer's Properties is one.

### Statuses

A record's status is the `status` kind: a state of a lifecycle its feat
declares in its models, `models/status.ts`, as a `Lifecycle`
(`models/status.ts` here): the column it is, `<table>.<column>` in the
feat's own schema, and its states in order, each a value and one of five
fixed categories, `backlog`, `unstarted`, `started`, `completed` and
`cancelled`, with a tone of its own only where the house keeps one
(a member positive, a former member neutral). A column, a
property or an option of the `status` kind names its lifecycle
(`states`), and the kit reads the category, never the word, so an org's
"review" or "à valider" both read as under way:

- its pill is a `Badge` with its category's glyph (`Glyph`) in place of
  the dot: backlog a dashed ring, unstarted a ring, started a ring
  filling by the state's place among the started ones, so active and
  review read apart and in order, completed a disc with a check and
  cancelled one with a cross, each cut out of it;
- its tone is its category's, one of the five status tones: neutral,
  grey, at rest (backlog, unstarted), warning, amber, under way,
  positive, green, completed, and negative, red in the danger hue,
  cancelled; never an ink seeded by its word, and its group's bar wears
  it;
- its order is the lifecycle's: a board's columns and a list's groups
  follow it where the look declares no lanes of its own;
- `open`, `within` and `finished` say which states are open, in a
  category or settled, so a count of what is open, a board's moves and
  the like name no value.

The SQL keeps its own list, the CHECK on the column; `cella check feats`
holds the two equal by `tools/states.mjs`, refusing by file and line a
value one lists and the other does not, a lifecycle whose column no
CHECK lists, a value declared twice and an unknown category. Nothing of
it is in the schema or the notary.


## Never native

**Never native components.** Every control is the UI core's own,
on-brand and accessible by keyboard and assistive technology alike in
every browser, never the browser's: a choice is a `Select`, a free-text
choice with suggestions a `Field` with `list`, its own `Combobox` over
the browser's `<datalist>`, a day a date `Field` with its own calendar,
a time of day a time `Field` with its own list of times, a file to
upload a file `Field`, the UI core's picker, a box to tick or a toggle a
`Checkbox`, a choice among a few a group of buttons (`role="radio"`, as
the icons a saved view may wear). The ui check refuses, by name, a
`<select>`, a `<datalist>` and an `<input>` of type date,
datetime-local, month, week, time, checkbox, radio or file in any
`.svelte` file of the org app, its UI core's among them; a file input
carrying `hidden` passes, as the picker's own, which it keeps unseen
for the form to post
([enforcement](../../../../../_corpus/doc/enforcement.md)).

## Settings


A settings page is a plain form, `Settings`, its fields filling the
centred column as a record's body does, one `Setting` a row: its
label, beside it who changes it where the reader's own write does not,
and its current value in its field. Who changes it is one quiet icon,
`Who` (`who` in `models/settings.ts`): the motions' scales where a
circle changes it by motion, named in its tooltip ("Assembly changes
this by motion") with why, in the guard's words; the same in the accent
where the reader's change waits among the changes to propose; a host's
drives where a host sets it; a lock where nothing the reader may write
changes it. A field the reader saves wears none. The icon is a button
the keyboard reaches, its name the few words and its tooltip, shown as
the pointer rests on it or it takes the focus and hidden by Escape, its
description, so assistive technology reads both; no line under the
field repeats it. Every field is editable, whoever reads it, and the
form has no Save: each setting commits as its field does. A pick, from
a select, a checkbox, a radio or a calendar, commits as it is made; a
typed value commits when focus leaves the field or on Enter (Ctrl or
Cmd with Enter in a text area), and Escape takes a typed edit back
(the `committing` attachment). A value committed as it was in force
does nothing. A slice declares each setting with the write that
changes it directly, if any, and the motion kind that changes it
otherwise, its arguments filled from the field (`models/settings.ts`).
A setting's field is one `Field` draws, or an arrangement, `Arrange`,
where it declares its `choices`: a fieldset of the tree of choices on
show, in their order, each at the top level or in an accordion, and
under it those not shown. Where a choice sits is all there is to say of
it, with no toggle and no field naming its accordion: it is dragged,
by the pointer or the keyboard (`placing`), into an accordion or out of
one, along the tree, or down among those not shown, and an accordion
is dragged as a whole, or among those not shown with all its choices.
An accordion's heading renames it, and New accordion makes an empty
one to drag choices into, which the listing holds once one is in it.
Its value is one listing (`models/arrange.ts`): the choices on, in
order, separated by commas, an accordion's run after its name and a
colon, the runs separated by semicolons, as a circle's features are
written ([features](../../feats/circle/index.md#features)). One declared
`grouped`, as the org's layout is, puts every choice on show in an
accordion, called a group: a choice lands in a group only, never at the
top level, a group named blank keeps its name, New group makes one, and
those not shown are not enabled. How to drag is the help icon's tooltip
beside the label, `Who` with an i, as any setting's `help` is.

A setting of `type` `toggle` is a switch, `Checkbox` as `role="switch"`,
its value `yes` or `no`, each turn a commit; at `depth` 1 it is drawn
under the setting before it on a guide line, and `disabled` it waits, as
a feature's switch waits on its group's. One declaring `post` posts the
fields it gives for its value in place of its own, and alone, one write
in flight of its own, so a circle's switches each save one row
([features](../../feats/circle/index.md#features)).

A record's page draws a field it saves in the same way: its block draws
`Settings` with that one setting, its write posted with the record's id
as an item's are, and the page has no Save button either; a record's
own words are its body, as a contact's notes are, never such a field
([contact](../../../feats/contact/index.md#shell)).

A settings page is served at `/settings/<name>`, listed in Settings'
sidebar under its group, or, a page of one thing, at
`/settings/<name>/<id>`, which its slice reads for that id and its
writes are posted with, as an item's are; it is not listed, since the
sidebar names no thing, and the thing's own page links to it, as a
circle's links to its features page. While it is open, Settings'
sidebar stands in place of the features as on any settings page.

A setting (`Declared`, as the package exports its type) names its
field, its value in force, the page action that saves it, if one does,
and, where the reader's write would be refused, why, as its slice reads
the guard's reason before anything is written; and the motion that
changes it otherwise: its kind, its arguments from the value typed and
the one it replaces, those the reader may change before proposing
labelled as the New form labels them and the rest carried as they are,
and the words its title says the change in. The form is handed the
circle that decides its motions and the deadline asked for, as its
slice reads them. The dev server alone serves a specimen of a form
mixing the two kinds, `/specimens/settings`, a page of no slice that
reads nothing and has no actions, for the browser test to see the
dialog on.

A setting the reader may change saves by its write as it commits,
through the page's writes as any form's: the write posts the fields
it saves that differ from their values in force (`posted`), so one
left as it is never posts and a contact detail never set stays unset.
Each write has one post in flight at a time: a commit made while it
posts waits for it to settle, then sends the values as they stand.
A kit test drives this queue itself (`SettingsState` through the
page's `WriteState`, `ts/_tests/saves.test.ts`): a setting turned
back while its save flies is sent again once that save stands, a save
lost on the way leaves its field saying so and sends nothing more of
its write until a reload, and an edit waiting when the page moves on
is dropped, never sent to the record now open.
Under the field, in a quiet line, a mark says how the commit went,
announced as it changes (`aria-live`): Saving… while it posts, a brief
Saved once it settles, or Not saved and the refusal's reason, the
field keeping what was typed; the shell shows the outcome as for any
`Form`, the write's that names one, as the theme's cookie names none.
A setting the reader may not change, since its write needs a mandate
they lack, or since only a motion changes it, never posts a write. On
the settings pages its commit puts the change among **the changes to
propose**, a basket for each circle that decides, since one motion goes
to one circle (`BasketState`, `useBasket`, `models/basket.ts`): the
field keeps the value typed, its icon turns to the accent (Proposed to
Assembly), and a quiet line under it shows the value in force struck
through. A change back to the value in force takes it out. The basket
gathers across the settings pages, a change named by its page, the
thing the page is of and its setting, and is kept for the session in a
cookie, `cella-basket`, which the browser alone reads as the page
mounts and a sign-in or a sign-out clears; nothing of it is written
before it is proposed. While any change waits, the settings pages'
sidebar holds them (`Basket`), standing in the drawer and opening on
them as one is gathered: for each circle, "3 changes to propose to
Assembly", each change in a line, from what to what, with its own
removal, and Review and propose and Discard. Review opens one `Dialog`
(`ProposeBasket`) showing every change as its diff (`Diff`): the tree
of an arrangement with its marks, a plain value from the one in force,
struck through, to the new. Under them the motions' New form,
prefilled: its title, the one change's or each one's joined, the
circle, the deadline it asks for, and the proposal. Propose posts it to
the `basket` write of the page the first change was made on, with each
change's page, thing, setting and value, which the server turns into
the actions, never those a client names; a refusal keeps the dialog
open, saying why, and once proposed the basket empties. A page mixing
the two kinds saves what the reader may change at once and gathers the
rest.

A settings form with no basket above it, as a record's page draws for
one field, offers the motion at once: its commit opens
`ProposeInstead`, a `Dialog`, one a commit, which says plainly that the change needs a motion of
the circle that decides it, shows the change from the value in force
to the one typed, and says why in the guard's own words, the refusal
its write's guard gives as early as it can, with the values it read
(`proposal`). Its form is the motions' New form, prefilled: the circle
that decides it (`motion.decider`), its title saying the change
("Rename Coordination to Operations"), the action it carries with its
arguments, from the value typed and the one it replaces, and the
deadline the procedure its requirements fix asks for. The reader may
edit any of it before proposing; its primary action, Propose to the
deciding circle, posts it to the page slice's own `propose` action,
the outcome naming the log entry that proposes the motion, and the
field, marked Proposed, shows the value in force again, the change now
the motion's to make. A refused proposal keeps the dialog open, saying
why. Cancel, Escape or a click outside it takes the change back, the
field showing the value in force. A setting no motion is declared to
change, or with no circle to decide it, is marked Not saved.

Something new that only a motion makes, as a circle's role, is no
setting: it is composed whole and proposed as one motion. `Compose` is
a quiet button, as Add a role…, opening a `Dialog` of its fields, each
an argument of the motion's one action (`Composed`,
`models/compose.ts`), none of them a key the write can take itself,
as a role's id is taken from its name; above them, why a motion makes it, in
its guard's words. Its primary action, Propose to the deciding circle,
posts the motions' New form to the page's `propose`: the circle that
decides it, the title its slice words from what was typed, the
deadline the circle asks, and the action's arguments, typed and fixed.
The guard judges it: a refusal keeps the dialog open with what was
typed, saying why; a proposal closes it empty.

The Settings section opens on Account, the acting person's own
settings at `/settings/account`, which the account menu at the
sidebar's foot links to as well: a `Settings` form of their name, email
and phone, each saved by `profile`, by the legal mandate `keep-profile` where the org's form enacts one, on their own,
and their theme, light, dark or the system's, saved in its cookie and
worn as it is chosen, each saved as it is left; and
under it their devices, the one their session signs with marked as this
device and each other current one with its revoke, as on their page.
Its fields are all the reader's own, so none opens a motion.

Organization, the org's own, comes first under Organization at
`/settings/organization`, which the org menu's Settings opens: a
`Settings` form of the org's particulars in force, its name, legal
name, legal form, capital, seat, SIREN, trade register and VAT number,
none saved by anyone's write, since only a motion of the assembly
adopts them ([the org's
particulars](../../feats/circle/index.md#the-orgs-particulars)). A value's
edit, as it commits, joins the changes to propose to the assembly, and
the motion proposing them carries one Adopt a policy replacing the
particulars with every value changed, its procedure the one their
protection fixes; and under the form,
read-only, the scope's address and its timezone, each with the host icon beside
its label, its tooltip saying a host sets it and why ([the notary](../../notary/index.md#settings)). Membership-motion
serves it, as the graft that proposes the assembly's motions
([membership-motion](../../../grafts/membership-motion/index.md#shell-of-the-roll)).

## Posting a write

`post(start, prove)` is how every write leaves a page, a form's, a
dropped card's, an agenda's move and a document's edit: `start` is its
first post, the route's `write` form submitted or its `send` command,
and while the server answers with what to sign it signs it with the
device this browser keeps for that scope, actor and device, and sends
the proof back by `prove`, naming the run it answers ([trust](../../../../../_corpus/doc/trust.md#keys-and-addresses)).
It ends with the write's outcome, Settled, Refused or Pending. The
page's writes are `useWrites` (`WriteState`): the root layout makes it
and shows its last outcome, until the next page; each route names how
its page writes (`serve`, a `Route`: its `write` form, an instance a
form, `send`, `prove`, the queries it reads and how it reads again);
`post` there asks for the page's queries with each proof, so its
outcome comes back with them refreshed in the same flight, and `send`
posts a write by the page's script, as a drop does. A `Form` spreads its
instance on its element and submits through it; each field in it is
named through its `FormState` (`useForm`), bound to the instance's
form, so `Field`, `Grid` and `Hidden` post as SvelteKit's remote forms
ask, and a field outside a form keeps its name. A post that gets no
answer it can read, the
connection dropped or a proxy answering in the server's place, throws,
which the editor's sync reads as being offline; a `Form` shows it as an
`unknown` outcome (`lost`), since the write may have been made, keeps
what was typed and asks for a reload before it is sent again.

Leaving a page loses no write. While any write of the page's
`WriteState` is under way, sent or waiting (`underWay`), the page asks
before the tab is closed, reloaded or sent to another site
(`beforeunload`, the browser's own prompt), and asks nothing once every
write has ended; a move to another page of the shell asks nothing, since
the write goes on, pinned to the record it was made on. A form's write
on a record's page, a create and a board's drop are kept, as a
property's change is, in this browser's drafts the moment they leave
(`keep`, by who is signed in and the demo copy, under the idempotency
key the write goes with, which a `Form` posts in a hidden field bound
as any is, `keyField`, fresh after each post (`FormState`'s `once`),
with the command, its fields and what its replay is judged by),
and dropped once their outcome is known: it stood, it was refused or
failed, or it was taken back before it left; one with no answer stays
kept. A write a closed tab or a crash left in flight is posted again
(`left`, `replay`, `resend`) under the key it first went with, so the
server makes it once, a repeat answered by the first post's run, its
first post asking back the page's queries the route's `send` brings
(`sent`), since that run may have ended and no proof follow to bring
them: a record's as its record's first read lands, drawn as its page
predicts it, and only where the record still reads as it was made over,
by the stamp of that read
(`stamp`); a drop as its board shows its card, as it mounts or once a
filter, a page or a lane's Show more brings the card into its rows,
drawn moving, only where its card still reads the column it left, a
board taking only the drops of cards it shows, so one whose card it
does not show stays free for whichever tab or board shows it first;
and a create, by its key alone, as its
page first loads. One no longer read as it was made over, and every
write on the record after one that did not stand, is dropped unsent, and
a quiet notice says which write was not sent again. A write carrying a
file is never kept, since no draft holds one. While the tab that kept a
write is open, holding its lock (`navigator.locks`), no other tab
replays it; and a tab takes each write it replays under that write's own
lock, reading and taking it under the lock and holding it while the tab
is open, so no two tabs, nor two boards of one, replay one, however late
one tab's storage reaches another. A browser without locks replays no
kept write, since it can tell no open tab from a closed one; each stays
kept until its day runs out. The server keeps a key a day, as long as a draft lasts, and forgets
every key on a restart, after which a create a closed tab left in
flight that had reached it is made again by its replay. The devices are
kept in IndexedDB by
`hooks/kept.svelte.ts` (`keep`, `kept`, `held`), each private key a
CryptoKey the browser made, or derived for a fixture member, never
exported.

### Immediate intent

A write answers at once, as [immediate
intent](../../../../../_corpus/doc/architecture/code.md#immediate-intent) says,
and the kit's write path paces it for every slice. `WriteState`'s
`intend(intent, value, posting)` posts a write to one element, whose
`IntentState` (`models/intent.ts`'s `Intent`) shows the intended value
the moment it leaves, is `busy` only past `BUSY`, 100 ms, and `moving`
only past `MOTION`, 400 ms, never where the reader prefers reduced
motion, and settles to the value it wrote once it stands. A drawer's
property (`Properties`, `PropEdit`) draws the value chosen at once,
its popover closing without waiting, and its row is pending past
100 ms. The `pending(on)` attachment paces any element the same way,
setting `aria-busy` past 100 ms and `data-moving` past 400 ms, which
its style animates only under `prefers-reduced-motion: no-preference`:
`Button`'s `busy`, a comment's send and a setting under save use it, and a setting says
Saving… only past 100 ms. Nothing disables a form or the page while a
write waits.

A write refused or failed returns its element to the value last
confirmed and says why, in the guard's words: a property's row shows
the value in force again with a mark whose tooltip gives the reason,
and a setting reads its value in force with "Not saved: " and the
reason. An element posts one write at a time (`written`): a write made
while another is under way waits for it, and only the latest of those
waiting is sent, the rest answered as `skipped` without a request, so
no stale run holds one of the server's slots until it times out. An
answer to a write superseded while it flew is ignored, its outcome
never shown, though where it stood it is what the element returns to
should the newer write not. A write whose outcome is unknown, lost on
the way, may still be running on the server: until the page is loaded
again no write to its element is sent, a setting's included, lest it
commit first and be overwritten; each returns the element to the value
last confirmed, asking for a reload. A property's popover opens on the value
intended, so a choice made next builds on it. A property's intent is its
page's and field's, its idle value the page's, and its write goes to the record it was made on, by
the route pinned to that record (`pin`), however long it waits; its kept draft
takes the value last confirmed again as it leaves, so a reload after a
write before it stood still replays it, through the field's own intent,
so an edit made while the replay flies waits for it. A first post that got no answer is sent once
more (`retried`): a command names the state it sets, and its first post
commits nothing until its proof comes, so the second send never writes
twice; a proof is never sent again.

A form's write whose result its slice decides shows it at once where
the record's page predicts it: `Page`'s `intends(action, data, by)` is
the record as the write `action` would leave it, made by `by.actor` on
`by.day`, the scope's day the record was read on (the record read's
`day`, `cella.verdict_date()`, as the notary dates a verdict; the
browser's where a read gives none), from the form's fields,
`by.fields`, the slice's own evolve applied to the event its command would
log, or null where the page predicts no such write. `by.fields` are
what the form submits, by the plain names its slice's command reads
them by, not the names the form binds them to (`bound`, read back by
`fielded` in `models/bound.ts`): a field given once its text, one given
several times its texts in order, a file none; a page reads a field as
its command reads it and predicts nothing from one its command would
refuse, as project's Set budget reads its amount. The record route
holds the record's intent (`useRecord`, `RecordState`) part by part,
the owner's item and each extension's data on it, each predicted by
its own slice's page: one `IntentState` per part over what it read, so
a membership's Withdraw on a person's page is predicted by
membership's `intends` over its own data. It draws the page from each
part intended while a write to it is under way, the record marked
unconfirmed (`RecordState`'s `unconfirmed`, handed to `Detail`, whose
column, `Centred`, and whose name and Details, `PageFrame`'s, are
`aria-busy` past 100 ms in the kit's pending tone, moving past 400 ms)
until the read its write brings lands, so a predicted Approved never
reads as one the log holds; a screen reader hears "Saving…" past
100 ms and, once that read lands, "Saved" where the writes stood
(`stood`), nothing where one did not, whose form's mark says why
(`saying`); and once its writes
have ended, from what they left (stood, the part intended; not, the
part read before them) while the part is still the read they were made
on, so the record never shows that older read between the write's
answer and the read it brings; from the part read otherwise, so the
settled entry replaces the prediction as the write's answer reads the
record again. A `Form` on the page whose
action its page predicts posts through `intend`, one write per part
at a time, the next predicted from the one intended; refused or failed,
the record returns to the one read last, and the form's button carries
a mark whose tooltip gives the reason; but where that is the read the
write was made on, which another's write may have moved past, as the
refusal may say, the page keeps drawing what the write intended and
reads the record again at once (`useRecord`'s `again`, bound to the record
the write was made on, tried again after one, two and four seconds where
a read fails), drawing it as
read once that read lands, the same read where no one wrote, so a
refusal never draws a read the log has left behind. A `Form` marked
`creates`, whose write makes a record no page shows before it stands,
as an agenda item or a receipt, asks its page for no prediction and is
sent behind the record's predicted writes (`after`), as one its page
does not predict is. A `Form` marked `verdict`, whose command its
slice marks `verdict` on its label as its guard judges what the browser
cannot see, a limit, a budget or a tally, as expense's approve and
motion's close, asks for no prediction either: its button is pending,
at the kit's pace, and the record drawn as read until the notary
answers. `ui-check` refuses any other `Form` on a record's
page whose write no page predicts. A block that posts a write by
its own script, not by a `Form`, as membership-project's placing does from
its property's popover, posts it the same way by `useIntend`, whose
function takes the write and its fields as a form would submit them:
through `intend` where the record's page predicts it, sent behind the
record's predicted writes under way (`after`) where none does. A record's predicted writes are a
chain (`models/chain.ts`'s `Chain`): one is sent only once every write
made before it stood, and one that did not, refused, lost or superseded
before it left, takes every write after it with it, none of them sent,
each answered with its reason, which the form of the write that did
not stand shows. Once every write of a chain has ended, the next write,
predicted from the record as read, starts a chain of its own, so a
refused write may be made again; after a write lost on the way, whose
outcome is unknown, none is sent until a reload. A write no part
predicts, made while a part's chain holds, a write on it not yet ended
or one lost on the way (`Chain`'s `holding`), joins that chain all the
same (`after`): it is sent only once the writes before it stood, as
membership's Erase, which the predicted Withdraw draws, is sent only
once the Withdraw stood, and never where it did not; made again once
the chain is done, it is sent at once and the reason kept for it goes
(`ts/_tests/record.test.ts`). The header's writes are pending
past 100 ms while the record's write waits (`Detail`'s `writing`). The
kit predicts nothing itself: a page without `intends`, every slice's
but expense's, bill's, membership's, invoice's, timesheet's, task's, motion's, payslip's, project's, account's, contact's, document's, returns', meeting's and core person's, and the extensions of invoice-project, expense-project,
account-membership-transaction,
account-membership-payslip-transaction, document-membership,
meeting-membership and membership-project, until its slice's evolve runs
in the browser, posts its forms as before, and the guard decides on the
server either way. A write is predicted on one part, the first whose
page predicts it: a graft's write that is the extended feat's own
command, as invoice-transaction's Void is invoice's,
returns-transaction's Distribute and motion-returns' Approve are
returns', is predicted by that
feat's page, by its own verb, and the graft's data, the entry its
posting makes, which the server numbers, by none. A create's form, as
a New form's, or employment's, file's, import's and report's, core
field's Define, meeting's agenda item, invoice-transaction's payment,
expense-file's claim and receipt, account-membership-transaction's
payment in and draw, document-meeting's minutes begun, meeting-motion's
tabling, a motion proposed by employment-membership-motion's or
membership-motion's forms, a stance, project-task's new task,
project-timesheet's time, membership-project's share and
employment-project-timesheet's week, each a create, is predicted by
none: the record it makes no page shows before it stands.

The sign-in page (`SignIn`) shows what a real member sees, in a card of
its own on the pre-sign-in `Gate`, which is wide there to lay out the card
and the test list. The card reads "Continue as" each person this browser
keeps a key for, one full-width row each, the name alone, with a quiet
remove at its right end that forgets the key in this browser (after a
confirmation unless it is a fixture member's); with none it says this
browser is not signed in and points to the invitation link or to Link
device. Below the rows, "Link device" and, right-aligned, a quiet Help
popover explaining the ways in: an invitation's link for a first device, or
this browser approved from a device the person already uses; it opens
leftward from its button (`Popover`'s `align="end"`). Link device is a
step of its own: it takes over the whole card, with a Back at its top
left that returns to the card as it was (Escape too, `SignInState.leave`).
It asks for the person's address and a name for this browser, then
makes a key here (`SignInState.make`) and shows its QR code and link,
which open the person's Account settings on a device they are signed in
on, with the key and its name filled in, and a pairing code (`pairCode`)
to type there, since a link alone must not enrol a key; "I approved it,
sign in" then signs in with the key. The dev server's fixture members,
and a demo's members, are a list with no panel at the right edge of the
screen ("Test accounts" or "Demo members"), below the card on a narrow
one, each row with all its circles as compact chips on one line, the name
giving way first; a person the card already shows is not offered again,
and in a demo's room a member another browser leased reads `taken`,
disabled.

## State

A component holds no state of its own: the collection's filter and row,
whether its New is open, the command menu, the dismissed outcome, the
drawer's opening, the lens and the people's names, what a date field
holds typed and says of it and the day its calendar is on, what a time
field holds typed and whether its list is open and the time its
keyboard is on, the file a picker holds and why it refused one, and
whether a select is open and the option its keyboard is on, a context
menu's levels open and the item each is on, and a view chip renamed in
place, are state classes in `hooks/` (`CollectionState`, `CreateState`,
`CommandState`, `ShellState`, `DateState`, `TimeState`, `FileState`,
`SelectState`, `MenuState`, `ViewsState`),
and the sign-in and
an invitation taken up (`SignInState`, `JoinState`), each reached through
its `use*` hook, as [architecture](../../../../../_corpus/doc/architecture/package.md#client-state)
describes. `ShellState` imports no router: the shell hands its `follow` the
router's `afterNavigate`, so the class stays plain TypeScript where a
slice's block reaches it through `useShell`, as a circle's View as
this circle reads the lens. `useSection` hands a `Section`'s title down, so an empty
`Table` in it says "No roles" in one quiet line, with no headers.

## Loading

A route loads the script of what it draws, and no other
([page loads](../../shells/web/index.md#page-loads)). A slice's client side
is read by every page, for the sidebar, a collection's columns and a
record's properties, so it names its components, a record's blocks, its
create form, its actions, its comments and its settings pages, through
`lazy(() => import('./Name.svelte'))`: a component as any other to the
host that draws it, whose module is fetched the first time a host draws
it, once (`Lazy`). On the server and as the browser hydrates the page it
was served, the module is awaited where it stands, so the server renders
it whole and the browser hydrates it once it has come. On a page the
browser draws after, which the root layout marks in the context as it
mounts (`useHydration`), it is drawn at once if fetched before, and
otherwise once its fetch has come, the page drawn without it meanwhile:
never awaited there, so going back from a page whose blocks are still
fetched draws the page history returns to, and runs its effects,
without waiting on them. The layout check and the create-form checks
read a component named so as one imported (`ui-check`). The curated
record icons are fetched the same way, each as a record first wears it,
so a page loads only the icons its records wear; the picker's grid
fetches the ones it shows. `Icon` draws an icon in one of three
weights, duotone, regular or fill (`weights.ts`), and the web shell's
build keeps only those three of the six each Phosphor icon holds,
failing on an icon it cannot cut so; a weight drawn is named there
first. The kit's package and the body's declare no
side effects but their stylesheets
(`"sideEffects"` in their `package.json`), so a page importing one of
their exports loads that export's modules and none of the rest: a
stylesheet is the only module either imports for its side effects
alone, and any other such module would be dropped from the bundle.

## Plugins

A host declares a socket in its `./models` with `socket<Props>(feat,
name)` from `@cella/org-ui/models`, a plain value its plugs are keyed
by, never a string ([how a plugin
acts](../../../../../_corpus/doc/architecture/plugins.md#how-a-plugin-acts)). A
plugin's client side, a `Tie` named `<owner>-<host>`, holds its plugs,
each `plug(socket, offer)`: the plug its owner offers in its
`./bindings`, `offer(component, label?)`, whose component fills the
socket, drawn with the socket's props, and stays the owner's; a slice
plugging its own component into a socket writes `plug(socket,
component, label?)`. `plugging(ties)` makes
the plugs the root holds, keyed by socket, refusing as the shell loads
a plug into a socket its tie's host does not declare and two ties of
one name. The root's layout hands them down with `providePlugins(plugs)`,
and a host's component reads a socket's with `usePlugins(socket)`, none
where nothing fills it or no root handed any down.

A feat's client reads a change flag of its own, a change not yet whole
([flags](../../../../../_corpus/doc/architecture/flags.md)), by
`useFlag(feat, name)`, a getter of whether this scope turned it on. The
root's layout hands the scope's flags down once, `provideFlags`, from
what the shell reads, lazily, so a page sees the shell's latest; a flag
the scope does not hold throws, never reading as off, and with no root
handing flags down, as in a component's own test, every flag reads off.

## Presence

A record's page shows who else is on it and reads the record again as
someone else's write about it settles ([presence](../../../../../_corpus/doc/architecture/the-shell.md#presence)).
`usePresence` (`PresenceState`) holds it, made by the record's route,
which names how its page is present (`Present`): the record it shows,
the address of its stream, whether the browser has started to leave
the page, how its browser says it is on the page,
where it points and where its caret is, each call taking the signal
that aborts it, and how the page reads the record again. In the browser alone, while the
page is in view, the state holds the record's stream open, an
`EventSource` of `Heard`, as core body's live session holds a body's,
and says the page is there as it opens and every 20 seconds after; put
out of view, or moved to another record or away, it closes the stream,
which is how the page leaves. It reads the record again each time the
count of changes it hears grows, and once as a stream opens
again; its `people` are the others on the page, by address. `Presence` draws them
in `PageFrame`'s header, before the page's writes, as `Detail`'s
`present` hands them: each person's `Avatar`, overlapping, their name
as its tooltip (`attachments/tip.ts`) and its label, at most four and
then how many more; nothing while no one else is there.

Its `pointing` are where the others point and what they select.
`Pointers`, the last of `Detail`'s column (`Centred`, which places
what lies over it), draws them over the column for a reader of the
record alone, as `usePresent` hands the route's state: each one's
`Cursor` in their ink with their name beside it, their selection's
boxes washed in it, each placed by fractions of the column; it lets
every pointer and click through. It says where this page's pointer is
in the column, none once it leaves it, and the boxes of a selection
inside it, by the state's `point`, which sends the latest alone at
most every tenth of a second while the stream is open, and again as
the page says it is there. As the browser starts to leave the page
for another document (`beforeunload`, or `pagehide` where none came
first) the state closes its stream, aborts every call of its own under
way, its beat, its point and its caret, and says nothing more, so it
leaves nothing for the browser to cut off as the document goes, which
WebKit reports as an error of the page's even where the call's
rejection is handled; an abort is the page's own, which no browser
reports. A browser that started to leave before the state was made,
as from a page left before its script has hydrated it, cuts off at
once every request the state opens after, so the state asks its route
as it starts whether the browser has started to leave, and where it
has, opens nothing and waits for the same evidence as though it had
heard the start itself. Put out of view or moved to another record, it aborts the
calls under way for the record it leaves the same way. It opens the
stream again and says where it is once there is evidence the page
stayed: a pointer or key pressed in the window, the page shown again from
the back-forward cache or the document turning visible, or five seconds passing with no such
sign at all, so a navigation still uncommitted five seconds on may
still cut off the stream it opened again.

`Carets` draws named carets at given screen positions, each in its
person's ink, with its selection, if it has one, washed in it, fixed
to the viewport, letting every pointer and click through: it knows
nothing of Loro or of a body's blocks, only a list of `{ who, rect,
selected }`, the pixels a caller already resolved. Core body's own
editor is its one caller today, resolving a collaborator's caret
against its own drawing of the block the caret names
([the editor](../body/index.md#the-editor)), but nothing here ties it
to a body; the state's `carets`, carried the same way `pointing` is,
and the state's own `caret` to say where this browser's is, are
`PresenceState`'s alone.

## Dragging

Every list that reorders, reorders by dragging; the ui check refuses up
and down arrow or caret buttons that move things. The primitives:

- `models/drag.ts`: a drag as plain data (the list, the item lifted, the
  index it would take, pointer or keyboard) and its moves: `start`,
  `over`, `step`, `drop` (the move, none when it lands where it began),
  `cancel`, `slot` (where the indicator goes) and `reorder` over a list
  of any type; a list that nests lands its items on places instead
  (`placing`).
- `DragState` and `useDrag()`: the page's one drag as state, so any
  component shows where an item will land (`before(list, i)`) and dims
  the lifted one, with the announcement for assistive technology.
- `sortable(drag, { list, axis, label, onmove })`, an attachment on the
  list: its items carry `data-drag-item` and `data-drag-index`, each
  item's handle `data-drag-handle`. The pointer (mouse, touch, pen) lifts
  past a few pixels, drags a floating preview, drawn inside an empty
  copy of the list so the list's own styles reach it (inside a popover,
  in its top layer, so it shows above it), scrolls the list's scroller
  near its edges and drops on release; Escape cancels. On a
  focused handle the keyboard lifts with Space (or Enter on a button),
  moves with the arrows, drops with Space or Enter, cancels with Escape,
  each step announced in a live region; `keys: false` leaves the keys to
  the list, as a table's header, whose Enter orders by its column, moves
  by Alt and an arrow. `onmove(from, to)` hears the drop.
- `DragHandle` (a labelled grip) and `DropIndicator`, the one line where
  an item will land, from the tokens.
- `placing(drag, { list, lift, describe, onplace })`, an attachment for a
  list whose items land on places it names, not only between its items,
  as an arrangement's choices land in an accordion or out of one, at the
  top level or among those not shown, and its accordions as a whole. Its
  items carry `data-drag-item` and `data-drag-key`, each handle
  `data-drag-handle`; while one is lifted the list draws its places, a
  line each (`data-drop-place`), indented as deep as the item would
  sit, or an area (`data-drop-zone`) that takes it anywhere inside. The
  pointer aims at the zone under it or the nearest line, the one as deep
  as the preview's left edge where two lie together, as the end of an
  accordion and the top level after it do; the keyboard lifts with Space
  or Enter, steps through the places with the arrows and drops with
  Space or Enter, each place announced in the list's own words
  (`describe`), Escape cancelling either. `DragState` holds the lifted
  item's key beside its drag (`placing`, `aiming`, `holding`).

A handle may be a link, as a board's card and a view's tab are: each
attachment refuses the browser's own drag of a handle (`dragstart`),
which would cancel the pointer's and snap the item back, and `Tile`'s
link on a board is not `draggable`.

A table's columns by their headers in the table itself
(`Table`'s `onmove`, kept in the view's order as the View panel keeps
it; the operator, 19 Nov), the viewer's own view tabs, a document's blocks and a meeting's agenda reorder this way, and an
arrangement (`Arrange`) places its choices so;
`Popover`, `DragHandle`, `Ordered`, `sortable` and `useDrag` are
exported for slices to compose.

`Repeat` is a list of rows a form builds up and tears down before it
ever writes, as an invoice's lines or a motion's choices: each row the
caller's own fields, dragged to reorder as `Ordered`'s rows are, with a
quiet grip and removal and, at its foot, Add. Where `Ordered` reorders a
list a slice's own writes already keep, `Repeat` holds its rows wholly
in memory, in a `RepeatState` (`useRepeat`), until the form posts them
all at once; its moves, add, remove and move, are `models/repeat.ts`'s
plain functions, which tests run without a browser, `RepeatState`
wrapping them in reactive state.

## Fields and charts

`models/query.ts`, exported alone as `@cella/org-ui/models` for the
server, types a collection's fields from its columns' kinds (money and
number, date, a badge as an enumeration, a person, a circle, else text),
and a view as a plain object the server checks against them: its
conditions (a field among some of its values, a date in the month or
year of the scope's day), its grouping, its order and its fields. A
view's layout is a list, a table, a gallery, a board or a calendar; the
dashboard layout and its widgets are retired, and a view saved in it opens in
its collection's own layout; a dashboard is a view a circle
publishes ([views](../../feats/circle/index.md#views)). `Bars` draws a bar chart, each value a row
with its label, its bar beside the largest and its figure as text, so it
reads without the bars, as a custom report's chart does; the panel that
holds it gives its heading.

## Accessibility

The `a11y` e2e scenario (`apps/org/core/shells/web/_e2e/a11y.test.ts`) scans, with
axe-core through Playwright, the sign-in page and, signed in as
Camille on Lanterne, the Inbox `/` lands on, every collection the sidebar mounts in
its default view, the first item each lists and its form open on
New, in light and in dark, on Chromium, Firefox and WebKit. A
violation of impact serious or critical fails it. What it found when
it was added is fixed in the component that draws it, never in one
page; a violation whose fix would change the design system's look (a
token's colour, the navigation, the layout at narrow widths) waits for
the operator's design session, listed in the scenario by its axe rule
and the page it is on, so the list only shrinks and a new violation of
that rule elsewhere still fails. It lists none.

What it holds the components to: a popover's trigger is named by its
visible text, the org's mark and the account's initials hidden from
assistive technology; a list of errors is a list inside its live
region, never a list made one; and a region that scrolls with nothing
in it the keyboard reaches, the page frame's content or a table's
strip, is a tab stop named for its page or its section while it
scrolls, so the arrows scroll it (`scroller` in `models/keys.ts`).

## Types

Core's four view specs are constructors in `models/view.ts`, each
returning a typed handle (`ViewHandle`): `collection`, `page`,
`card` and `dashboard`, a page, a card and a dashboard naming their
collection by its handle; `extend(collection, added)`, an `Extension`,
what a slice adds to another's collection, named by its handle, never
its name; `mounted` composes a slice's handles into the
`App` the shell renders, with its extensions and its settings pages,
which no spec holds, as the slice exports them beside its handles,
refusing one of a collection the slice does not declare, a second of
one spec for a collection and a second extension of one ([the client's
api](../../../../../_corpus/doc/architecture/code.md#the-clients-api)). Only
`mounted` builds an `App`'s collections and what it extends: no slice's
client app builds them by hand, which `cella check feats` refuses, and
a graft's `App` is `mounted(<name>, [], extensions)`. A `Scoped` tab
names the collection it lists by its handle. `tabs({ <id>: '<label>',
… })` makes a page's tabs, each a `Tab` handle by its id, which its
page lists and a `Placed` block or a `Scoped` collection names; neither
takes a string.

`App`, `Owned`, `Added`, `View`, `Page`, `Column`, `Prop`, `Link`, `Event`,
`Block`, `Embed` and `EmbedPlug` describe a slice's client side; an `Embed` is what a
slice draws inside another's item outside its body (a document a
motion's message links), which a graft declares on the page it extends
and the detail view hands every block as `embeds`; an `EmbedPlug` is a feat's
plug into core's one embed socket, its own collection page's `embed`,
which no extension offers, and `Embedding` the socket itself, which
`EmbedSocket` sets around a record's page and `useEmbedding` reads
([embeds](../../../../../_corpus/doc/architecture/shells.md#embeds)), each Ref
`Resolved` as the reader, and a kind's picker's records read again
from the server, past the query's cache, when a picker asks ten seconds
after the last read, or three after a failed one, which an open picker
asks again by itself (`listing` in `models/listing.ts`, and
`ts/_tests/listing.test.ts`); `Viewer` who looks, the signed-in person and the
device their session signs with, which the detail view hands every block
as `viewer`, for what only the viewer may do on the page; `Done` a write's outcome as
the page receives it. `MenuEntry` is an item of a `ContextMenu` or the
`rule` between them, as data, so a record's menu is built from its
writes: a write the reader holds no power for an item `disabled` with
the reason, a "Move to" a submenu of where it may go, each a `state`. `Lens` is a circle the org selector offers, its id,
name, own icon and features spelt as one listing, the shape `ShellState`'s
`lens` and `circles` take and a slice's own circle choices may
([the circle you are in](../../../../../_corpus/doc/architecture/the-shell.md#the-circle-you-are-in)).
A slice's server side is `Slice` in `@cella/org-db`.
