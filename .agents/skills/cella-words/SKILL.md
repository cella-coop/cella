---
name: cella-words
description: Writing in cella's site (apps/site), members' guide (apps/docs) or brand (packages/brand, packages/diagrams), or any doc of the repository. Says whose words each is, where an agent may write, how docs are written and spelled, and the check that refuses a mistake.
---

# Cella's words

Cella has three bodies of words besides its code: the landing site, the
members' guide and the docs. Whose words each is decides what an agent
may write. Each rule is stated once, on the page this skill links.

## The site

1. The site's text, `apps/site/src/content/**`, is the operator's: never
   edit, move, rename or script it. The harness refuses an edit early and
   `cella site build --release` refuses a draft
   ([whose words](../../../apps/site/index.md#whose-words),
   [the text](../../../apps/site/index.md#the-text)).
2. Draft text in `apps/site/src/drafts/**`, laid out as the text is; it
   fills only what the operator's text leaves out.
3. Write the site's structure, components and diagrams
   ([diagrams](../../../packages/diagrams/index.md)); its work lands
   through the kept stream `site`
   ([how it lands](../../../apps/site/index.md#how-it-lands)).
4. Run `cella check site`.

## The guide

1. The guide's pages, `apps/docs/src/content/docs/**`, are agents'
   words, written from what main holds and saying what main does
   ([whose words](../../../apps/docs/index.md#whose-words)).
2. A change to a feat updates each page naming it in its `feats`, in the
   same change ([the sections](../../../apps/docs/index.md#the-sections)).
3. Run `cella check docs`: its spelling, its build and its links.

## The brand

1. Change the brand in its source, `house.json`, and run `cella brand`;
   never edit what it generates
   ([the source](../../../packages/brand/index.md#the-source)).
2. `cella check brand` refuses generated files their source no longer
   makes.

## Every doc

1. Present tense, saying what the thing is; a slice's change updates its
   `index.md` and its `updated`, which `cella check updated` holds ([docs](../../../_corpus/doc/conventions.md#docs)).
2. Design said by its principles
   ([design](../../../_corpus/doc/conventions.md#design)).
3. The spelling `cella check spelling` holds
   ([spelling](../../../_corpus/doc/conventions.md#spelling)), and the
   words cella builds and rules by
   ([words](../../../_corpus/doc/conventions.md#words),
   [authority](../../../_corpus/doc/conventions.md#authority)).
4. One home per fact: state it once and link to it. `cella check cites`
   refuses a link or a cited heading that resolves to nothing.
