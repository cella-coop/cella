import { blake3 } from '@noble/hashes/blake3.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import type { Carried } from '../motion.ts'
import * as tables from './tables.ts'

// An org's template: the ordered list of actions a motion starts from,
// generated from four parameters, the form's defaults as the register
// keeps them and the catalogue's countries (architecture/policies.md, "Templates";
// this feat's doc, "Templates"). A pure function: the same parameters,
// version and defaults give the same list and the same hash on every run.

// The generator's version: a release that changes what it emits gives it
// a new one, and changes no org.
export const version = 2

// What a template is generated from: the legal form, by its id in the
// register; what the members are to the org; how many circles it starts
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

// An open default, a mandate whose wording marks no grantee, is granted
// to the members of the root circle, its wording from its power on after
// them, until the template work says whom each type of org grants it to
// (`policy.open`).
const open = (d: Default): boolean => d.kind === 'mandate' && !/\{\s*(circle|role|members)\s*:/.test(d.legal)
const granted = (d: Default): string =>
  open(d) ? `The members of the {members: ${tables.root}} circle hold ${d.legal.slice(d.legal.indexOf('{power:'))}` : d.legal

// A policy taking the default, at its wording and protection.
function policy(form: string, d: Default): Carried {
  const args: Carried['args'] = { kind: d.kind, wording: granted(d) }
  if (d.friendly) args.friendly = d.friendly
  if (d.protected) args.protected = d.protected
  args.takes = `${form}:${d.key}`
  return { kind: 'policy', args }
}

// The template of the parameters: the coordination circle, for a medium
// org; a policy taking each default of the form the parameters call
// for, in the form's order, and coordination's arranging of its own
// features, for a medium org; the root's procedure, where the size asks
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

// The org's state a template is expanded against: the legal form its
// founding names, null where its log holds no founding; the policies of
// its root circle in force, the circles it has with the procedure each
// decides by, and the feats it has installed.
export interface Org {
  form: string | null
  policies: readonly { id: string; legal: string; protected: string | null; takes: string | null }[]
  circles: readonly { id: string; procedure: string }[]
  installed: readonly string[]
}

// The template expanded against the org's state, as a motion proposes it
// later (this feat's doc, "Templates"): an action already in force
// dropped, a policy taking a default the org holds at another wording or
// protection naming that policy in `replaces`, an install's feats
// installed already left out, and the rest kept in order; its hash the
// expansion's, what the org is offered. Refused where its form is not the
// one the org's founding names, whatever defaults its policies take.
export function expand(t: Template, org: Org): { template: Template } | { refused: Refused } {
  if (!org.form) {
    return { refused: { reason: 'the org\'s log holds no founding naming its form', fix: 'Found it from the template instead.' } }
  }
  if (t.parameters.form !== org.form) {
    return {
      refused: { reason: `\`${t.parameters.form}\` is not this org's form: its founding names \`${org.form}\``, fix: `Generate the template of \`${org.form}\`.` },
    }
  }
  const installed = new Set(org.installed)
  const actions = t.actions.flatMap((a): Carried[] => {
    const args = a.args
    switch (a.kind) {
      case 'policy': {
        const held = args.takes ? org.policies.find((p) => p.takes === args.takes) : org.policies.find((p) => !p.takes && p.legal === args.wording)
        if (!held) {
          return [a]
        }
        return held.legal === args.wording && (held.protected ?? null) === (args.protected ?? null) ? [] : [{ ...a, args: { ...args, replaces: held.id } }]
      }
      case 'circle':
        return org.circles.some((c) => c.id === args.id) ? [] : [a]
      case 'amend-circle':
        return org.circles.some((c) => c.id === args.circle && c.procedure === args.procedure) ? [] : [a]
      case 'install-feat': {
        const feats = String(args.feats)
          .split(',')
          .map((f) => f.trim())
          .filter((f) => !installed.has(f))
        return feats.length ? [{ ...a, args: { ...args, feats: feats.join(', ') } }] : []
      }
      default:
        return [a]
    }
  })
  return { template: { ...t, actions, hash: hash(actions) } }
}
