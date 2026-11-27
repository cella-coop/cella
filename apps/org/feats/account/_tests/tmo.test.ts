// France's TMO: each civil year the data holds carries both its halves,
// each rate an exact decimal in percent and each citing the notice that
// published it, on Légifrance, after the half it reports; and the build's
// data holds them as the file writes them, which `cella migrate` wrote;
// and art. 14's ceiling drawn from them, exact, or the year missing; and
// California's, which its law sets outright, at every assembly.
// Run by `cella test slice account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { TmoYear } from '@cella/org-account/models'
import fr from '../shared/models/jurisdictions/fr.ts'
import us from '../shared/models/jurisdictions/us.ts'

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

// Art. 14's ceiling at an assembly held in `assembly`, as account.ceiling
// draws it from the TMO the build holds.
async function ceiling(assembly: number) {
  const { rows } = await db.query<{ ceiling: string | null; missing: number | null }>(`SELECT ceiling::text, missing FROM account.ceiling($1)`, [assembly])
  return rows[0]
}

test('the ceiling at an assembly is the average of the six rates of the three years before it, plus 2 points, exact', async () => {
  // (3.14 + 3.37 + 3.18 + 3.26 + 3.525 + 3.705) / 6 + 2, to sixteen places.
  assert.deepEqual(await ceiling(2026), { ceiling: '5.3633333333333333', missing: null })
})

test('a year of the three not held computes no ceiling and names the first missing', async () => {
  assert.deepEqual(await ceiling(2025), { ceiling: null, missing: 2022 })
  assert.deepEqual(await ceiling(2027), { ceiling: null, missing: 2026 })
})

test('a jurisdiction whose data holds no TMO gives neither', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = data - 'tmo' WHERE slice = 'account'`)
    assert.deepEqual(await ceiling(2026), { ceiling: null, missing: null })
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding California\'s data, its state\'s level on the country\'s, gives the ceiling its law sets at every assembly', async () => {
  assert.equal(us['US-CA'].ceiling?.rate, '15')
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'account'`, [{ ...us.US, ...us['US-CA'] }])
    assert.deepEqual(await ceiling(2026), { ceiling: '15', missing: null })
    assert.deepEqual(await ceiling(2040), { ceiling: '15', missing: null })
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'account'`, [us.US])
    assert.deepEqual(await ceiling(2026), { ceiling: null, missing: null })
  } finally {
    await db.query('ROLLBACK')
  }
})
