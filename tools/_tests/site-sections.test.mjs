// The site's section numbering (apps/site/index.md, the layout): a page's
// top-level sections learn their page, their place, the ink of their
// photo's turn and, where they ask, their ghost numeral, in the order the
// page writes them; a nested one, and a file that is not a page, are left
// as they are.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chain, number, pageOf } from '../../apps/site/src/lib/sections.ts'

const page = `---
title: Home
---

<Hero heading="Top" photo="a">

Words.

</Hero>

<Section heading="One" photo="b" ghost>

<Section heading="Nested" />

</Section>

<Band ink="error" diagram="federation"
  heading={"Two\\nlines"}>

Words.

</Band>

<Section
  heading="Three"
  ghost
/>
`

test('a page is named by its file, a post by the blog', () => {
  assert.equal(pageOf('/x/apps/site/src/content/pages/about.mdx'), 'about')
  assert.equal(pageOf('/x/apps/site/src/drafts/pages/home.mdx'), 'home')
  assert.equal(pageOf('/x/apps/site/src/content/blog/why.mdx'), 'blog')
  assert.equal(pageOf('/x/apps/site/.astro/versions/why/2026-11-20-2019.mdx'), 'blog')
  assert.equal(pageOf('/x/apps/site/.astro/versions/why.mdx'), undefined)
  assert.equal(pageOf('/x/apps/site/src/content/pages/home/hero.mdx'), undefined)
  assert.equal(pageOf('/x/apps/site/src/components/Section.astro'), undefined)
})

test('the top-level sections are told where they stand, in order', () => {
  const out = number(page, 'home')
  assert.match(out, /<Hero page="home" heading="Top"/)
  assert.match(out, /<Section page="home" place="0" turn="1" numeral="1" heading="One"/)
  assert.match(out, /<Band page="home" place="1" turn="2" ink="error"/)
  assert.match(out, /<Section page="home" place="2" turn="2" numeral="2"\n  heading="Three"/)
})

test('a nested section is left as it is', () => {
  assert.match(number(page, 'home'), /\n<Section heading="Nested" \/>/)
})

test('a photo is read across a tag that spans lines, and a brace keeps a quote', () => {
  const out = number('<Section\n  heading={"a > b"}\n  photo="p"\n/>\n\n<Section heading="next" />\n', 'about')
  assert.match(out, /<Section page="about" place="1" turn="2" heading="next"/)
})

test("a section's lists share one turn: one seed, each after the first starting where those before end", () => {
  const src = [
    '<Section heading="Team">',
    '',
    '<List>',
    '  <Item title="A">a</Item>',
    '  <Item title="B">b</Item>',
    '</List>',
    '<List heading="Advisors">',
    '  <Item title="C">c</Item>',
    '</List>',
    '<List seed={4}>',
    '  <Item title="D">d</Item>',
    '</List>',
    '',
    '</Section>',
  ].join('\n')
  const out = chain(src)
  const seeds = [...out.matchAll(/<List seed=\{(\d+)\}/g)].map((m) => m[1])
  assert.equal(seeds.length, 2)
  assert.equal(seeds[0], seeds[1])
  assert.match(out, /<List seed=\{\d+\} start=\{2\} heading="Advisors">/)
  assert.match(out, /<List start=\{3\} seed=\{4\}>/)
})

test('a section with one list, and lists in different sections, are left as they are', () => {
  const one = '<Section heading="S">\n\n<List>\n  <Item title="A">a</Item>\n</List>\n\n</Section>\n\n<Section heading="T">\n\n<List>\n  <Item title="B">b</Item>\n</List>\n\n</Section>'
  assert.equal(chain(one), one)
})
