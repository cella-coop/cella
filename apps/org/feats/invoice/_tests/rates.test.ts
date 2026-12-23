// Invoice's rate services (index.md, "Sales tax"): the `cdtfa` driver
// against a stand-in serving California's tax agency's answers, a rate
// read into percent by its digits, to the thousandth, the day read
// California's by the answer's `Date` header, never the day asked, and
// each answer it cannot use refused in its words; and the `given`
// driver, which answers the rates its suite hands it. Run by `cella test
// slice invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { californian, cdtfa, percent } from '../server/drivers/cdtfa/rates.ts'
import { given } from '../server/drivers/given/rates.ts'

// What the stand-in answers, by the street it is asked; a street it
// does not know hangs past the driver's patience.
const answers: Record<string, string> = {
  '1418 Linden Street': '{"taxRateInfo":[{"rate":0.1075,"jurisdiction":"OAKLAND","city":"OAKLAND","county":"ALAMEDA","tac":"01060D100000"}],"geocodeInfo":{"matchCodes":["Good"],"formattedAddress":"1418 Linden St, Oakland, CA 94607","confidence":"High","calcMethod":"Rooftop","bufferDistance":50}}',
  '200 Coast Road': '{"taxRateInfo":[{"rate":0.09375,"jurisdiction":"UNINCORPORATED AREA-SAN MATEO","city":"UNINCORPORATED","county":"SAN MATEO","tac":"419989420000"}],"geocodeInfo":{"matchCodes":["Good"],"confidence":"High"}}',
  'Nowhere': '{"taxRateInfo":[{"rate":0.09375,"jurisdiction":"UNINCORPORATED AREA-SAN MATEO","city":"UNINCORPORATED","county":"SAN MATEO","tac":"419989420000"}],"geocodeInfo":{"matchCodes":["Good"],"confidence":"Low","calcMethod":"Interpolation"}}',
  'Empty': '{"taxRateInfo":[],"geocodeInfo":{"confidence":"High"}}',
  'Fine': '{"taxRateInfo":[{"rate":0.093755,"jurisdiction":"SOMEWHERE","tac":"1"}],"geocodeInfo":{"confidence":"High"}}',
  'Refused': '{"errors":[{"field":"Address","message":"The Address field is invalid."}]}',
  'Garbled': '<html>Service Unavailable</html>',
}

let server: Server
let base: string
const asked: URLSearchParams[] = []

before(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://stand-in')
    asked.push(url.searchParams)
    const answer = url.pathname === '/api/taxrate/GetRateByAddress' ? answers[url.searchParams.get('address') ?? ''] : undefined
    if (answer === undefined) {
      req.socket.destroy()
      return
    }
    // 06:30 UTC on 23 December, still the 22nd in California.
    res.writeHead(200, { 'content-type': 'application/json', date: 'Wed, 23 Dec 2026 06:30:00 GMT' }).end(answer)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(() => server.close())

const at = (street: string, city = 'Oakland', zip = '94607') => ({ street, city, zip })
const refused = (reason: RegExp, fix: RegExp) => (e: unknown) => {
  const { reason: r, fix: f } = e as { reason?: string; fix?: string }
  assert.match(r ?? '', reason)
  assert.match(f ?? '', fix)
  return true
}

test('a fraction the service writes is read into percent by its digits, past three decimals refused', () => {
  assert.equal(percent('0.1075'), '10.75')
  assert.equal(percent('0.09375'), '9.375')
  assert.equal(percent('0.0725'), '7.25')
  assert.equal(percent('0.1'), '10')
  assert.equal(percent('0'), '0')
  assert.equal(percent('1'), '100')
  assert.equal(percent('0.093755'), null)
  assert.equal(percent('1e-1'), null)
})

test('the date in California is Pacific time\'s, seven hours behind UTC in summer and eight in winter', () => {
  assert.equal(californian(new Date('2026-12-23T06:30:00Z')), '2026-12-22')
  assert.equal(californian(new Date('2026-12-23T08:00:00Z')), '2026-12-23')
  assert.equal(californian(new Date('2026-07-01T06:59:00Z')), '2026-06-30')
  assert.equal(californian(new Date('2026-07-01T07:00:00Z')), '2026-07-01')
  // Summer time begins on 8 March 2026 at 10:00 UTC and ends on 1
  // November at 09:00 UTC.
  assert.equal(californian(new Date('2026-03-09T07:30:00Z')), '2026-03-09')
  assert.equal(californian(new Date('2026-03-08T07:30:00Z')), '2026-03-07')
  assert.equal(californian(new Date('2026-11-01T07:30:00Z')), '2026-11-01')
  assert.equal(californian(new Date('2026-11-02T07:30:00Z')), '2026-11-01')
  assert.equal(californian(new Date('2027-01-01T05:00:00Z')), '2026-12-31')
})

test('the rate at an address is the one the service gives there, with its jurisdiction and code, for California\'s day when it answered, never the day asked', async () => {
  assert.deepEqual(await cdtfa(base).rate(at('1418 Linden Street'), '2026-12-23'), {
    service: 'cdtfa', jurisdiction: 'OAKLAND', code: '01060D100000', rate: '10.75', day: '2026-12-22',
  })
  const sent = asked.at(-1)!
  assert.deepEqual([sent.get('address'), sent.get('city'), sent.get('zip')], ['1418 Linden Street', 'Oakland', '94607'])
  assert.deepEqual(await cdtfa(base).rate(at('200 Coast Road', 'Half Moon Bay', '94019'), '2026-12-23'), {
    service: 'cdtfa', jurisdiction: 'UNINCORPORATED AREA-SAN MATEO', code: '419989420000', rate: '9.375', day: '2026-12-22',
  })
})

test('an answer the driver cannot use is refused, saying what would fix it', async () => {
  const rate = (street: string) => cdtfa(base).rate(at(street), '2026-12-23')
  await assert.rejects(rate('Nowhere'), refused(/places this address only with low confidence/, /Check the street, city and ZIP code/))
  await assert.rejects(rate('Empty'), refused(/gives no rate at this address/, /Check the street/))
  await assert.rejects(rate('Fine'), refused(/gives no rate at this address/, /Check the street/))
  await assert.rejects(rate('Refused'), refused(/refused the address: The Address field is invalid\./, /Check the street/))
  await assert.rejects(rate('Garbled'), refused(/answered with no rate/, /Issue it again in a moment/))
  await assert.rejects(rate('Hangs up'), refused(/did not answer/, /leave the destination out/))
  await assert.rejects(cdtfa(base).rate(at(' ', 'Oakland', '94607'), '2026-12-23'), refused(/names its street, city and ZIP code/, /Check the street/))
})

test('the suites\' driver answers the rates handed it by ZIP code, and refuses any other', async () => {
  const rates = given({ '94607': { rate: '10.75', jurisdiction: 'OAKLAND', code: '01060D100000' } })
  assert.deepEqual(await rates.rate(at('1418 Linden Street'), '2026-12-23'), {
    service: 'given', rate: '10.75', jurisdiction: 'OAKLAND', code: '01060D100000', day: '2026-12-23',
  })
  await assert.rejects(rates.rate(at('1 Main Street', 'Fresno', '93721'), '2026-12-23'), refused(/given gives no rate at this address/, /Check the street/))
})
