import { single, type Db, type Deps, type Founds } from '@cella/org-db'
import { forms, offered } from '@cella/org-policy/api'
import { catalogue } from '@cella/org-circle/api'
import { templates } from '@cella/org-motion/models'
import type { Alg } from '@cella/org-person/models'
import type { Composing } from '../../shared/models/founding.ts'
import type { Chosen } from '../../shared/models/templated.ts'
import { today } from '../drivers/pg/templated.ts'
import { foundScope } from './writes.ts'

// The template the motion feat's generator makes of `p`, on the form's
// defaults and the build's catalogue as the database holds them, or why
// it makes none.
export async function template(db: Db, p: templates.Parameters): Promise<{ template: templates.Template } | { refused: templates.Refused }> {
  return templates.generate(p, { defaults: await offered(db, p.form), catalogue: await catalogue(db) })
}

// A founding's terms from the template the founders chose and kept, as
// the founding page founds a coop: the template generated again from
// its parameters, each action the founders struck left out and each they
// edited carried at their wording, a policy edited taking no default;
// its founders, each with the device `keys` names for them and one share;
// the root, the one assembly, deciding by consent until an amendment the
// template carries sets otherwise; and its founding motion, the year's
// first, decided by every founder's consent. Refused where the generator
// makes no template, or names no founder.
export async function chosen(db: Db, c: Chosen, keys: ReadonlyMap<string, { key: string; alg: Alg }>): Promise<Composing | { refused: templates.Refused }> {
  const made = await template(db, c.parameters)
  if ('refused' in made) {
    return made
  }
  if (c.founders.length === 0) {
    return { refused: { reason: 'a coop is founded by its founders, and none is named', fix: 'Name each founder.' } }
  }
  const t = made.template
  const struck = new Set(c.struck)
  const edited = new Map(c.edited.map((e) => [e.n, e.wording]))
  const actions = t.actions.flatMap((a, i) => {
    const n = i + 1
    if (struck.has(n)) {
      return []
    }
    const wording = edited.get(n)
    if (a.kind !== 'policy' || wording === undefined || wording === a.args.wording) {
      return [a]
    }
    const { takes: _, ...args } = a.args
    return [{ ...a, args: { ...args, wording } }]
  })
  const year = (await today(db)).slice(0, 4)
  const founders = c.founders.map((f) => {
    const device = keys.get(f.address)
    if (!device) {
      throw new Error(`no device for ${f.address}`)
    }
    return { address: f.address, name: f.name, key: device.key, alg: device.alg, label: f.label, shares: 1 }
  })
  return {
    form: t.parameters.form,
    template: { version: t.version, parameters: t.parameters, hash: t.hash },
    motion: `m-${year}-001`,
    from: 'the founding page',
    founders,
    root: { circle: 'ag', name: 'Assembly', purpose: 'every member, one vote', procedure: 'consent' },
    decides: {
      title: 'Found the coop and adopt its statutes',
      body: `The founders adopt the statutes the template ${t.name} offers, as they kept and edited them.`,
      actions,
      stances: founders.map((f) => ({ member: f.address, stance: 'consent' as const })),
    },
  }
}

// A founding as the founding page posts it, if it is one.
function parsed(posted: string): Chosen | null {
  try {
    const c = JSON.parse(posted) as Chosen
    return c && typeof c.parameters === 'object' && Array.isArray(c.founders) && Array.isArray(c.struck) && Array.isArray(c.edited) ? c : null
  } catch {
    return null
  }
}

// How the founding page founds a coop, which the shell serves through
// the registry: the forms the register offers that the generator has
// tables for, with the kinds, sizes and books values its tables take; the
// template of the parameters; the first founder, who signs; and the
// founding, its terms built by `chosen`, each founder's device the key
// `keys` names, refused as an error where the page posted no founding or
// the template's terms are refused.
export const founds: Founds = {
  op: 'membership-motion:scope:found',
  async choices(db) {
    const { forms: tables, sizes, books } = templates.choices
    const offered = (await forms(db)).filter((f) => tables[f.id])
    return { forms: offered.map((f) => ({ id: f.id, name: `${f.label}, ${f.region}`, kinds: [...tables[f.id].kinds] })), sizes: [...sizes], books: [...books] }
  },
  async template(db, p) {
    const made = await template(db, p)
    return 'refused' in made ? made : { template: { name: made.template.name, hash: made.template.hash, actions: made.template.actions } }
  },
  signer(posted) {
    const first = parsed(posted)?.founders[0]
    return first?.address ? { address: first.address, label: first.label } : null
  },
  async found(posted, keys, deps: Deps) {
    const c = parsed(posted)
    if (!c) {
      throw new Error('the founding page posted no founding')
    }
    const devices = new Map(c.founders.map((f) => [f.address, { key: keys.get(f.address) ?? '', alg: 'ed25519' as const }]))
    const terms = await chosen(deps.db, c, devices)
    if ('refused' in terms) {
      throw new Error(`${terms.refused.reason}. ${terms.refused.fix}`)
    }
    return single(foundScope)(terms, deps)
  },
}
