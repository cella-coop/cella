// The site's pull quotes (apps/site/index.md, pull quotes): each places a
// band holding its words at a boundary its rule picks, before its words
// in its own section where it can, after them where not, then another
// section, and last its section's end, warning; never first, beside a
// band, before an aside or in a slot taken; numbered as any band.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blocks, pull } from '../../apps/site/src/lib/pull.ts'
import { number } from '../../apps/site/src/lib/sections.ts'

const para = (n) => `Paragraph ${n}.`
const quote = (words = 'the pulled words', attrs = 'icon="lightbulb" ink="info"') => `<PullQuote ${attrs}>${words}</PullQuote>`
const file = (...parts) => `+++\ntitle = "T"\n+++\n\n${parts.join('\n\n')}\n`

// the kinds of the source's blocks once its bands are placed, a band's
// words left out
const shape = (src) => {
  const out = pull(src, () => {})
  return blocks(out).map((b) => {
    const text = out.slice(b.from, b.to)
    if (b.kind === 'band') {
      return text.includes(' quote>') ? 'Q' : 'B'
    }
    if (b.kind === 'code') {
      return 'P'
    }
    if (b.kind === 'heading') {
      return 'H'
    }
    return text.includes('<PullQuote') ? 'S' : b.kind === 'aside' ? 'A' : 'P'
  }).join(' ')
}

test('a band takes the words, label and plate its pull quote gives, once', () => {
  const src = file(para(1), para(2), para(3), `Before. ${quote('We need **this**, over time.')} After.`)
  const out = pull(src)
  assert.match(out, /<Band icon="lightbulb" ink="info" quote>\n\nWe need \*\*this\*\*, over time\.\n\n<\/Band>/)
  assert.equal(out.split('We need **this**').length - 1, 2)
  assert.equal(src.split('We need **this**').length - 1, 1)
})

test('a pull quote naming no icon nor diagram takes the quotes', () => {
  const out = pull(file(para(1), para(2), para(3), quote('w', '')))
  assert.match(out, /<Band icon="quotes" quote>/)
  const drawn = pull(file(para(1), para(2), para(3), quote('w', 'diagram="federation"')))
  assert.match(drawn, /<Band diagram="federation" quote>/)
})

test('it stands before its words in its section, two blocks ahead', () => {
  assert.equal(shape(file('# One', para(1), para(2), para(3), para(4), `x ${quote()} y`)), 'H P P Q P P S')
})

test('never first, so never straight under the hero, nor last', () => {
  assert.equal(shape(file(para(1), para(2), `x ${quote()} y`, para(3), para(4))), 'P P S Q P P')
})

test('never last: a quote late in the last section stands in an earlier one', () => {
  assert.equal(
    shape(file('# One', para(1), para(2), para(3), '# Two', para(4), `x ${quote()} y`, para(5), para(6))),
    'H P P Q P H P S P P',
  )
})

test('never right after a heading: it falls after its words', () => {
  assert.equal(shape(file('# One', para(1), para(2), `x ${quote()} y`, para(3), para(4), para(5))), 'H P P S P P Q P')
})

test('after its words it may close its section, before the next heading', () => {
  assert.equal(shape(file('# One', para(1), `x ${quote()} y`, para(2), para(3), '# Two', para(4))), 'H P S P P Q H P')
})

test('it leaves its section only where its own has no room', () => {
  assert.equal(shape(file('# One', para(1), para(2), para(3), '# Two', `x ${quote()} y`, para(4))), 'H P Q P P H S P')
})

test('never beside a band, nor before an aside', () => {
  const band = '<Band heading="b" icon="heart">\n\nWords.\n\n</Band>'
  const aside = '<Aside title="n">\n\nA note.\n\n</Aside>'
  assert.equal(shape(file('# One', para(1), para(2), band, para(3), para(4), `x ${quote()} y`)), 'H P Q P B P P S')
  // the slot two ahead lies beside the band, so it takes one before it
  assert.equal(shape(file('# One', para(1), para(2), para(3), band, para(4), `x ${quote()} y`)), 'H P P Q P B P S')
  assert.equal(shape(file('# One', para(1), para(2), aside, para(3), `x ${quote()} y`)), 'H P Q P A P S')
})

test('each pull quote takes a slot of its own', () => {
  const src = file('# One', para(1), para(2), para(3), `x ${quote('a', 'cite="a" icon="heart"')} y`, `x ${quote('b', 'cite="b" icon="heart"')} y`, para(4), para(5))
  assert.equal(shape(src), 'H P Q P Q P S S P P')
})

test('with no room two blocks off, it closes its section and warns', () => {
  const said = []
  const out = pull(file('# One', `x ${quote()} y`, '# Two', para(1)), (m) => said.push(m))
  assert.equal(shape(file('# One', `x ${quote()} y`, '# Two', para(1))), 'H S Q H P')
  assert.equal(said.length, 1)
  assert.match(said[0], /"the pulled words"/)
  assert.ok(out.includes(' quote>'))
})

test('with no slot clear of a band, it refuses', () => {
  const band = '<Band heading="b" icon="heart">\n\nWords.\n\n</Band>'
  assert.throws(() => pull(file(band, `x ${quote()} y`, band)), /finds no place/)
})

test('a pull quote naming a heading, or holding no words, refuses', () => {
  assert.throws(() => pull(file(para(1), para(2), `x ${quote('w', 'heading="h" icon="heart"')}`)), /cite=/)
  assert.throws(() => pull(file(para(1), para(2), 'x <PullQuote icon="heart" /> y')), /holds no words/)
})

test('a list, a fence and a comment are read as the page renders them', () => {
  const src = file('# One', '- a\n- b', '- c', '{/* a note */}', '```\n<PullQuote cite="no">x</PullQuote>\n\n```', para(1), `x ${quote()} y`)
  assert.equal(shape(src), 'H P Q P P S')
})

test('a placed band is numbered as any band', () => {
  const src = file('<Section heading="S" />', para(1), para(2), para(3), `x ${quote()} y`)
  const out = number(pull(src), 'blog')
  assert.match(out, /<Section page="blog" place="0" turn="1" heading="S"/)
  assert.match(out, /<Band page="blog" place="1" turn="1" icon="lightbulb"/)
})

test('a source with no pull quote is left as it is', () => {
  const src = file(para(1), '<Band heading="b" icon="heart" quote>\n\nW\n\n</Band>')
  assert.equal(pull(src), src)
})
