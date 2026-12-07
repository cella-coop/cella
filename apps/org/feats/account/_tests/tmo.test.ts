// France's TMO: each civil year the data holds carries both its halves,
// each rate an exact decimal in percent and each citing the notice that
// published it, on Légifrance, after the half it reports; and the build's
// data holds them as the file writes them, which `cella migrate` wrote.
// Run by `cella test slice account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { TmoYear } from '@cella/org-account/models'
import fr from '../shared/models/jurisdictions/fr.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

const tmo: Record<string, TmoYear> = fr.FR.tmo

test('every half of every year carries its rate and the notice that published it', () => {
  const years = Object.keys(tmo)
  assert.ok(years.length >= 3, 'three civil years at least, what an assembly reads')
  for (const year of years) {
    assert.match(year, /^\d{4}$/)
    for (const [half, ends] of [['first', `${year}-06-30`], ['second', `${year}-12-31`]] as const) {
      const at = `${year}'s ${half} half`
      const { rate, notice } = tmo[year][half]
      assert.match(rate, /^\d+(\.\d+)?$/, `${at}: an exact decimal in percent`)
      assert.ok(notice.publisher.trim(), `${at}: who published it`)
      assert.match(notice.title, /taux moyen de rendement des obligations des sociétés privées/, `${at}: the notice's title`)
      assert.match(notice.url, /^https:\/\/www\.legifrance\.gouv\.fr\/jorf\/id\/JORFTEXT\d{12}$/, `${at}: the notice on Légifrance`)
      assert.match(notice.published, /^\d{4}-\d{2}-\d{2}$/, `${at}: the day it appeared`)
      assert.ok(notice.published > ends, `${at}: published after the half it reports`)
    }
  }
})

test('the years follow one another with no gap', () => {
  const years = Object.keys(tmo).map(Number).sort()
  assert.deepEqual(years, years.map((_, i) => years[0] + i))
})

test('the build holds France\'s TMO as the file writes it', async () => {
  const { rows } = await db.query<{ tmo: unknown }>(`SELECT cella.jurisdiction_data('account') -> 'tmo' AS tmo`)
  assert.deepEqual(rows[0].tmo, tmo)
})
