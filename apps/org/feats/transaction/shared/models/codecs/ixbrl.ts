// The accounts as inline XBRL (index.md, "Accounts"): a pure mapping, no
// I/O, of the profit and loss account and the balance sheet to one XHTML
// document a person reads and a machine reads the same figures from,
// tagged in the Financial Reporting Council's taxonomy for FRS 102, its
// 2023 release. Every element name below was checked against the
// taxonomy's schemas on 27 Dec 2026; no validator of HMRC's or Companies
// House's has run on the document. Each figure is written from its minor
// units as text, never through a float.
import type { Accounts } from '../accounts.ts'

// The taxonomy's FRS 102 entry point, and the namespaces of its core and
// business schemas.
export const entry = 'https://xbrl.frc.org.uk/FRS-102/2023-01-01/FRS-102-2023-01-01.xsd'
const CORE = 'http://xbrl.frc.org.uk/fr/2023-01-01/core'
const BUS = 'http://xbrl.frc.org.uk/cd/2023-01-01/business'

// Who the accounts are of, as XBRL identifies an entity: a scheme and an
// id, such as the FCA's register number or a Corporation Tax reference,
// which its caller names, since the society's particulars hold neither.
export type Entity = { scheme: string; id: string }

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// An ISO day as the document shows it, `30 November 2026`.
export const day = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) {
    throw new Error(`“${iso}” is no ISO day, as 2026-11-30`)
  }
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

