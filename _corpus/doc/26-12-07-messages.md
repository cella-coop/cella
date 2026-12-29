+++
title = "Cella's own message compiler and translation system: a design memo, 22 December"
updated = 2026-12-22
+++

# Cella's own message compiler and translation system

> A design memo for the operator's ruling on the dash decision
> `cella-paraglide-install`, 7 Dec: "No Paraglide: cella's own message
> compiler ... I want this thought out carefully. I tried paraglide a few
> years ago. I don't trust it. I also believe Cella will have unique
> translation requirements and since we already have a custom locale /
> lang system, I think we should design our own translation system." It
> states cella's requirements first, each from the tree, then the design,
> weighs prior art as inspiration only, and proposes the
> [Language](architecture/locales.md#language) diff and the strings stream's
> replanned stack, applying neither. Its reviewable page is
> [26-12-07-messages.html](26-12-07-messages.html), beside it.

**In short.** A message in cella is **data before it is words**: calling
one gives a `Text`, its id and its typed arguments, and only the edge
that shows it renders it, with a `Locale` it is handed, never one it
finds. That one choice meets what no generic library does here: a
refusal the log keeps is an id and arguments, not English, so every
reader reads it in their own language for as long as the log lasts; a
legal document renders in its jurisdiction's language because its
printer must be given one; and the TypeScript rule and the SQL guard
agree by comparing two values, not two sentences. Messages sit in each
slice's `shared/models/messages/`, one TOML file per language; `cella
messages` compiles them into typed functions and per-language renderers
with no parser at run time; `cella check strings` refuses a literal, a
missing message and a mismatched argument; and a refusal takes only
arguments that cannot carry a person, held at its declaration, by the type
check, by `sql-check` and by the notary at run time.
The stack is six changes, the first of them one slice end to end.

## What exists today

| | |
|---|---|
| Architecture | [Language](architecture/locales.md#language) names Paraglide JS 2, a branded `Text` only a message returns, legal documents in their jurisdiction's language, and a *proposed* `cella check strings`. "None of it is in the tree yet." |
| The strings stream | *Every string a slice shows is a message, and English is whole*: four changes planned on Paraglide (messages, `Text`, the check, the sweep), held on this memo. Its `-wip-4dec` branch holds the same four commits, all empty: no built copy waits. |
| The language stream | *A person reads cella in their own language and formats, and legal documents in the jurisdiction's*: four changes, the coop's enabled languages and a person's language and formats, legal documents, fr-CA whole, and an install that builds only its enabled languages. None landed. |
| Formats | `core/libs/ui/…/format.ts` fixes the locale at `en-GB` for days and figures and `fr-FR` for money, written from minor units by string, never a float. |
| Literals | 1,344 `label: '…'` literals in `apps/org`'s TypeScript and Svelte, across 321 Svelte files. |
| Refusals | 561 rules' `refuse: { reason, fix }` in English with `{field}` placeholders; 898 guard `THEN '…'` and 315 `RAISE EXCEPTION '…'` sentences built in SQL. A plural call's entry keeps each refused item's reason and fix as that text ([trust](trust.md)). |
| Legal documents | The invoice's PDF is printed in English from the invoice as issued, "so a seat that moves later never alters the PDF", through `@cella/org-pdf`, whose WinAnsi text prints a character outside Latin-1 as `?`. |
| Shells | Web (Svelte), MCP (TypeScript), the CLI (Rust, reading each call from the server's `openapi.json`) and analytics (SQL). |

## Requirements

What cella needs that a generic library does not meet, each from the
tree.

| # | Requirement | From |
|---|---|---|
| R1 | **Sealed.** A slice keeps its own messages and reads no other feat's; a graft reads what the feats it joins publish, as it reads their queries. | [I. Sealing](architecture/axioms.md#i-sealing), `feat-check` |
| R2 | **Three axes, passed, never found.** A person's language among the coop's enabled ones, their formats apart from it, and a legal document's jurisdiction's language and formats, whoever opens it. No ambient locale decides a render. | [Three axes](architecture/locales.md#three-axes), the language stream |
| R3 | **Typed `Text`.** A label takes a `Text` only a message gives, so a literal fails the type check; a message's arguments are typed, a wrong one fails it too. | [Language](architecture/locales.md#language) |
| R4 | **Whole in every enabled language**, refused at build, never patched at run time by English. | `cella check strings` (*proposed*) |
| R5 | **Refusals said once, kept as data.** A rule's reason and fix are the same in the preview and from the notary, and the log keeps them for good: an entry written today is read in another language in ten years. | [conformance](architecture/record-changes.md#conformance), [trust](trust.md) |
| R6 | **A kept reason names no person**, by its arguments' kinds, not by a scan of prose: a refusal takes no argument whose value could be a person's name or a record of one, and the notary refuses a value outside its kind. | `tools/reasons.mjs`, [trust](trust.md) |
| R7 | **Kept messages evolve as contracts.** An id the log holds never goes and its arguments only expand, a retired feat's too. | [V. Evolution](architecture/axioms.md#v-evolution) |
| R8 | **Legal words are fixed at issue.** A corrected translation never alters a document already issued. | invoice's [PDF](../../apps/org/feats/invoice/index.md#the-pdf) |
| R9 | **Money, numbers and days through the kit's formats**, from minor units and decimal strings, never a float; plurals by the language's rules. | [money](architecture/locales.md#money), `tools/floats.mjs` |
| R10 | **A coop's own words stay its data.** Policies' wordings, roles, circles, views and custom fields are records, never messages; what a coop may rename of cella's words is a declared set of terms. | [policy](../../apps/org/core/feats/policy/index.md) |
| R11 | **Installed with a feat.** A feat's translations are in its package and arrive and retire with it. | [installing](../../apps/org/core/feats/circle/index.md#installing) |
| R12 | **Every shell.** The web, the MCP and the CLI shells show the same words; SQL raises a refusal but holds no language. | [IV. Composition](architecture/axioms.md#iv-composition) |
| R13 | **Printable.** A language whose legal words the PDF cannot print is refused before it is enabled. | `@cella/org-pdf`'s WinAnsi |

## The design

```mermaid
flowchart LR
  T[en.toml · fr-CA.toml<br/>per slice] -->|cella messages| F[typed functions<br/>index.gen.ts]
  T -->|cella messages| R[renderers<br/>one module per language]
  T -->|cella messages| J[messages.json<br/>kept ids, fingerprints]
  F -->|call| X["Text = { id, args }"]
  G[SQL guard] -->|cella.refusal| X
  X -->|kept| L[(the log)]
  X --> E{edge renders<br/>with a Locale}
  R --> E
  E --> W[web: the person's]
  E --> P[PDF: the jurisdiction's]
  E --> C[CLI · MCP: the caller's]
```

### The message file

One TOML file per language in each slice, `shared/models/messages/`,
keyed by a BCP 47 tag, as `feat.toml` and `app.toml` are TOML. The
source language, English, declares each message's arguments and their
kinds; a translation declares none and inherits them.

```toml
# apps/org/feats/expense/shared/models/messages/en.toml
[future]                          # a refusal: a reason and a fix
args = { day = "day", today = "day" }
reason = "an expense on {day} is in the future"
fix = "Date it {today} or earlier."

[approved]                        # one text, by plural category
args = { n = "count" }
match = "n"
one = "{n} expense approved"
other = "{n} expenses approved"

[status-draft]
say = "Draft"
```

```toml
# apps/org/feats/expense/shared/models/messages/fr-CA.toml
[future]
reason = "une dépense datée du {day} est dans le futur"
fix = "Datez-la du {today} ou avant."

[approved]
one = "{n} dépense approuvée"
other = "{n} dépenses approuvées"
```

| | |
|---|---|
| Parts | `say`, one text; or `reason` and `fix`, a refusal's two. |
| Placeholders | `{name}`, the syntax rules already use. `{-member}` names a term (below). No markup: a link is a `ref` argument the edge draws. |
| Selection | `match` names a `count` or an `enum` argument; its variants are the language's CLDR plural categories or the enum's values, `other` always among them. A translation may match where the source does not: French agrees a participle that English leaves alone. |
| Kinds | `text`, `count` (whole, by plural), `number` (a decimal string), `money` (minor units and a currency), `day`, `enum` (one of a closed set: the slice's own values, or a catalogue's keys, its powers, roles, feats and settings), `ref(<kind>)` (a record of a kind the reference index declares, shown as its reader reads it, Restricted where they cannot), `person` (a name) and `term`. A refusal takes only some of them ([what a kept refusal carries](#what-a-kept-refusal-carries)). |
| Legal | `legal = true` marks a message a legal document prints (R8). |

### Where messages sit

Each feat, graft, core feat and plugin keeps its own, in
`shared/models/messages/`, exported through `./models` as the rest of its
models are, so `feat-check`'s import rules seal them with no new rule
(R1): a feat calls only its own messages and core's; a graft calls its
own and those of the feats it joins. Core's messages, `core/libs/messages`,
hold the terms and the kit's own words ("Save", "Cancel"). A message's id
is its slice and its key, `expense.future`.

### What the compiler emits

`cella messages`, a task of the one CLI, run by `cella check` and the
build, writes beside each slice's TOML:

| Output | What it is |
|---|---|
| `index.gen.ts` | One named export per message, typed by its arguments: `future({ day, today }): Text`. Calling it renders nothing; it returns the `Text` value `{ id: 'expense.future', args }`, branded so no literal is one (R3). Unused messages tree-shake away. |
| `<lang>.gen.ts` | The renderers of one language: each message parsed at build into a closure over its parts, `(args, formats) => parts`, no parser at run time. The shell loads the person's language alone, and only for the slices a page mounts. |
| `messages.json` | Under `apps/org/`, beside `events.json`: each kept message's id and argument kinds fingerprinted, and each legal message's text per language and version (R7, R8). |

### Rendering, with a Locale given

A `Locale` is the pair the axes name, a language and formats, and only an
edge holds one (R2):

| Edge | Its `Locale` |
|---|---|
| The kit's components | The shell's, from the signed-in person: their language among the coop's enabled ones and their formats. |
| A legal document's printer | Its jurisdiction's, a required argument with no default: `print(invoice, jurisdiction.locale)`. |
| REST, the CLI and the MCP shell | The caller's person's; a `Text` crosses as `{ id, args, text }`, so a client may show it or render it again. |
| The PDF, an email | Whatever its caller passes; there is no global. |

The language picks the renderer and the plural rules; the formats render
`day`, `number` and `money` through the kit's formats, from strings and
minor units (R9). A person reading English with French formats sees
"approved on 24/10/2026" and "1 500,00 €".

### Refusals and the log

A rule names its refusal by message, and its SQL guard raises the same id
and arguments:

```ts
rule<Written>({ on: capture, when: (s) => s.day.le(s.today), refuse: m.future })
```

```sql
WHEN e.day > cella.verdict_date()
  THEN cella.refusal('expense.future',
         jsonb_build_object('day', e.day, 'today', cella.verdict_date()))
```

| | |
|---|---|
| The log | A refused item keeps `{ id, args }`, never rendered words (R5): the reader renders it in their language when they read it. |
| Conformance | `decide` and the guard agree when their two values are equal, id and arguments, with no text compared. |
| No person | Held by kind, four times over, as [what a kept refusal carries](#what-a-kept-refusal-carries) says (R6). |
| Evolution | A refusal id is kept: `cella check public` refuses one that goes or an argument that goes or changes kind, a retired feat's too; `cella public` records an expansion (R7). Its words may change in any language: the log holds no words. |

### What a kept refusal carries

A refusal's arguments are what the log keeps for good, so a refusal
message takes only kinds whose every value is closed or names no person:

| Kind | In a refusal | Why |
|---|---|---|
| `count`, `number`, `money`, `day` | yes | A figure or a day; held to its shape. |
| `enum` | yes | One of a set the tree declares, never a value a person typed. |
| `term` | yes | Core's declared nouns. |
| `ref(<kind>)` | only of an impersonal kind | The log keeps the record's id alone; what it shows is read when it is rendered, as the reader, Restricted where they cannot read it. A kind is **personal** where it is core's person or its table keys a core person by a foreign key, as a membership, an employment and a support mandate do; `sql-check` derives it from the kind's table, never from a declaration. |
| `text` | no | Free text could hold anyone's name. |
| `person` | no | A name. |

Today's 898 guard sentences join, by `||`, mostly ids, circles, powers,
roles, tabs, policies and figures: each is an impersonal `ref`, an `enum`
of a catalogue or a figure, so the subset loses none of what they say.

It is held four times, so no one hold is trusted alone:

| Hold | Refuses | Negative test |
|---|---|---|
| `cella messages`, at declaration | a refusal message declaring a `text` or `person` argument, or a `ref` of a personal kind | its parser's tests |
| The type check, in TypeScript | a rule's `refuse` given a value not of its argument's kind: the compiler types `enum` as its union of values and `ref(<kind>)` as `Ref<'<kind>'>`, and a rule's arguments are the builder's fields, typed by their columns | `@ts-expect-error` cases: a text field where an `enum` goes, a person's `Ref` where a circle's goes |
| `sql-check`, in SQL | a `cella.refusal` argument reading `cella.actor()`, a column of `person.*`, a column `tools/reasons.mjs`'s `PERSON` names, or a column of a personal kind's table | a fixture guard passing each |
| The notary, at run time | `cella.refusal` given a value outside its kind: an `enum` value its set lacks, a `ref` that is not a record of its declared kind, a `day` that is not a date; the write fails as a bug, never as a refusal, so a guard passing one turns its tests red | `cella test e2e refusal-kinds`: a guard raising a member's name as an `enum`, a person's id as a circle's `ref` |

The run-time hold is what makes it by type: whatever expression a guard
builds, a value reaches the log only as a figure, a day, a member of a
closed set or an impersonal record's id. What `sql-check` reads is an
early warning on top of it. `tools/reasons.mjs` stays until the last
prose refusal is a message: it reads what is still prose, a `||`
sentence, a `RAISE`, a TypeScript `refusal` template and a Rust
`refuse`, and retires with the last of them (change 6).

### Legal documents

A jurisdiction names its legal language, Quebec's French, France's
French; where it has two, as Canada and Belgium do, the document records
the one it was issued in. A legal message's words are frozen per
version, as an event's shape is: a corrected translation is a new
version, and `messages.json` keeps every one. An issued document records
the legal catalogue's version it was issued under and prints by it, so
it reads as issued for good (R8). A legal message has no fallback: a
jurisdiction's language is whole in every installed feat that prints for
it, or the install is refused, as the language stream's fourth change
plans (R11); and a language whose legal words hold a character
`@cella/org-pdf` cannot print is refused with it (R13), until the PDF
embeds a font.

### Fallback

The check makes run-time fallback unreachable in an enabled language: a
missing message there fails the build, not the page (R4). A regional
file holds only what differs from its base, `fr-FR.toml` beside `fr-CA.toml`
or a shared `fr.toml`, and the check counts a message whole where the
chain holds it: `fr-FR`, then `fr`. Beyond the chain the coop's default
language, then English, serve only a term a coop has renamed in one
language and not another.

### Terms and a coop's words

A coop's policies, roles, circles, views and custom fields are its
records, in the words it wrote (R10). What it may rename of cella's own
words is a declared set of **terms**, core's: `member`, `circle`,
`assembly`, `share`, each with its forms in each language (singular,
plural, and a grammatical gender where the language has one, so a
message agrees with it). A message names a term, `{-member}`, never its
words, so "worker-owner" or "associé" reaches every message at once and
no sentence is overridden whole, which would break the checks and the
grammar. Where a coop's renamed terms live and who sets them is the
operator's to rule (below).

### The checks

| Check | Refuses | Negative test |
|---|---|---|
| `cella check strings` | a literal in a slice's markup or models where a `Text` goes; a message missing in an enabled language's chain; a translation's placeholder the source does not declare, or a declared one it drops; a `match` lacking `other` or one of its language's plural categories | a fixture slice with each |
| `cella messages` | a malformed file, an unknown kind, a `text`, a `person` or a personal kind's `ref` in a refusal, a term the core does not declare | its parser's tests |
| `sql-check` | a `cella.refusal` whose id or arguments its slice does not declare, or an argument reading a person | a fixture guard |
| the notary, `cella.refusal` | an argument's value outside its kind | `cella test e2e refusal-kinds` |
| `cella check public` | a kept id gone, an argument gone or changed; a legal message's frozen words changed | a fixture `messages.json` |
| `cella check registry` | an install whose jurisdiction's legal language is not whole, or not printable | a fixture `app.toml` |
| the type check | a literal where `Text` is taken; a wrong argument | `@ts-expect-error` cases |

## Prior art

Each is named as an inspiration, for the idea taken or left.

| | Took | Wrong for cella |
|---|---|---|
| Paraglide JS 2 | Compiling each message to a typed, tree-shaken function. | A message renders when it is called, by a locale found in a global or a request's store, so a legal document rendered for a fr-CA reader prints fr-CA unless every call passes one; one project-wide namespace, sealed only by prefixes; returns a string, not data the log can keep; formats ride the message's language; no SQL. |
| Fluent | Terms, and asymmetric translation, a translation selecting where its source does not. | Parsed at run time; arguments untyped; a bundle falls back silently; the locale is the bundle's, held ambiently. |
| ICU MessageFormat 2 | The data model: declared arguments, matchers with a required catch-all, plural categories by CLDR. | Formatting inside the message by the message's language, fusing language and formats; a function registry is an open door; no signature held equal across languages. |
| gettext | Plural forms per language. | The English sentence is the key, so fixing a word breaks every translation and every kept refusal. |

| Leak or refusal | Paraglide | Fluent | MF2 | cella |
|---|---|---|---|---|
| Legal document in the reader's language | leaks, unless each call passes a locale | leaks, by bundle | leaks, by caller | refused: the printer must be given a `Locale` |
| A kept refusal frozen in one language | leaks: a string | leaks: a string | leaks: a string | none: the log keeps id and arguments |
| Missing message in an enabled language | falls back to the base at run time | falls back silently | the caller's | refused at build |
| Argument of the wrong kind | typed | leaks | leaks | refused by the type check |
| A person named in a kept reason | not seen | not seen | not seen | refused by kind, at declaration and at run time |
| One slice reading another's messages | by prefix only | by bundle | n/a | refused by `feat-check` |
| A float in an amount | leaks through a number argument | leaks | leaks | refused: `money` is minor units |

## Recommendation

Build cella's own, as above: messages as data (`Text`), a TOML file per
slice per language, a compiler emitting typed functions and per-language
renderers, rendering only at an edge handed a `Locale`, refusals kept in
the log as ids and arguments, legal messages frozen by version, and the
checks named. It replaces Paraglide in [Language](architecture/locales.md#language)
and in the strings stream's first change.

## The docs diff, proposed

Not applied. [Language](architecture/locales.md#language) would read:

```diff
 ### Language
 
-Paraglide JS 2 compiles each message to a typed function. A slice keeps
-its own messages, so a feat still imports no other, and the shell
-gathers them into one project, prefixed by slice. None of
-it is in the tree yet.
+Cella compiles its own messages. A slice keeps them in
+`shared/models/messages/`, one TOML file per language, English the
+source declaring each message's arguments by kind, exported through its
+`./models`, so a feat reads no other's. `cella messages` compiles them
+into one typed function per message, which returns a `Text`, its id and
+its arguments, and into each language's renderers, parsed at build. Only
+an edge renders a `Text`, with the `Locale` it is handed, a language and
+formats: the kit's components the person's, a legal document's printer
+its jurisdiction's, the shells the caller's. None of it is in the tree
+yet ([the design memo](26-12-07-messages.md)).
 
 | | |
 |---|---|
-| Text | Titles, captions and labels take a branded `Text`, which only a message returns, so a literal fails the type check. |
-| Legal documents | Render in their jurisdiction's language and formats, not the reader's. |
+| Text | Titles, captions and labels take a branded `Text`, which only a message returns, so a literal fails the type check. |
+| Refusals | A rule's refusal is a message; its guard raises the same id and arguments by `cella.refusal`, and the log keeps them, never words, so each reader reads a kept reason in their own language. A refusal takes only figures, days, closed sets, terms and impersonal records' ids, never `text` or a `person`, and the notary refuses a value outside its kind. |
+| Legal documents | Render in their jurisdiction's language and formats, not the reader's; a legal message's words are frozen by version, and a document prints by the version it issued under. |
+| Terms | A message names cella's own nouns as core's terms, `{-member}`, never their words. |
 | A person | Holds their language and formats; the org's language is the default. |
 
-- *proposed* (`cella check strings`, no tool yet): a text node or a
-  literal label is refused, and so is a key missing in an enabled
-  language.
+- *proposed* (`cella check strings`, no tool yet): a text node or a
+  literal label is refused, and so is a message missing in an enabled
+  language, a placeholder its source does not declare, and a match
+  lacking one of its language's plural categories.
+- *proposed* (`sql-check`, `cella check public`, no tool yet): a guard's
+  refusal names a message its slice declares, with its arguments, none
+  reading a person; a kept message's id and arguments only expand, and a
+  legal message's words never change in place.
+- *proposed* (the notary at run time, no tool yet): `cella.refusal`
+  refuses an argument's value outside its kind, so a kept reason names
+  no person by type.
```

## The strings stream, replanned

Six changes, each one lane's turn, replacing its four:

| # | Change | Holds |
|---|---|---|
| 1 | Each slice holds its messages, compiled by cella's own compiler | `core/libs/messages`, `cella messages`, the TOML format, `Text` and `Locale`, expense's messages end to end in English; architecture's Language as above. |
| 2 | The kit shows only `Text`, rendered with the shell's `Locale` | `@cella/org-ui` takes `Text`; `format.ts` reads the `Locale`'s formats in place of a fixed `en-GB`; REST, CLI and MCP answer `{ id, args, text }`. |
| 3 | A refusal is a message, and the log keeps its id and arguments | rules' `refuse` by message, `cella.refusal` in SQL holding each value to its kind, the refusal kinds, the entry's refused items, conformance by value, `messages.json`, `sql-check`'s and `public`'s rules, `enforcement.md`'s row for R6 with its four negative tests. |
| 4 | `cella check strings` refuses a literal and a missing message | the check, its negative tests, `enforcement.md`'s rows. |
| 5 | Every feat's and core's strings are messages | the sweep, feats and core. |
| 6 | Every graft's, plugin's and shell's strings are messages, and English is whole | the sweep's rest; the check passes on the tree with no exception; `tools/reasons.mjs` retires with the last prose refusal. |

The language stream follows on it: its legal documents change takes the
frozen legal messages, and its fr-CA change translates TOML.

## For the operator

- **Who renames cella's terms, and where.** A term's per-coop words
  are data the log carries: a setting of the coop's particulars, or a
  policy adopted by motion. Until ruled, the terms ship fixed and the
  stack holds none of it.
- **Shaking languages at build or at run time.** The language stream
  builds only a coop's enabled languages; the
  [install memo](26-12-07-install-model.md)'s model A builds one
  catalogue per release and installs at run time. Under A, every
  language ships and the enabled set filters at run time, each loaded
  only when a person reads it. This memo works either way.
- **Legal words fixed by version, or by keeping the printed bytes.**
  Versions keep no file per document and print the same bytes again;
  keeping the bytes is simpler and costs a blob per issued document.
  This memo recommends versions.
- **A name shared.** Core's body lib already names its editable runs
  `Text`; architecture's message `Text` keeps its name here, and the
  first change says which yields.

## Sources

[ICU MessageFormat 2](https://unicode.org/reports/tr35/tr35-messageFormat.html),
[Project Fluent](https://projectfluent.org/fluent/guide/),
[Paraglide JS](https://inlang.com/m/gerre34r/library-inlang-paraglideJs),
[CLDR plural rules](https://cldr.unicode.org/index/cldr-spec/plural-rules),
[GNU gettext plural forms](https://www.gnu.org/software/gettext/manual/html_node/Plural-forms.html).
