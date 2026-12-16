import { exponent, minor } from '@cella/org-db'
import { decimalOf } from '@cella/org-ui/models'

// Core's field types, and no others, as `field.types()` says: what a
// field socket names and a field is of.
export const types = ['text', 'number', 'money', 'date', 'ref'] as const
export type Type = (typeof types)[number]

// A field socket: the kind a feat's records are named by, as a Ref names
// them, the types of the custom fields they accept, each core's, and
// which of its own powers covers setting a value on them. A feat
// declares one in its models, as its kind, types and power written as
// words, and its SQL plugs the same by `field.lets_fields`, which
// `feat-check` holds equal, the power one of its own (tools/fields.mjs).
export interface Socket {
  kind: string
  types: readonly Type[]
  power: string
}

export const fields = (kind: string, accepts: readonly Type[], power: string): Socket => ({ kind, types: accepts, power })

// A sum, in minor units, whole, and its currency's code.
export interface Money {
  amount: number
  currency: string
}

// A value as a field holds it, null for none.
export type Value = string | number | Money | null

// A field defined on a record's kind in its circle, and its value on the
// record, as `field.fields` reads them.
export interface Defined {
  id: string
  name: string
  type: Type
  value: Value
}

// A field to define: in a circle, on a kind of its records, by its name
// and type.
export interface Define {
  circle: string
  kind: string
  name: string
  type: string
}

// A field defined: the define, and the field it made.
export interface Kept extends Define {
  field: string
}

// A fill: the value a field takes on a record, by its Ref, null clearing
// it; and, made, the record's circle and the fill it made, `filled`.
export interface Fill {
  field: string
  record: string
  value: Value
}

export interface Filled extends Fill {
  circle: string
  filled: string
}

// A typed value read as its field's type, the empty one as none: a
// number, a sum in its currency's major units read into its minor units by
// core's `minor`, past its decimals refused, with its code after it or
// in euros, a day, a Ref or a text. What does not read as its type is
// kept as typed, for the guard to refuse in its words.
export function parsed(type: string, typed: string): Value {
  const text = typed.trim()
  if (!text) {
    return null
  }
  if (type === 'number') {
    const n = Number(text.replace(',', '.'))
    return Number.isFinite(n) ? n : text
  }
  if (type === 'money') {
    const m = /^(-?[0-9]+(?:[.,][0-9]+)?)\s*([A-Za-z]{3})?$/.exec(text.replace(/\s(?=[0-9])/g, ''))
    const currency = (m?.[2] ?? 'EUR').toUpperCase()
    try {
      return m ? { amount: minor(m[1], currency, false), currency } : text
    } catch {
      return text
    }
  }
  return text
}

// A value as its edit holds it, typed: the number, the sum in major
// units with its code, the day, the text.
export function typed(value: Value): string {
  if (value === null) {
    return ''
  }
  if (typeof value === 'object') {
    return `${decimalOf(value.amount, exponent(value.currency))} ${value.currency}`
  }
  return String(value)
}

// Core's field engine: every field of a record as a property of its page,
// under the record's own, drawn by its type and edited in its popover, a
// day on a calendar and anything else typed, posted to the feat's fill
// command, `write`, with the field it fills and its type. A field holding
// nothing shows empty, ready to fill.
export function properties(defined: readonly Defined[], write: string) {
  return defined.map((f) => {
    const money = f.type === 'money' && f.value !== null && typeof f.value === 'object' ? f.value : null
    return {
      label: f.name,
      value: money ? money.amount : f.value,
      kind: f.type === 'money' ? ('money' as const) : f.type === 'number' ? ('number' as const) : f.type === 'date' ? ('date' as const) : ('text' as const),
      ...(money ? { currency: money.currency } : {}),
      edit: {
        kind: f.type === 'date' ? ('date' as const) : ('text' as const),
        write,
        field: 'value',
        extra: [
          ['field', f.id],
          ['type', f.type],
        ] as [string, string][],
        current: typed(f.value),
        ...(f.type === 'number' ? { number: true } : {}),
        ...(f.type === 'money' ? { hint: 'a sum, 12.50 EUR' } : {}),
      },
    }
  })
}