// A figure's magnitude in major units with two minor digits and commas
// between thousands, `1,234.05` from -123405; its sign is written apart.
export const shown = (minor: number): string => {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`${minor} is no whole number of minor units`)
  }
  const n = BigInt(minor < 0 ? -minor : minor)
  const major = (n / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${major}.${(n % 100n).toString().padStart(2, '0')}`
}

// The contexts a fact names: the period, its end, and the end under each
// dimension member the balance sheet's equity and creditors are tagged by.
type Context = 'period' | 'end' | 'capital' | 'reserves' | 'retained' | 'within'

const members: Record<Exclude<Context, 'period' | 'end'>, [string, string]> = {
  capital: ['core:EquityClassesDimension', 'core:ShareCapital'],
  reserves: ['core:EquityClassesDimension', 'core:OtherReservesSubtotal'],
  retained: ['core:EquityClassesDimension', 'core:RetainedEarningsAccumulatedLosses'],
  within: ['core:MaturitiesOrExpirationPeriodsDimension', 'core:WithinOneYear'],
}

// One figure, tagged: a negative one shown in brackets and tagged with its
// sign, as iXBRL writes it.
const fact = (name: string, context: Context, minor: number): string => {
  const tag = `<ix:nonFraction name="${name}" contextRef="${context}" unitRef="money" decimals="2" scale="0" format="ixt:num-dot-decimal"${minor < 0 ? ' sign="-"' : ''}>${shown(minor)}</ix:nonFraction>`
  return minor < 0 ? `(${tag})` : tag
}

const row = (label: string, cell: string) => `<tr><td>${label}</td><td>${cell}</td></tr>`

// The accounts as an iXBRL document, of the entity its caller names.
export function document(a: Accounts, entity: Entity): string {
  const identifier = `<xbrli:entity><xbrli:identifier scheme="${escaped(entity.scheme)}">${escaped(entity.id)}</xbrli:identifier>`
  const at = (id: Context, segment: string) =>
    `<xbrli:context id="${id}">${identifier}${segment}</xbrli:entity><xbrli:period><xbrli:instant>${a.end}</xbrli:instant></xbrli:period></xbrli:context>`
  const contexts = [
    `<xbrli:context id="period">${identifier}</xbrli:entity><xbrli:period><xbrli:startDate>${a.start}</xbrli:startDate><xbrli:endDate>${a.end}</xbrli:endDate></xbrli:period></xbrli:context>`,
    at('end', ''),
    ...Object.entries(members).map(([id, [dimension, member]]) =>
      at(id as Context, `<xbrli:segment><xbrldi:explicitMember dimension="${dimension}">${member}</xbrldi:explicitMember></xbrli:segment>`),
    ),
  ]
  const p = a.profitAndLoss
  const b = a.balanceSheet
  const name = escaped(a.name)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:ix="http://www.xbrl.org/2013/inlineXBRL" xmlns:ixt="http://www.xbrl.org/inlineXBRL/transformation/2020-02-12" xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:link="http://www.xbrl.org/2003/linkbase" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xbrldi="http://xbrl.org/2006/xbrldi" xmlns:iso4217="http://www.xbrl.org/2003/iso4217" xmlns:core="${CORE}" xmlns:bus="${BUS}" xml:lang="en">`,
    `<head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/><title>${name}: accounts for the period ended ${day(a.end)}</title></head>`,
    '<body>',
    '<div style="display:none"><ix:header>',
    `<ix:references><link:schemaRef xlink:type="simple" xlink:href="${entry}"/></ix:references>`,
    `<ix:resources>${contexts.join('')}<xbrli:unit id="money"><xbrli:measure>iso4217:${escaped(a.currency)}</xbrli:measure></xbrli:unit></ix:resources>`,
    '</ix:header>',
    '<ix:nonNumeric name="bus:EntityDormantTruefalse" contextRef="period" format="ixt:fixed-false">not dormant</ix:nonNumeric>',
    '</div>',
    `<h1><ix:nonNumeric name="bus:EntityCurrentLegalOrRegisteredName" contextRef="period">${name}</ix:nonNumeric></h1>`,
    `<p>Accounts for the period from <ix:nonNumeric name="bus:StartDateForPeriodCoveredByReport" contextRef="end" format="ixt:date-day-monthname-year-en">${day(a.start)}</ix:nonNumeric>`,
    ` to <ix:nonNumeric name="bus:EndDateForPeriodCoveredByReport" contextRef="end" format="ixt:date-day-monthname-year-en">${day(a.end)}</ix:nonNumeric>,`,
    ` in ${escaped(a.currency)}.</p>`,
    '<h2>Profit and loss account</h2>',
    '<table>',
    row('Turnover', fact('core:TurnoverRevenue', 'period', p.turnover)),
    row('Cost of sales', fact('core:CostSales', 'period', p.costOfSales)),
    row('Gross profit', fact('core:GrossProfitLoss', 'period', p.grossProfit)),
    row('Administrative expenses', fact('core:AdministrativeExpenses', 'period', p.administrative)),
    row('Operating profit', fact('core:OperatingProfitLoss', 'period', p.operatingProfit)),
    row('Interest payable', fact('core:InterestPayableSimilarChargesFinanceCosts', 'period', p.interest)),
    row('Profit for the period', fact('core:ProfitLoss', 'period', p.profit)),
    '</table>',
    `<h2>Balance sheet at <ix:nonNumeric name="bus:BalanceSheetDate" contextRef="end" format="ixt:date-day-monthname-year-en">${day(a.end)}</ix:nonNumeric></h2>`,
    '<table>',
    row('Fixed assets', fact('core:FixedAssets', 'end', b.fixed)),
    row('Debtors', fact('core:Debtors', 'end', b.debtors)),
    row('Cash at bank and in hand', fact('core:CashBankOnHand', 'end', b.cash)),
    row('Current assets', fact('core:CurrentAssets', 'end', b.current)),
    row('Creditors: amounts falling due within one year', fact('core:Creditors', 'within', b.creditors)),
    row('Net current assets', fact('core:NetCurrentAssetsLiabilities', 'end', b.netCurrent)),
    row('Total assets less current liabilities', fact('core:TotalAssetsLessCurrentLiabilities', 'end', b.lessCurrent)),
    row('Net assets', fact('core:NetAssetsLiabilities', 'end', b.netAssets)),
    row('Share capital', fact('core:Equity', 'capital', b.capital)),
    row('Reserves', fact('core:Equity', 'reserves', b.reserves)),
    row('Profit and loss account', fact('core:Equity', 'retained', b.retained)),
    row('Total equity', fact('core:Equity', 'end', b.equity)),
    '</table>',
    '</body>',
    '</html>',
    '',
  ].join('\n')
}
