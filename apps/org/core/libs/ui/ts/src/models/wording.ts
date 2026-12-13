import { date, money, places, power } from './format.ts'

// A policy's legal wording as a reader sees it: its text, and each value
// marked in it, `{role: print-buyer}`, as a part of its own, typed as
// the register types it (`policy.typed`): a role or a power by its id, an
// amount, a share, a day, a number or text. The way a mark says it is
// stricter, after its bar, is the register's, and not read here.
export type Part =
  | { text: string }
  | { name: string; type: 'role' | 'power' | 'amount' | 'share' | 'day' | 'number' | 'text'; literal: string; shown: string }

const mark = /\{\s*([a-z][a-z0-9_]*)\s*:([^{}|]*)(\|[^{}]*)?\}/g
const months = /^[0-9]{1,2} (january|february|march|april|may|june|july|august|september|october|november|december) [0-9]{4}$/i

// A role's id in plain words, `print-buyer` "Print buyer", as a power's.
const role = power

function typed(name: string, literal: string): Extract<Part, { name: string }> {
  const bare = literal.replace(/[\s  ]/g, '')
  if (/(^|_)role$/.test(name)) {
    return { name, type: 'role', literal, shown: role(literal) }
  }
  if (/(^|_)power$/.test(name)) {
    return { name, type: 'power', literal, shown: power(literal) }
  }
  if (name === 'particulars_siren' || name === 'particulars_capital') {
    return { name, type: 'text', literal, shown: literal }
  }
  const amount = /^([0-9]+)(?:[.,]([0-9]+))?(€|[A-Z]{3})$/.exec(bare)
  if (amount) {
    // Shown in its currency from the decimal as written, by string; one
    // with more decimals than its currency has, which the register refuses,
    // is shown as written.
    const currency = amount[3] === '€' ? 'EUR' : amount[3]
    const frac = amount[2] ?? ''
    if (frac.length > places(currency)) {
      return { name, type: 'amount', literal, shown: literal }
    }
    return { name, type: 'amount', literal, shown: money(`${amount[1]}${frac.padEnd(places(currency), '0')}`, currency) }
  }
  if (/^[0-9]+([.,][0-9]+)?%$/.test(bare)) {
    return { name, type: 'share', literal, shown: literal }
  }
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(literal) || months.test(literal)) {
    return { name, type: 'day', literal, shown: /^[0-9]{4}-/.test(literal) ? date(literal) : literal }
  }
  if (/^-?[0-9]+([.,][0-9]+)?$/.test(bare)) {
    return { name, type: 'number', literal, shown: literal }
  }
  return { name, type: 'text', literal, shown: literal }
}

export function parts(legal: string): Part[] {
  const out: Part[] = []
  let at = 0
  for (const m of legal.matchAll(mark)) {
    if (m.index > at) {
      out.push({ text: legal.slice(at, m.index) })
    }
    out.push(typed(m[1], m[2].trim()))
    at = m.index + m[0].length
  }
  if (at < legal.length) {
    out.push({ text: legal.slice(at) })
  }
  return out
}

// Whether a text marks a value, as a policy's legal wording does.
export const marked = (text: string) => new RegExp(mark.source).test(text)
