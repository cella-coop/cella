import { blake3 } from '@noble/hashes/blake3.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import type { Carried } from '../motion.ts'
import * as tables from './tables.ts'

// A coop's template: the ordered list of actions a motion starts from,
// generated from four parameters, the form's defaults as the register
// keeps them and the catalogue's countries (architecture.md, "Templates";
// this feat's doc, "Templates"). A pure function: the same parameters,
// version and defaults give the same list and the same hash on every run.

// The generator's version: a release that changes what it emits gives it
// a new one, and changes no coop.
export const version = 1

// What a template is generated from: the legal form, by its id in the
// register; what the members are to the coop; how many circles it starts
// with; and whether it keeps its books in cella from its founding.
export interface Parameters {
  form: string
  kind: string
  size: string
  books: string
}

// A default of the form, as `policy.default` keeps it: its key, kind,
// wordings and protection, in the form's order.
export interface Default {
  key: string
  kind: string
  legal: string
  friendly: string | null
  protected: string | null
}

// A feat of the catalogue and the countries it holds data for, none
// where it keeps no jurisdiction data and installs everywhere.
export interface Feat {
  feat: string
  countries: readonly string[] | null
}

// What the generator takes, as its tables give it: each form it has
// tables for, with its country and the kinds its law admits, the sizes and
// the books values, as the founding page offers them.
export const choices = { forms: tables.forms, sizes: tables.sizes, books: tables.books }

// What a founding or a motion names of the template it started from.
export interface Started {
  version: number
  parameters: Parameters
  hash: string
}

export interface Template extends Started {
  name: string
  actions: Carried[]
}

export interface Refused {
  reason: string
  fix: string
}

const listed = (values: readonly string[]) => values.map((v) => `\`${v}\``).join(', ')

// Why the parameters make no template, or null.
function flaw(p: Parameters, catalogue: readonly Feat[]): Refused | null {
  const form = tables.forms[p.form]
  const offered = Object.keys(tables.forms).sort()
  if (!form) {
    return { reason: `\`${p.form}\` is no form cella offers: it offers ${listed(offered)}`, fix: 'Choose a form cella offers.' }
  }
  if (!form.kinds.includes(p.kind)) {
    return { reason: `\`${p.kind}\` is no kind \`${p.form}\` admits: it admits ${listed(form.kinds)}`, fix: 'Choose a kind the form admits.' }
  }
  if (!(tables.sizes as readonly string[]).includes(p.size)) {
    return { reason: `\`${p.size}\` is no size a template takes: it takes ${listed(tables.sizes)}`, fix: 'Choose one of those sizes.' }
  }
  if (!(tables.books as readonly string[]).includes(p.books)) {
    return { reason: `\`${p.books}\` is no books value a template takes: it takes ${listed(tables.books)}`, fix: 'Choose one of those.' }
  }
  for (const name of installed(p)) {
    const feat = catalogue.find((f) => f.feat === name)
    if (!feat) {
      return { reason: `\`${name}\` is no feat this build holds`, fix: 'Generate the template with books kept later.' }
    }
    if (feat.countries && !feat.countries.includes(form.country)) {
      return {
        reason: `${name} holds no data for ${form.country}, the country of \`${p.form}\`, only for ${feat.countries.join(', ')}`,
        fix: `Add its jurisdictions/${form.country.toLowerCase()}.ts, or generate the template with books kept later.`,
      }
    }
  }
  return null
}

// The feats a template installs, in its tables' order.
function installed(p: Parameters): string[] {
  const now = p.books === 'now' ? [...tables.kept, ...(tables.keptBy[p.kind] ?? [])] : []
  return [...tables.installs, ...(tables.kinds[p.kind] ?? []), ...now]
}

// Whether a template of these parameters takes the default.
function takes(key: string, p: Parameters): boolean {
  const gate = tables.gated[key]
  return !gate || !gate.kind || gate.kind.includes(p.kind)
}

// A policy taking the default, at its wording and protection.
function policy(form: string, d: Default): Carried {
  const args: Carried['args'] = { kind: d.kind, wording: d.legal }
  if (d.friendly) args.friendly = d.friendly
  if (d.protected) args.protected = d.protected
  args.takes = `${form}:${d.key}`
  return { kind: 'policy', args }
}

// The template of the parameters: the coordination circle, for a medium
// coop; a policy taking each default of the form the parameters call
// for, in the form's order, and coordination's arranging of its own
// features, for a medium coop; the root's procedure, where the size asks
// one; and one install of what the kind and the books call for. Refused,
// naming what is offered, where the generator lacks the combination.
export function generate(p: Parameters, given: { defaults: readonly Default[]; catalogue: readonly Feat[] }): { template: Template } | { refused: Refused } {
  const refused = flaw(p, given.catalogue)
  if (refused) {
    return { refused }
  }
  if (!given.defaults.length) {
    return { refused: { reason: `\`${p.form}\` offers no default this database holds`, fix: 'Generate it on a database its migrations made.' } }
  }
  const parameters: Parameters = { form: p.form, kind: p.kind, size: p.size, books: p.books }
  const c = tables.coordination
  const actions: Carried[] = [
    ...(p.size === 'medium' ? [{ kind: 'circle', args: { id: c.id, name: c.name, purpose: c.purpose } }] : []),
    ...given.defaults.filter((d) => takes(d.key, p)).map((d) => policy(p.form, d)),
    ...(p.size === 'medium' ? [{ kind: 'policy', args: { kind: 'mandate', wording: c.arranges } }] : []),
    ...(tables.decides[p.size] ? [{ kind: 'amend-circle', args: { circle: tables.root, procedure: tables.decides[p.size] } }] : []),
    { kind: 'install-feat', args: { feats: installed(p).join(', ') } },
  ]
  const name = `${p.form}/${p.kind}/${p.size}/${p.books}@${version}`
  return { template: { name, version, parameters, hash: hash(actions), actions } }
}

// The BLAKE3 of the actions as canonical JSON, in hex, as `b3sum`
// computes it.
export const hash = (actions: readonly Carried[]): string => bytesToHex(blake3(new TextEncoder().encode(jcs(actions))))

// RFC 8785 (JCS): keys sorted by UTF-16 code units, which is what
// Array.sort compares; strings and numbers as JSON.stringify writes
// them; no whitespace.
function jcs(v: unknown): string {
  if (v === null || typeof v !== 'object') {
    return JSON.stringify(v)
  }
  if (Array.isArray(v)) {
    return `[${v.map(jcs).join(',')}]`
  }
  const o = v as Record<string, unknown>
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${jcs(o[k])}`).join(',')}}`
}
